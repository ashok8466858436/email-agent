from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field

from src.enums.email_enums import ApprovalDecision, EmailStatus, EmailType


class EmailRequest(BaseModel):
    thread_id: str
    sender: str
    subject: str
    body: str


class ThreadIdResponse(BaseModel):
    thread_id: str


class EmailResponse(BaseModel):
    code: str
    message: str
    message_code: str


class EmailClassification(BaseModel):
    email_type: EmailType = Field(description="The single category of the email")


class ApprovalRequest(BaseModel):
    # approved_by is not accepted from the client: the server records the signed-in user.
    decision: ApprovalDecision
    comment: str | None = None


class EmailProcessResponse(BaseModel):
    thread_id: str
    email_type: EmailType | None = None
    status: EmailStatus
    reply_content: str | None = None


class EmailDetailResponse(BaseModel):
    thread_id: str
    sender: str
    subject: str
    email_type: EmailType | None
    status: EmailStatus
    created_at: datetime
    updated_at: datetime
    reply_content: str | None = None


class EmailSummaryResponse(BaseModel):
    thread_id: str
    sender: str
    subject: str
    email_type: EmailType | None
    status: EmailStatus
    created_at: datetime
    updated_at: datetime


class EmailPageResponse(BaseModel):
    items: list[EmailSummaryResponse]
    total: int
    page: int
    page_size: int
    total_pages: int


class EmailStatsResponse(BaseModel):
    total: int
    by_status: dict[EmailStatus, int]
    by_type: dict[EmailType, int]


class EmailSearchFilters(BaseModel):
    search: str | None = None
    sender: str | None = None
    subject: str | None = None
    thread_id: str | None = None
    status: EmailStatus | None = None
    email_type: EmailType | None = None


class GraphNode(BaseModel):
    id: str
    name: str


class GraphEdge(BaseModel):
    source: str
    target: str
    conditional: bool


class GraphStructureResponse(BaseModel):
    nodes: list[GraphNode]
    edges: list[GraphEdge]


class WorkflowTask(BaseModel):
    id: str
    name: str
    result: Any = None
    error: str | None = None
    interrupts: list[Any] = []


class WorkflowCheckpoint(BaseModel):
    checkpoint_id: str | None
    parent_checkpoint_id: str | None
    step: int | None
    source: str | None
    created_at: str | None
    next: list[str]
    tasks: list[WorkflowTask]
    values: dict[str, Any]


class WorkflowInterrupt(BaseModel):
    id: str
    value: Any


class WorkflowResponse(BaseModel):
    thread_id: str
    status: EmailStatus
    has_checkpoints: bool
    next: list[str]
    paused_at: list[str]
    interrupts: list[WorkflowInterrupt]
    visited_nodes: list[str]
    values: dict[str, Any]
    history: list[WorkflowCheckpoint]
