import hmac

from fastapi import Depends, HTTPException, Request, Header
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import get_db
from app.features.auth import repository, security
from app.features.users.models import User


def get_session_token(request: Request) -> str:
    token = request.cookies.get(
        settings.auth_session_cookie_name
    )

    if not token:
        raise HTTPException(
            status_code=401,
            detail="Authentication required.",
        )

    return token


def get_current_user(
    db: Session = Depends(get_db),
    token: str = Depends(get_session_token),
) -> User:

    session = repository.get_session(
        db,
        security.hash_token(token),
    )

    if session is None:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired session.",
        )

    user = db.get(User, session.user_id)

    if user is None:
        raise HTTPException(
            status_code=401,
            detail="Invalid session.",
        )

    return user


def require_csrf(
    token: str = Depends(get_session_token),
    received: str = Header(default="", alias="X-CSRF-Token"),
) -> None:

    expected = security.generate_csrf_token(token)

    if not hmac.compare_digest(received.encode(), expected.encode()):
        raise HTTPException(
            status_code=403,
            detail="Invalid CSRF token.",
        )
