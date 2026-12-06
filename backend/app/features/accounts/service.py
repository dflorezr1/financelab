from uuid import UUID

from sqlalchemy.orm import Session

from app.features.accounts import repository
from app.features.accounts.models import Account
from app.features.accounts.schemas import AccountCreate, AccountUpdate


def list_accounts(
    db: Session,
    user_id: UUID,
) -> list[Account]:
    return repository.list_accounts(db, user_id)


def create_account(
    db: Session,
    user_id: UUID,
    data: AccountCreate,
) -> Account:
    account = repository.create_account(db, user_id, data)
    db.commit()
    db.refresh(account)

    return account


def update_account(
    db: Session,
    user_id: UUID,
    account_id: UUID,
    data: AccountUpdate,
) -> Account | None:
    account = repository.get_account(db, user_id, account_id)

    if account is None:
        return None

    account.name = data.name
    account.icon = data.icon

    db.commit()
    db.refresh(account)

    return account


def archive_account(
    db: Session,
    user_id: UUID,
    account_id: UUID,
) -> Account | None:
    account = repository.get_account(db, user_id, account_id)

    if account is None:
        return None

    account.is_archived = True

    db.commit()
    db.refresh(account)

    return account
