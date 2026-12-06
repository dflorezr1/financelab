from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.features.accounts.models import Account
from app.features.accounts.schemas import AccountCreate


def list_accounts(
    db: Session,
    user_id: UUID,
) -> list[Account]:
    statement = (
        select(Account)
        .where(Account.user_id == user_id)
        .order_by(Account.created_at, Account.id)
    )

    return list(db.scalars(statement).all())


def get_account(
    db: Session,
    user_id: UUID,
    account_id: UUID,
) -> Account | None:
    statement = select(Account).where(
        Account.id == account_id,
        Account.user_id == user_id,
    )

    return db.scalar(statement)


def get_account_for_update(
    db: Session,
    user_id: UUID,
    account_id: UUID,
) -> Account | None:
    statement = (
        select(Account)
        .where(Account.user_id == user_id, Account.id == account_id)
        .with_for_update(of=Account)
    )
    return db.scalar(statement)


def create_account(
    db: Session,
    user_id: UUID,
    data: AccountCreate,
) -> Account:
    account = Account(
        user_id=user_id,
        **data.model_dump(),
    )

    db.add(account)
    db.flush()

    return account
