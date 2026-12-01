from langgraph.graph import END, START, StateGraph
from langgraph.graph.state import CompiledStateGraph
from langgraph.types import Checkpointer

from src.graph.nodes import (
    classify_email,
    generate_reply,
    human_approval,
    mark_pending_approval,
    route_after_approval,
    route_after_classify,
    send_email,
)
from src.graph.state import EmailState


def build_graph(checkpointer: Checkpointer = None) -> CompiledStateGraph:
    builder = StateGraph(EmailState)
    builder.add_node("classify_email", classify_email)
    builder.add_node("mark_pending_approval", mark_pending_approval)
    builder.add_node("human_approval", human_approval)
    builder.add_node("generate_reply", generate_reply)
    builder.add_node("send_email", send_email)

    builder.add_edge(START, "classify_email")
    builder.add_conditional_edges(
        "classify_email", route_after_classify, ["mark_pending_approval", "generate_reply", END]
    )
    builder.add_edge("mark_pending_approval", "human_approval")
    builder.add_conditional_edges("human_approval", route_after_approval, ["generate_reply", END])
    builder.add_edge("generate_reply", "send_email")
    builder.add_edge("send_email", END)
    return builder.compile(checkpointer=checkpointer)


# Used by `langgraph dev` (langgraph.json); the platform supplies its own checkpointer.
graph = build_graph()
