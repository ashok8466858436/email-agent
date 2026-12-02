from sqlalchemy import Select, delete, func, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from src.dto.email.email_payloads import EmailSearchFilters
from src.enums.email_enums import EmailSortField, EmailStatus, EmailType, SortOrder
from src.models.email_models import Email


class EmailRepository:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def create(self, thread_id: str, sender: str, subject: str, body: str) -> Email:
        """Inserts a new email; raises IntegrityError if thread_id already exists."""
        email = Email(thread_id=thread_id, sender=sender, subject=subject, body=body, status=EmailStatus.RECEIVED)
        self.session.add(email)
        await self.session.commit()
        await self.session.refresh(email)
        return email

    async def get_by_thread_id(self, thread_id: str) -> Email | None:
        result = await self.session.execute(select(Email).where(Email.thread_id == thread_id))
        return result.scalar_one_or_none()

    async def count_by_status(self) -> dict[EmailStatus, int]:
        result = await self.session.execute(select(Email.status, func.count(Email.id)).group_by(Email.status))
        return {row[0]: row[1] for row in result.all()}

    async def count_by_type(self) -> dict[EmailType, int]:
        result = await self.session.execute(
            select(Email.email_type, func.count(Email.id)).where(Email.email_type.is_not(None)).group_by(Email.email_type)
        )
        return {row[0]: row[1] for row in result.all()}

    async def list_recent(self, limit: int, offset: int) -> list[Email]:
        result = await self.session.execute(
            select(Email).order_by(Email.created_at.desc(), Email.id.desc()).limit(limit).offset(offset)
        )
        return list(result.scalars().all())

    async def search(
        self,
        filters: EmailSearchFilters,
        sort_by: EmailSortField,
        order: SortOrder,
        limit: int,
        offset: int,
    ) -> tuple[list[Email], int]:
        """Returns one page of emails matching the filters plus the total number of matches."""
        query = self._apply_filters(select(Email), filters)
        total = await self.session.scalar(self._apply_filters(select(func.count(Email.id)), filters)) or 0

        column = getattr(Email, sort_by.value)
        ordering = column.asc() if order == SortOrder.ASC else column.desc()
        tiebreak = Email.id.asc() if order == SortOrder.ASC else Email.id.desc()
        result = await self.session.execute(query.order_by(ordering, tiebreak).limit(limit).offset(offset))
        return list(result.scalars().all()), total

    @staticmethod
    def _apply_filters(query: Select, filters: EmailSearchFilters) -> Select:
        if filters.status is not None:
            query = query.where(Email.status == filters.status)
        if filters.email_type is not None:
            query = query.where(Email.email_type == filters.email_type)
        for column, value in (
            (Email.sender, filters.sender),
            (Email.subject, filters.subject),
            (Email.thread_id, filters.thread_id),
        ):
            if value and value.strip():
                query = query.where(column.ilike(f"%{value.strip()}%"))
        if filters.search:
            pattern = f"%{filters.search.strip()}%"
            query = query.where(
                or_(Email.sender.ilike(pattern), Email.subject.ilike(pattern), Email.thread_id.ilike(pattern))
            )
        return query

    async def update(self, email_id: int, status: EmailStatus, email_type: EmailType | None = None) -> None:
        values: dict = {"status": status}
        if email_type is not None:
            values["email_type"] = email_type
        await self.session.execute(update(Email).where(Email.id == email_id).values(**values))
        await self.session.commit()

    async def delete(self, email_id: int) -> None:
        """Deletes an email; its approvals and replies go with it (ON DELETE CASCADE)."""
        await self.session.execute(delete(Email).where(Email.id == email_id))
        await self.session.commit()
