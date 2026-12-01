import hmac
from datetime import UTC, datetime, timedelta
from threading import Lock
from typing import Annotated

from fastapi import Cookie, Header, HTTPException, Request

from app.core.config import settings
from app.db.session import SessionLocal
from app.modules.identity.application.services import IdentityService
from app.modules.identity.domain.exceptions import AuthenticationError
from app.modules.identity.infrastructure.repositories import (
    SqlAlchemyIdentityUnitOfWork,
)
from app.modules.personal_finance.application.bank_import import BankImportService
from app.modules.personal_finance.application.services import PersonalFinanceService
from app.modules.personal_finance.infrastructure.repositories import (
    SqlAlchemyUnitOfWork,
)

identity_service = IdentityService(
    lambda: SqlAlchemyIdentityUnitOfWork(SessionLocal),
    public_registration_enabled=settings.public_registration_enabled,
    session_ttl=timedelta(minutes=settings.auth_session_ttl_minutes),
)
finance_service = PersonalFinanceService(lambda: SqlAlchemyUnitOfWork(SessionLocal))
bank_import_service = BankImportService(lambda: SqlAlchemyUnitOfWork(SessionLocal))


_auth_attempts: dict[str, list[datetime]] = {}
_auth_attempts_lock = Lock()


def check_auth_attempt_limit(key: str) -> None:
    now = datetime.now(UTC)
    cutoff = now - timedelta(minutes=15)
    with _auth_attempts_lock:
        attempts = [
            attempt for attempt in _auth_attempts.get(key, []) if attempt > cutoff
        ]
        if len(attempts) >= 5:
            raise HTTPException(
                status_code=429,
                detail={
                    "code": "too_many_attempts",
                    "message": "Too many authentication attempts.",
                },
            )
        _auth_attempts[key] = attempts


def record_auth_attempt(key: str) -> None:
    with _auth_attempts_lock:
        _auth_attempts.setdefault(key, []).append(datetime.now(UTC))


def clear_auth_attempts(key: str) -> None:
    with _auth_attempts_lock:
        _auth_attempts.pop(key, None)


def get_current_user(
    request: Request,
    session_secret: Annotated[
        str | None,
        Cookie(alias=settings.auth_session_cookie_name),
    ] = None,
    csrf_cookie: Annotated[
        str | None,
        Cookie(alias=settings.csrf_cookie_name),
    ] = None,
    x_csrf_token: Annotated[str | None, Header(alias="X-CSRF-Token")] = None,
):
    if session_secret is None:
        raise HTTPException(
            status_code=401,
            detail={"code": "unauthenticated", "message": "Authentication required."},
        )
    if request.method in {"POST", "PUT", "PATCH", "DELETE"}:
        if (
            not csrf_cookie
            or not x_csrf_token
            or not hmac.compare_digest(
                csrf_cookie.encode("utf-8"),
                x_csrf_token.encode("utf-8"),
            )
        ):
            raise HTTPException(
                status_code=403,
                detail={"code": "csrf_failed", "message": "CSRF validation failed."},
            )
    try:
        user, _ = identity_service.resolve_session(session_secret)
    except AuthenticationError as exc:
        raise HTTPException(
            status_code=401,
            detail={"code": "unauthenticated", "message": "Authentication required."},
        ) from exc
    return user


def get_session_secret(
    request: Request,
) -> str:
    secret = request.cookies.get(settings.auth_session_cookie_name)
    if secret is None:
        raise HTTPException(
            status_code=401,
            detail={"code": "unauthenticated", "message": "Authentication required."},
        )
    return secret
