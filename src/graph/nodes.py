import asyncio
import logging
import re
from typing import Any

from langgraph.types import interrupt

from src.properties.app_properties import get_config
from src.config.db_config import SessionLocal
from src.enums.email_enums import ApprovalDecision, EmailStatus, EmailType
from src.dto.email.email_payloads import EmailRequest
from src.graph.state import EmailState
from src.service.email_service import EmailService, email_classifier
from src.utils.llm_utils import get_llm

logger = logging.getLogger(__name__)

REPLY_PROMPT = """You are a polite customer support assistant. Write a short, professional reply
to the customer email below. The email category is {email_type} (for your context only).
{extra}
Rules:
- Never use placeholders or square brackets such as [Customer's Name], [Your Name], [Company].
- Greet the customer by name only if the name clearly appears in the email; otherwise start with "Hello,".
- Do not mention the email category or that the email was classified.
- End with exactly:
Best regards,
{signature}

Subject: {subject}
Body: {body}

Reply:"""

PLACEHOLDER_PATTERN = re.compile(r"[ \t]*\[[^\]\n]*]")


async def classify_email(state: EmailState) -> dict[str, Any]:
    request = EmailRequest(
        thread_id=state.thread_id, sender=state.sender, subject=state.subject, body=state.body
    )
    email_type = await asyncio.to_thread(email_classifier, request)
    status = EmailStatus.IGNORED if email_type in NO_REPLY_TYPES else EmailStatus.RECEIVED
    async with SessionLocal() as session:
        await EmailService(session).update_status(state.email_id, status, email_type)
    return {"email_type": email_type}


async def mark_pending_approval(state: EmailState) -> dict[str, Any]:
    async with SessionLocal() as session:
        await EmailService(session).update_status(state.email_id, EmailStatus.PENDING_APPROVAL)
    return {}


async def human_approval(state: EmailState) -> dict[str, Any]:
    # Pauses the run; resumed via Command(resume={...}). Code before interrupt() re-runs on resume,
    # so DB writes happen only after it.
    answer: dict[str, Any] = interrupt(
        {"thread_id": state.thread_id, "subject": state.subject, "body": state.body}
    )
    decision = ApprovalDecision(answer["decision"])
    async with SessionLocal() as session:
        await EmailService(session).record_approval(
            state.email_id, answer["approved_by"], decision, answer.get("comment")
        )
    return {"decision": decision, "approved_by": answer["approved_by"], "comment": answer.get("comment")}


async def generate_reply(state: EmailState) -> dict[str, Any]:
    comment = state.comment
    extra = f"Reviewer note to consider: {comment}" if comment else ""
    prompt = REPLY_PROMPT.format(
        email_type=(state.email_type or EmailType.OTHER).value,
        extra=extra,
        signature=get_config().SUPPORT_SIGNATURE,
        subject=state.subject,
        body=state.body,
    )
    response = await get_llm().ainvoke(prompt)
    return {"reply_content": _remove_placeholders(response.text)}


def _remove_placeholders(text: str) -> str:
    """Safety net: strips any leftover [Placeholder] tokens the LLM may still emit."""
    cleaned = PLACEHOLDER_PATTERN.sub("", text)
    cleaned = re.sub(r"[ \t]+([,.!?])", r"\1", cleaned)
    cleaned = re.sub(r"^(Dear|Hi|Hello)\s*,", "Hello,", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"[ \t]+$", "", cleaned, flags=re.MULTILINE)
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned)
    cleaned = re.sub(r"(Best regards,)\n\n", r"\1\n", cleaned)
    return cleaned.strip()


async def send_email(state: EmailState) -> dict[str, Any]:
    # Mock sender: real SMTP/provider integration is out of scope.
    logger.info("Sending reply to %s for thread %s", state.sender, state.thread_id)
    async with SessionLocal() as session:
        await EmailService(session).save_reply(state.email_id, state.reply_content or "")
    return {}


NO_REPLY_TYPES = frozenset({EmailType.PROMOTIONAL})


def route_after_classify(state: EmailState) -> str:
    if state.email_type in NO_REPLY_TYPES:
        return "__end__"
    return "mark_pending_approval" if state.email_type == EmailType.COMPLAINT else "generate_reply"


def route_after_approval(state: EmailState) -> str:
    return "generate_reply" if state.decision == ApprovalDecision.APPROVED else "__end__"
