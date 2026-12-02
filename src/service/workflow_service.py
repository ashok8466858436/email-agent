from typing import Any

from fastapi.encoders import jsonable_encoder
from langchain_core.runnables import RunnableConfig
from langgraph.graph.state import CompiledStateGraph
from langgraph.types import StateSnapshot

from src.dto.email.email_payloads import (
    GraphEdge,
    GraphNode,
    GraphStructureResponse,
    WorkflowCheckpoint,
    WorkflowInterrupt,
    WorkflowResponse,
    WorkflowTask,
)
from src.enums.email_enums import EmailStatus

START_NODE = "__start__"
END_NODE = "__end__"


def _encode(value: Any) -> Any:
    try:
        return jsonable_encoder(value)
    except (TypeError, ValueError):
        return repr(value)


def _checkpoint_id(config: RunnableConfig | None) -> str | None:
    return (config or {}).get("configurable", {}).get("checkpoint_id")


def _to_checkpoint(snapshot: StateSnapshot) -> WorkflowCheckpoint:
    metadata = snapshot.metadata or {}
    return WorkflowCheckpoint(
        checkpoint_id=_checkpoint_id(snapshot.config),
        parent_checkpoint_id=_checkpoint_id(snapshot.parent_config),
        step=metadata.get("step"),
        source=metadata.get("source"),
        created_at=snapshot.created_at,
        next=list(snapshot.next),
        tasks=[
            WorkflowTask(
                id=task.id,
                name=task.name,
                result=_encode(task.result),
                error=repr(task.error) if task.error else None,
                interrupts=[_encode(i.value) for i in task.interrupts],
            )
            for task in snapshot.tasks
        ],
        values=_encode(snapshot.values) or {},
    )


def get_graph_structure(graph: CompiledStateGraph) -> GraphStructureResponse:
    drawable = graph.get_graph()
    return GraphStructureResponse(
        nodes=[GraphNode(id=node.id, name=node.name) for node in drawable.nodes.values()],
        edges=[GraphEdge(source=e.source, target=e.target, conditional=e.conditional) for e in drawable.edges],
    )


def _checkpoint_id(config: RunnableConfig | None) -> str | None:
    return (config or {}).get("configurable", {}).get("checkpoint_id")


def _lineage(snapshots: list[StateSnapshot], current: StateSnapshot) -> list[StateSnapshot]:
    """`current` and its ancestors, newest first."""
    by_id = {_checkpoint_id(s.config): s for s in snapshots}
    chain: list[StateSnapshot] = []
    node: StateSnapshot | None = by_id.get(_checkpoint_id(current.config))
    while node is not None:
        chain.append(node)
        node = by_id.get(_checkpoint_id(node.parent_config))
    return chain


async def get_workflow(graph: CompiledStateGraph, thread_id: str, status: EmailStatus) -> WorkflowResponse:
    """Reads the LangGraph checkpoints of one thread and derives where execution is / stopped."""
    config = RunnableConfig(configurable={"thread_id": thread_id})
    current = await graph.aget_state(config)
    snapshots = [s async for s in graph.aget_state_history(config)]  # newest first, all branches
    if status == EmailStatus.PENDING_APPROVAL and not current.interrupts:
        # A failed approval left a dead run on top; the live state is the checkpoint still paused at the
        # interrupt (the next approve resumes from it).
        current = next((s for s in snapshots if s.interrupts and "human_approval" in s.next), current)
    # Only the branch leading to `current` (a retried approval forks the thread); chronological for the UI.
    history = [_to_checkpoint(s) for s in _lineage(snapshots, current)][::-1]

    has_checkpoints = bool(history)
    interrupts = [WorkflowInterrupt(id=i.id, value=_encode(i.value)) for i in current.interrupts]
    paused_at = [task.name for task in current.tasks if task.interrupts]

    visited: list[str] = []
    for checkpoint in history:
        for task in checkpoint.tasks:
            if (task.result is not None or task.name == START_NODE) and task.name not in visited:
                visited.append(task.name)
    if has_checkpoints and not current.next:
        visited.append(END_NODE)

    return WorkflowResponse(
        thread_id=thread_id,
        status=status,
        has_checkpoints=has_checkpoints,
        next=list(current.next),
        paused_at=paused_at,
        interrupts=interrupts,
        visited_nodes=visited,
        values=_encode(current.values) or {},
        history=history,
    )
