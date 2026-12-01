from datetime import UTC, datetime

from sqlalchemy import func, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from src.enums.email_enums import SortOrder
from src.enums.user_enums import UserSortField
from src.models.models import RefreshToken, User, UserRole


async def create_refresh_token(
    session: AsyncSession, user_id: int, token_hash: str, jti: str, expires_at: datetime
) -> RefreshToken:
    row = RefreshToken(user_id=user_id, token_hash=token_hash, jti=jti, expires_at=expires_at)
    session.add(row)
    await session.commit()
    return row


async def get_refresh_token_by_hash(session: AsyncSession, token_hash: str) -> RefreshToken | None:
    return await session.scalar(select(RefreshToken).where(RefreshToken.token_hash == token_hash))


async def revoke_refresh_token(session: AsyncSession, row: RefreshToken) -> None:
    row.revoked_at = datetime.now(UTC)
    await session.commit()


async def revoke_all_refresh_tokens(session: AsyncSession, user_id: int) -> None:
    await session.execute(
        update(RefreshToken)
        .where(RefreshToken.user_id == user_id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=datetime.now(UTC))
    )
    await session.commit()


async def get_by_username(session: AsyncSession, username: str) -> User | None:
    return await session.scalar(select(User).where(User.username == username))


async def get_by_email(session: AsyncSession, email: str) -> User | None:
    return await session.scalar(select(User).where(func.lower(User.email) == email.lower()))


async def get_by_id(session: AsyncSession, user_id: int) -> User | None:
    return await session.get(User, user_id)


async def exists_with_role(session: AsyncSession, role: UserRole) -> bool:
    return await session.scalar(select(User.id).where(User.role == role).limit(1)) is not None


async def create_user(
    session: AsyncSession, username: str, email: str, hashed_password: str, role: UserRole, created_by: int | None
) -> User:
    user = User(username=username, email=email.lower(), hashed_password=hashed_password, role=role, created_by=created_by)
    session.add(user)
    await session.commit()
    await session.refresh(user)
    return user


async def update_user(session: AsyncSession, user: User, **fields: object) -> User:
    for name, value in fields.items():
        setattr(user, name, value)
    await session.commit()
    await session.refresh(user)
    return user


async def delete_user(session: AsyncSession, user: User) -> None:
    await session.delete(user)
    await session.commit()


async def search_users(
    session: AsyncSession,
    role: UserRole,
    created_by: int | None = None,
    search: str | None = None,
    is_active: bool | None = None,
    sort_by: UserSortField = UserSortField.CREATED_AT,
    order: SortOrder = SortOrder.DESC,
    page: int = 1,
    page_size: int = 10,
) -> tuple[list[User], int]:
    conditions = [User.role == role]
    if created_by is not None:
        conditions.append(User.created_by == created_by)
    if is_active is not None:
        conditions.append(User.is_active == is_active)
    if search:
        pattern = f"%{search}%"
        conditions.append(or_(User.username.ilike(pattern), User.email.ilike(pattern)))

    total = await session.scalar(select(func.count()).select_from(User).where(*conditions)) or 0
    column = getattr(User, sort_by.value)
    primary = column.asc() if order == SortOrder.ASC else column.desc()
    stmt = (
        select(User)
        .where(*conditions)
        .order_by(primary, User.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    return list((await session.scalars(stmt)).all()), total
