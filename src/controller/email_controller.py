from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response, status

from src.dependencies.dependencies import get_current_user
from src.dependencies.graph_dependency import GraphDep
from src.dependencies.service_dependency import ServiceDep
from src.dto.email.email_payloads import (
    ApprovalRequest,
    EmailDetailResponse,
    EmailPageResponse,
    EmailProcessResponse,
    EmailRequest,
    EmailStatsResponse,
    EmailSummaryResponse,
    ThreadIdResponse,
)
from src.enums.email_enums import EmailSortField, EmailStatus, EmailType, SortOrder
from src.models.models import User
from src.service.email_service import EmailService

router = APIRouter(prefix="/emails", tags=["emails"])


@router.get("/thread-id", response_model=ThreadIdResponse)
async def new_thread_id(response: Response) -> ThreadIdResponse:
    response.headers["Cache-Control"] = "no-store"
    return EmailService.new_thread_id()


@router.get("", response_model=list[EmailSummaryResponse])
async def list_emails(
    service: ServiceDep,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> list[EmailSummaryResponse]:
    return await service.list_emails(limit, offset)


@router.get("/search", response_model=EmailPageResponse)
async def search_emails(
    service: ServiceDep,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 10,
    search: Annotated[str | None, Query(max_length=200)] = None,
    sender: Annotated[str | None, Query(max_length=200)] = None,
    subject: Annotated[str | None, Query(max_length=200)] = None,
    thread_id: Annotated[str | None, Query(max_length=200)] = None,
    email_status: Annotated[EmailStatus | None, Query(alias="status")] = None,
    email_type: EmailType | None = None,
    sort_by: EmailSortField = EmailSortField.CREATED_AT,
    order: SortOrder = SortOrder.DESC,
) -> EmailPageResponse:
    return await service.search_emails(
        page=page, page_size=page_size, sort_by=sort_by, order=order,
        search=search, sender=sender, subject=subject, thread_id=thread_id,
        email_status=email_status, email_type=email_type,
    )


@router.get("/stats", response_model=EmailStatsResponse)
async def email_stats(service: ServiceDep) -> EmailStatsResponse:
    return await service.get_stats()


@router.post("/sent", response_model=EmailProcessResponse, status_code=status.HTTP_201_CREATED)
async def receive_email(payload: EmailRequest, service: ServiceDep, graph: GraphDep) -> EmailProcessResponse:
    return await service.receive_email(payload, graph)


@router.post("/{thread_id}/approve", response_model=EmailProcessResponse)
async def approve_email(
    thread_id: str,
    payload: ApprovalRequest,
    service: ServiceDep,
    graph: GraphDep,
    current_user: User = Depends(get_current_user),
) -> EmailProcessResponse:
    return await service.approve_email(thread_id, payload, current_user.email, graph)


@router.get("/{thread_id}", response_model=EmailDetailResponse)
async def get_email(thread_id: str, service: ServiceDep) -> EmailDetailResponse:
    return await service.get_email(thread_id)
