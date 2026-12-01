from sqlalchemy.ext.asyncio import AsyncSession

from src.enums.email_enums import ApprovalDecision
from src.models.email_models import EmailApproval


class ApprovalRepository:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def create(
        self, email_id: int, approved_by: str, decision: ApprovalDecision, comment: str | None
    ) -> EmailApproval:
        approval = EmailApproval(email_id=email_id, approved_by=approved_by, decision=decision, comment=comment)
        self.session.add(approval)
        await self.session.commit()
        await self.session.refresh(approval)
        return approval
