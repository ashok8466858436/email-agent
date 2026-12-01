from fastapi import APIRouter, Depends, Query, status

from src.dependencies.dependencies import get_current_user, require_roles
from src.dependencies.service_dependency import UserServiceDep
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
from src.models.models import User, UserRole

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=TokenResponse)
async def login(body: LoginRequest, service: UserServiceDep) -> TokenResponse:
    return await service.login(body)


@router.post("/refresh", response_model=TokenResponse)
async def refresh(body: RefreshRequest, service: UserServiceDep) -> TokenResponse:
    return await service.refresh(body)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(body: RefreshRequest, service: UserServiceDep) -> None:
    await service.logout(body)


@router.get("/me", response_model=UserResponse)
async def me(user: User = Depends(get_current_user)) -> User:
    return user


@router.post("/change-password", status_code=status.HTTP_204_NO_CONTENT)
async def change_password(
    body: ChangePasswordRequest,
    service: UserServiceDep,
    user: User = Depends(get_current_user),
) -> None:
    await service.change_password(user, body)


@router.post("/admins", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def create_admin(
    body: CreateAccountRequest,
    service: UserServiceDep,
    creator: User = Depends(require_roles(UserRole.SUPER_ADMIN)),
) -> User:
    return await service.create_admin(body, creator)


@router.get("/admins", response_model=UserPageResponse)
async def list_admins(
    service: UserServiceDep,
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
    search: str | None = Query(None, max_length=200),
    is_active: bool | None = Query(None),
    sort_by: UserSortField = Query(UserSortField.CREATED_AT),
    order: SortOrder = Query(SortOrder.DESC),
    _: User = Depends(require_roles(UserRole.SUPER_ADMIN)),
) -> UserPageResponse:
    return await service.list_admins(page, page_size, search, is_active, sort_by, order)


@router.post("/super-admins", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def create_super_admin(
    body: CreateAccountRequest,
    service: UserServiceDep,
    creator: User = Depends(require_roles(UserRole.SUPER_ADMIN)),
) -> User:
    return await service.create_super_admin(body, creator)


@router.get("/super-admins", response_model=UserPageResponse)
async def list_super_admins(
    service: UserServiceDep,
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
    search: str | None = Query(None, max_length=200),
    is_active: bool | None = Query(None),
    sort_by: UserSortField = Query(UserSortField.CREATED_AT),
    order: SortOrder = Query(SortOrder.DESC),
    _: User = Depends(require_roles(UserRole.SUPER_ADMIN)),
) -> UserPageResponse:
    return await service.list_super_admins(page, page_size, search, is_active, sort_by, order)


@router.post("/users", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def create_user(
    body: CreateAccountRequest,
    service: UserServiceDep,
    creator: User = Depends(require_roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
) -> User:
    return await service.create_user(body, creator)


@router.get("/users", response_model=UserPageResponse)
async def list_users(
    service: UserServiceDep,
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
    search: str | None = Query(None, max_length=200),
    is_active: bool | None = Query(None),
    sort_by: UserSortField = Query(UserSortField.CREATED_AT),
    order: SortOrder = Query(SortOrder.DESC),
    current: User = Depends(require_roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
) -> UserPageResponse:
    return await service.list_users(current, page, page_size, search, is_active, sort_by, order)


@router.patch("/users/{user_id}", response_model=UserResponse)
async def update_account(
    user_id: int,
    body: UpdateAccountRequest,
    service: UserServiceDep,
    current: User = Depends(require_roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
) -> User:
    return await service.update_account(user_id, body, current)


@router.delete("/users/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_account(
    user_id: int,
    service: UserServiceDep,
    current: User = Depends(require_roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
) -> None:
    await service.delete_account(user_id, current)
