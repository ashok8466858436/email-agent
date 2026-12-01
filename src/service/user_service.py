import math
from datetime import UTC, datetime, timedelta

import jwt
from sqlalchemy.ext.asyncio import AsyncSession

from src.dto.auth.auth_payloads import (
    ChangePasswordRequest,
    CreateAccountRequest,
    LoginRequest,
    RefreshRequest,
    TokenResponse,
    UpdateAccountRequest,
    UserPageResponse,
    UserResponse,
)
from src.enums.email_enums import SortOrder
from src.enums.user_enums import UserSortField
from src.exception.auth_exceptions import (
    InvalidCredentialsError,
    InvalidPasswordChangeError,
    PermissionDeniedError,
    UserAlreadyExistsError,
    UserNotFoundError,
)
from src.models.models import User, UserRole
from src.repository import repository
from src.service.auth_service import (
    create_access_token,
    create_refresh_token,
    decode_refresh_token,
    hash_password,
    hash_token,
    verify_password,
)


class UserService:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def login(self, body: LoginRequest) -> TokenResponse:
        user = await repository.get_by_email(self.session, body.email)
        if user is None or not user.is_active or not verify_password(body.password, user.hashed_password):
            raise InvalidCredentialsError("Invalid email or password")
        return await self._issue_tokens(user)

    async def refresh(self, body: RefreshRequest) -> TokenResponse:
        invalid = InvalidCredentialsError("Invalid or expired refresh token")
        try:
            user_id = int(decode_refresh_token(body.refresh_token)["sub"])
        except (jwt.PyJWTError, KeyError, ValueError):
            raise invalid
        row = await repository.get_refresh_token_by_hash(self.session, hash_token(body.refresh_token))
        if row is None or row.user_id != user_id:
            raise invalid
        if row.revoked_at is not None:
            # Reuse of a rotated/revoked token: assume theft and revoke every session of this user.
            await repository.revoke_all_refresh_tokens(self.session, user_id)
            raise invalid
        if row.expires_at <= datetime.now(UTC):
            raise invalid
        user = await repository.get_by_id(self.session, user_id)
        if user is None or not user.is_active:
            raise invalid
        await repository.revoke_refresh_token(self.session, row)
        return await self._issue_tokens(user)

    async def logout(self, body: RefreshRequest) -> None:
        row = await repository.get_refresh_token_by_hash(self.session, hash_token(body.refresh_token))
        if row is not None and row.revoked_at is None:
            await repository.revoke_refresh_token(self.session, row)

    async def _issue_tokens(self, user: User) -> TokenResponse:
        token, expires_in = create_access_token(user.id, user.username, user.role.value)
        refresh_token, refresh_expires_in = create_refresh_token(user.id)
        await repository.create_refresh_token(
            self.session,
            user_id=user.id,
            token_hash=hash_token(refresh_token),
            jti=decode_refresh_token(refresh_token)["jti"],
            expires_at=datetime.now(UTC) + timedelta(seconds=refresh_expires_in),
        )
        return TokenResponse(
            access_token=token,
            expires_in=expires_in,
            refresh_token=refresh_token,
            refresh_expires_in=refresh_expires_in,
            username=user.username,
            email=user.email,
            role=user.role,
        )

    async def create_admin(self, body: CreateAccountRequest, creator: User) -> User:
        return await self._create(body, UserRole.ADMIN, creator)

    async def create_user(self, body: CreateAccountRequest, creator: User) -> User:
        return await self._create(body, UserRole.USER, creator)

    async def create_super_admin(self, body: CreateAccountRequest, creator: User) -> User:
        if creator.role != UserRole.SUPER_ADMIN:
            raise PermissionDeniedError("Only a super admin can create another super admin")
        return await self._create(body, UserRole.SUPER_ADMIN, creator)

    async def list_super_admins(
        self,
        page: int,
        page_size: int,
        search: str | None,
        is_active: bool | None,
        sort_by: UserSortField,
        order: SortOrder,
    ) -> UserPageResponse:
        return await self._search(UserRole.SUPER_ADMIN, None, page, page_size, search, is_active, sort_by, order)

    async def list_admins(
        self,
        page: int,
        page_size: int,
        search: str | None,
        is_active: bool | None,
        sort_by: UserSortField,
        order: SortOrder,
    ) -> UserPageResponse:
        return await self._search(UserRole.ADMIN, None, page, page_size, search, is_active, sort_by, order)

    async def list_users(
        self,
        current: User,
        page: int,
        page_size: int,
        search: str | None,
        is_active: bool | None,
        sort_by: UserSortField,
        order: SortOrder,
    ) -> UserPageResponse:
        # Admins see the users they created; the super admin sees all users.
        created_by = None if current.role == UserRole.SUPER_ADMIN else current.id
        return await self._search(UserRole.USER, created_by, page, page_size, search, is_active, sort_by, order)

    async def update_account(self, user_id: int, body: UpdateAccountRequest, current: User) -> User:
        target = await self._get_manageable(user_id, current)
        fields: dict[str, object] = {}
        if body.username is not None and body.username != target.username:
            existing = await repository.get_by_username(self.session, body.username)
            if existing and existing.id != target.id:
                raise UserAlreadyExistsError("Username already exists")
            fields["username"] = body.username
        if body.email is not None and body.email.lower() != target.email:
            existing = await repository.get_by_email(self.session, body.email)
            if existing and existing.id != target.id:
                raise UserAlreadyExistsError("Email already exists")
            fields["email"] = body.email.lower()
        if body.password:
            fields["hashed_password"] = hash_password(body.password)
        if body.is_active is not None and body.is_active != target.is_active:
            fields["is_active"] = body.is_active
        if not fields:
            return target
        # A new password or a disabled account must end every existing session.
        if "hashed_password" in fields or fields.get("is_active") is False:
            await repository.revoke_all_refresh_tokens(self.session, target.id)
        return await repository.update_user(self.session, target, **fields)

    async def change_password(self, user: User, body: ChangePasswordRequest) -> None:
        if not verify_password(body.current_password, user.hashed_password):
            raise InvalidPasswordChangeError("Current password is incorrect")
        if body.new_password == body.current_password:
            raise InvalidPasswordChangeError("New password must differ from the current password")
        await repository.update_user(self.session, user, hashed_password=hash_password(body.new_password))
        # Changing the password signs the account out everywhere.
        await repository.revoke_all_refresh_tokens(self.session, user.id)

    async def delete_account(self, user_id: int, current: User) -> None:
        target = await self._get_manageable(user_id, current)
        await repository.delete_user(self.session, target)

    async def _get_manageable(self, user_id: int, current: User) -> User:
        target = await repository.get_by_id(self.session, user_id)
        if target is None:
            raise UserNotFoundError("User not found")
        if target.id == current.id:
            raise PermissionDeniedError("You cannot modify your own account here")
        if target.role == UserRole.SUPER_ADMIN:
            raise PermissionDeniedError("The super admin account cannot be modified")
        if current.role != UserRole.SUPER_ADMIN and (target.role != UserRole.USER or target.created_by != current.id):
            raise PermissionDeniedError("You can only manage users you created")
        return target

    async def _create(self, body: CreateAccountRequest, role: UserRole, creator: User) -> User:
        if await repository.get_by_username(self.session, body.username):
            raise UserAlreadyExistsError("Username already exists")
        if await repository.get_by_email(self.session, body.email):
            raise UserAlreadyExistsError("Email already exists")
        return await repository.create_user(
            self.session, body.username, body.email, hash_password(body.password), role, creator.id
        )

    async def _search(
        self,
        role: UserRole,
        created_by: int | None,
        page: int,
        page_size: int,
        search: str | None,
        is_active: bool | None,
        sort_by: UserSortField,
        order: SortOrder,
    ) -> UserPageResponse:
        items, total = await repository.search_users(
            self.session, role, created_by, (search or "").strip() or None, is_active, sort_by, order, page, page_size
        )
        return UserPageResponse(
            items=[UserResponse.model_validate(u) for u in items],
            total=total,
            page=page,
            page_size=page_size,
            total_pages=math.ceil(total / page_size) if total else 0,
        )
