import re
from collections.abc import Callable, Iterable

import jwt
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from src.config.db_config import get_session
from src.models.models import User, UserRole
from src.repository import repository
from src.service.auth_service import decode_access_token

_bearer = HTTPBearer(auto_error=False)

ALL_ROLES = frozenset(UserRole)
ADMIN_ROLES = frozenset({UserRole.ADMIN, UserRole.SUPER_ADMIN})

# (method, path regex, allowed roles) — first match wins. Unmatched paths: any authenticated user.
ACCESS_RULES: list[tuple[str, re.Pattern[str], frozenset[UserRole]]] = [
    ("*", re.compile(r"^/graph(/.*)?$"), ADMIN_ROLES),
    ("POST", re.compile(r"^/emails/[^/]+/approve$"), ADMIN_ROLES),
    ("*", re.compile(r"^/emails(/.*)?$"), ALL_ROLES),
]


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    session: AsyncSession = Depends(get_session),
) -> User:
    unauthorized = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or missing token",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise unauthorized
    try:
        payload = decode_access_token(credentials.credentials)
        user_id = int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        raise unauthorized
    user = await repository.get_by_id(session, user_id)
    if user is None or not user.is_active:
        raise unauthorized
    return user


def require_roles(*roles: UserRole) -> Callable:
    allowed = frozenset(roles)

    async def _checker(user: User = Depends(get_current_user)) -> User:
        if user.role not in allowed:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient permissions")
        return user

    return _checker


def _allowed_roles(method: str, path: str, rules: Iterable = ACCESS_RULES) -> frozenset[UserRole]:
    for rule_method, pattern, roles in rules:
        if rule_method in ("*", method) and pattern.match(path):
            return roles
    return ALL_ROLES


async def authorize(request: Request, user: User = Depends(get_current_user)) -> User:
    """Router-level dependency: authenticates and applies ACCESS_RULES without touching controllers."""
    if user.role not in _allowed_roles(request.method, request.url.path):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient permissions")
    request.state.user = user
    return user
