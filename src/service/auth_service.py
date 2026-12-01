import hashlib
from datetime import UTC, datetime, timedelta
from uuid import uuid4

import bcrypt
import jwt

from src.properties.auth_properties import get_auth_settings

ACCESS_TOKEN_TYPE = "access"
REFRESH_TOKEN_TYPE = "refresh"


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(password: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode(), hashed.encode())
    except ValueError:
        return False


def create_access_token(user_id: int, username: str, role: str) -> tuple[str, int]:
    s = get_auth_settings()
    expires_in = s.ACCESS_TOKEN_EXPIRE_MINUTES * 60
    now = datetime.now(UTC)
    payload = {
        "sub": str(user_id),
        "username": username,
        "role": role,
        "type": ACCESS_TOKEN_TYPE,
        "iat": now,
        "exp": now + timedelta(seconds=expires_in),
    }
    return jwt.encode(payload, s.JWT_SECRET.get_secret_value(), algorithm=s.JWT_ALGORITHM), expires_in


def create_refresh_token(user_id: int) -> tuple[str, int]:
    s = get_auth_settings()
    expires_in = s.REFRESH_TOKEN_EXPIRE_DAYS * 24 * 60 * 60
    now = datetime.now(UTC)
    payload = {
        "sub": str(user_id),
        "type": REFRESH_TOKEN_TYPE,
        "jti": uuid4().hex,
        "iat": now,
        "exp": now + timedelta(seconds=expires_in),
    }
    return jwt.encode(payload, s.JWT_SECRET.get_secret_value(), algorithm=s.JWT_ALGORITHM), expires_in


def _decode(token: str, expected_type: str) -> dict:
    s = get_auth_settings()
    payload = jwt.decode(token, s.JWT_SECRET.get_secret_value(), algorithms=[s.JWT_ALGORITHM])
    if payload.get("type") != expected_type:
        raise jwt.InvalidTokenError(f"Expected {expected_type} token")
    return payload


def decode_access_token(token: str) -> dict:
    return _decode(token, ACCESS_TOKEN_TYPE)


def decode_refresh_token(token: str) -> dict:
    return _decode(token, REFRESH_TOKEN_TYPE)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()
