from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.models.email_models import EmailReply


class ReplyRepository:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def create(self, email_id: int, reply_content: str) -> EmailReply:
        reply = EmailReply(email_id=email_id, reply_content=reply_content)
        self.session.add(reply)
        await self.session.commit()
        await self.session.refresh(reply)
        return reply

    async def get_latest(self, email_id: int) -> EmailReply | None:
        result = await self.session.execute(
            select(EmailReply).where(EmailReply.email_id == email_id).order_by(EmailReply.sent_at.desc()).limit(1)
        )
        return result.scalar_one_or_none()

    async def delete_for_email(self, email_id: int) -> None:
        await self.session.execute(delete(EmailReply).where(EmailReply.email_id == email_id))
        await self.session.commit()
