from fastapi import APIRouter

from src.dependencies.graph_dependency import GraphDep
from src.dependencies.service_dependency import ServiceDep
from src.dto.email.email_payloads import GraphStructureResponse, WorkflowResponse
from src.service.workflow_service import get_graph_structure

router = APIRouter(prefix="/graph", tags=["graph"])


@router.get("", response_model=GraphStructureResponse)
async def graph_structure(graph: GraphDep) -> GraphStructureResponse:
    return get_graph_structure(graph)


@router.get("/threads/{thread_id}/workflow", response_model=WorkflowResponse)
async def thread_workflow(thread_id: str, service: ServiceDep, graph: GraphDep) -> WorkflowResponse:
    return await service.get_workflow(thread_id, graph)
