from typing import Annotated

from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession

from src.config.db_config import get_session
from src.service.email_service import EmailService
from src.service.user_service import UserService


def get_email_service(session: Annotated[AsyncSession, Depends(get_session)]) -> EmailService:
    return EmailService(session)


def get_user_service(session: Annotated[AsyncSession, Depends(get_session)]) -> UserService:
    return UserService(session)


ServiceDep = Annotated[EmailService, Depends(get_email_service)]
UserServiceDep = Annotated[UserService, Depends(get_user_service)]
