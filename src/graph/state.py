from pydantic import BaseModel

from src.enums.email_enums import ApprovalDecision, EmailType


class EmailState(BaseModel):
    email_id: int
    thread_id: str
    sender: str
    subject: str
    body: str
    email_type: EmailType | None = None
    decision: ApprovalDecision | None = None
    approved_by: str | None = None
    comment: str | None = None
    reply_content: str | None = None
