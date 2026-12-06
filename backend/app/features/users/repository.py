from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.features.users.models import User


def get_by_id(db: Session, user_id: UUID) -> User | None:
    return db.get(User, user_id)


def get_by_email(db: Session, email: str) -> User | None:
    statement = select(User).where(User.email == email)
    return db.scalar(statement)


def create_user(
    db: Session,
    email: str,
    password_hash: str,
    name: str | None = None,
    base_currency: str = "EUR",
) -> User:
    user = User(
        email=email,
        password_hash=password_hash,
        name=name,
        base_currency=base_currency,
    )

    db.add(user)
    db.flush()

    return user
