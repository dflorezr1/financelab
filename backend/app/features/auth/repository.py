from datetime import datetime, timezone
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.features.auth.models import AuthSession


def create_session(
    db: Session,
    user_id: UUID,
    token_hash: str,
    expires_at: datetime,
) -> AuthSession:
    session = AuthSession(
        user_id=user_id,
        token_hash=token_hash,
        expires_at=expires_at,
    )

    db.add(session)
    db.flush()

    return session


def get_session(
    db: Session,
    token_hash: str,
) -> AuthSession | None:
    statement = select(AuthSession).where(
        AuthSession.token_hash == token_hash,
        AuthSession.expires_at > datetime.now(timezone.utc),
    )

    return db.scalar(statement)


def delete_session(
    db: Session,
    session: AuthSession,
) -> None:
    db.delete(session)
