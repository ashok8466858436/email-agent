import logging
from uuid import uuid4

from langchain_core.exceptions import OutputParserException
from langchain_core.runnables import RunnableConfig
from langgraph.graph.state import CompiledStateGraph
from langgraph.types import Command
from openai import OpenAIError
from pydantic import ValidationError
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from src.enums.email_enums import ApprovalDecision, EmailSortField, EmailStatus, EmailType, SortOrder
from src.dto.email.email_payloads import (
    ApprovalRequest,
    EmailClassification,
    EmailDetailResponse,
    EmailPageResponse,
    EmailProcessResponse,
    EmailRequest,
    EmailSearchFilters,
    EmailStatsResponse,
    EmailSummaryResponse,
    ThreadIdResponse,
    WorkflowResponse,
)
from src.service import workflow_service
from src.exception.email_exceptions import (
    DuplicateThreadError,
    EmailNotFoundError,
    InvalidEmailStateError,
)
from src.models.email_models import Email
from src.repository.approval_repository import ApprovalRepository
from src.repository.email_repository import EmailRepository
from src.repository.reply_repository import ReplyRepository
from src.utils.llm_utils import get_llm

logger = logging.getLogger(__name__)

CLASSIFIER_PROMPT = """You are an email classifier. Classify the email into exactly one category:
- PROMOTIONAL: marketing, offers, discounts, newsletters, advertisements
- COMPLAINT: dissatisfaction, issues, problems, refunds, negative feedback
- WISH: greetings, congratulations, festival/birthday/anniversary wishes
- OTHER: anything that does not fit the above.

Subject: {subject}
Body: {body}"""


def email_classifier(email_request: EmailRequest) -> EmailType:
    """Classifies the email into one EmailType using the LLM; falls back to OTHER on failure."""
    classifier = get_llm().with_structured_output(EmailClassification, method="function_calling")
    prompt = CLASSIFIER_PROMPT.format(subject=email_request.subject, body=email_request.body)
    try:
        result = classifier.invoke(prompt)
        if isinstance(result, EmailClassification):
            return result.email_type
    except (OpenAIError, OutputParserException, ValidationError) as exc:
        logger.warning("Email classification failed, defaulting to OTHER: %s", exc)
    return EmailType.OTHER


def _thread_config(thread_id: str) -> RunnableConfig:
    return RunnableConfig(configurable={"thread_id": thread_id})


class EmailService:
    def __init__(self, session: AsyncSession):
        self.session = session
        self.emails = EmailRepository(session)
        self.approvals = ApprovalRepository(session)
        self.replies = ReplyRepository(session)

    # ---- used by the controller ----

    async def receive_email(self, payload: EmailRequest, graph: CompiledStateGraph) -> EmailProcessResponse:
        try:
            email = await self.emails.create(payload.thread_id, payload.sender, payload.subject, payload.body)
        except IntegrityError as exc:
            await self.session.rollback()
            raise DuplicateThreadError(f"thread_id '{payload.thread_id}' already exists") from exc

        await graph.ainvoke(
            {"email_id": email.id, **payload.model_dump()},
            config=_thread_config(payload.thread_id),
        )
        return await self._process_response(payload.thread_id)

    async def approve_email(
        self, thread_id: str, payload: ApprovalRequest, graph: CompiledStateGraph
    ) -> EmailProcessResponse:
        email = await self._get_email(thread_id)
        if email.status != EmailStatus.PENDING_APPROVAL:
            raise InvalidEmailStateError(f"Email is not pending approval (status={email.status.value})")

        await graph.ainvoke(
            Command(resume=payload.model_dump(mode="json")),
            config=_thread_config(thread_id),
        )
        return await self._process_response(thread_id)

    async def get_email(self, thread_id: str) -> EmailDetailResponse:
        email = await self._get_email(thread_id)
        reply = await self.replies.get_latest(email.id)
        return EmailDetailResponse(
            thread_id=email.thread_id,
            sender=email.sender,
            subject=email.subject,
            email_type=email.email_type,
            status=email.status,
            created_at=email.created_at,
            updated_at=email.updated_at,
            reply_content=reply.reply_content if reply else None,
        )

    async def list_emails(self, limit: int, offset: int) -> list[EmailSummaryResponse]:
        emails = await self.emails.list_recent(limit, offset)
        return [self._to_summary(e) for e in emails]

    async def get_stats(self) -> EmailStatsResponse:
        by_status = await self.emails.count_by_status()
        by_type = await self.emails.count_by_type()
        return EmailStatsResponse(
            total=sum(by_status.values()),
            by_status={s: by_status.get(s, 0) for s in EmailStatus},
            by_type={t: by_type.get(t, 0) for t in EmailType},
        )

    @staticmethod
    def new_thread_id() -> ThreadIdResponse:
        return ThreadIdResponse(thread_id=str(uuid4()))

    async def get_workflow(self, thread_id: str, graph: CompiledStateGraph) -> WorkflowResponse:
        email_status = await self.get_status(thread_id)
        return await workflow_service.get_workflow(graph, thread_id, email_status)

    async def search_emails(
        self,
        *,
        page: int,
        page_size: int,
        sort_by: EmailSortField,
        order: SortOrder,
        search: str | None = None,
        sender: str | None = None,
        subject: str | None = None,
        thread_id: str | None = None,
        email_status: EmailStatus | None = None,
        email_type: EmailType | None = None,
    ) -> EmailPageResponse:
        filters = EmailSearchFilters(
            search=search or None,
            sender=sender or None,
            subject=subject or None,
            thread_id=thread_id or None,
            status=email_status,
            email_type=email_type,
        )
        emails, total = await self.emails.search(filters, sort_by, order, page_size, (page - 1) * page_size)
        return EmailPageResponse(
            items=[self._to_summary(e) for e in emails],
            total=total,
            page=page,
            page_size=page_size,
            total_pages=max(1, -(-total // page_size)),
        )

    @staticmethod
    def _to_summary(email: Email) -> EmailSummaryResponse:
        return EmailSummaryResponse(
            thread_id=email.thread_id,
            sender=email.sender,
            subject=email.subject,
            email_type=email.email_type,
            status=email.status,
            created_at=email.created_at,
            updated_at=email.updated_at,
        )

    async def get_status(self, thread_id: str) -> EmailStatus:
        return (await self._get_email(thread_id)).status

    # ---- used by the graph nodes ----

    async def update_status(self, email_id: int, status: EmailStatus, email_type: EmailType | None = None) -> None:
        await self.emails.update(email_id, status, email_type)

    async def record_approval(
        self, email_id: int, approved_by: str, decision: ApprovalDecision, comment: str | None
    ) -> None:
        await self.approvals.create(email_id, approved_by, decision, comment)
        status = EmailStatus.APPROVED if decision == ApprovalDecision.APPROVED else EmailStatus.REJECTED
        await self.emails.update(email_id, status)

    async def save_reply(self, email_id: int, reply_content: str) -> None:
        await self.replies.create(email_id, reply_content)
        await self.emails.update(email_id, EmailStatus.REPLIED)

    # ---- helpers ----

    async def _get_email(self, thread_id: str) -> Email:
        email = await self.emails.get_by_thread_id(thread_id)
        if email is None:
            raise EmailNotFoundError(f"Email with thread_id '{thread_id}' not found")
        return email

    async def _process_response(self, thread_id: str) -> EmailProcessResponse:
        email = await self._get_email(thread_id)
        await self.session.refresh(email)  # graph nodes updated it in another session
        reply = await self.replies.get_latest(email.id)
        return EmailProcessResponse(
            thread_id=email.thread_id,
            email_type=email.email_type,
            status=email.status,
            reply_content=reply.reply_content if reply else None,
        )
