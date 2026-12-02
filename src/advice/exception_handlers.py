from fastapi import FastAPI, Request, status
from fastapi.responses import JSONResponse

from src.exception.auth_exceptions import (
    InvalidCredentialsError,
    InvalidPasswordChangeError,
    PermissionDeniedError,
    UserAlreadyExistsError,
    UserNotFoundError,
)
from src.exception.email_exceptions import (
    DuplicateThreadError,
    EmailNotFoundError,
    EmailProcessingError,
    InvalidEmailStateError,
)

_STATUS_BY_EXCEPTION: dict[type[Exception], int] = {
    InvalidCredentialsError: status.HTTP_401_UNAUTHORIZED,
    InvalidPasswordChangeError: status.HTTP_400_BAD_REQUEST,
    UserAlreadyExistsError: status.HTTP_409_CONFLICT,
    UserNotFoundError: status.HTTP_404_NOT_FOUND,
    PermissionDeniedError: status.HTTP_403_FORBIDDEN,
    EmailNotFoundError: status.HTTP_404_NOT_FOUND,
    DuplicateThreadError: status.HTTP_409_CONFLICT,
    InvalidEmailStateError: status.HTTP_409_CONFLICT,
    EmailProcessingError: status.HTTP_502_BAD_GATEWAY,
}


def register_exception_handlers(app: FastAPI) -> None:
    """Maps domain exceptions raised by services to HTTP responses, keeping controllers free of try/except."""
    for exc_type, status_code in _STATUS_BY_EXCEPTION.items():

        async def _handler(_: Request, exc: Exception, code: int = status_code) -> JSONResponse:
            return JSONResponse(status_code=code, content={"detail": str(exc)})

        app.add_exception_handler(exc_type, _handler)
