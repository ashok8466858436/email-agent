from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from src.models.models import UserRole


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class RefreshRequest(BaseModel):
    refresh_token: str = Field(min_length=1)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    refresh_token: str
    refresh_expires_in: int
    username: str
    email: str
    role: UserRole


class CreateAccountRequest(BaseModel):
    username: str = Field(min_length=3, max_length=150)
    email: EmailStr = Field(max_length=255)
    password: str = Field(min_length=6, max_length=72)


class UpdateAccountRequest(BaseModel):
    username: str | None = Field(None, min_length=3, max_length=150)
    email: EmailStr | None = Field(None, max_length=255)
    password: str | None = Field(None, min_length=6, max_length=72)
    is_active: bool | None = None


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=72)
    new_password: str = Field(min_length=6, max_length=72)


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    email: str
    role: UserRole
    created_by: int | None
    is_active: bool
    created_at: datetime


class UserPageResponse(BaseModel):
    items: list[UserResponse]
    total: int
    page: int
    page_size: int
    total_pages: int
