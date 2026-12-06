from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.core.config import settings
from app.features.auth import repository, security
from app.features.users import repository as users_repository
from app.features.users.models import User


def login(
    db: Session,
    email: str,
    password: str,
) -> tuple[User, str] | None:

    user = users_repository.get_by_email(
        db,
        email.strip().lower(),
    )

    if user is None:
        return None

    if not security.verify_password(
        password,
        user.password_hash,
    ):
        return None

    token = security.generate_token()

    expires_at = datetime.now(timezone.utc) + timedelta(
        minutes=settings.auth_session_ttl_minutes
    )

    repository.create_session(
        db=db,
        user_id=user.id,
        token_hash=security.hash_token(token),
        expires_at=expires_at,
    )

    db.commit()

    return user, token


def logout(db: Session, token: str) -> None:
    session = repository.get_session(
        db,
        security.hash_token(token),
    )

    if session is not None:
        repository.delete_session(db, session)
        db.commit()
