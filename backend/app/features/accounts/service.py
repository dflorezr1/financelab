from uuid import UUID

from sqlalchemy import delete, or_, update
from sqlalchemy.orm import Session

from app.features.accounts import repository
from app.features.accounts.models import Account
from app.features.accounts.schemas import AccountCreate, AccountUpdate
from app.features.transactions.models import Transaction, TransactionType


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


def delete_account(
    db: Session,
    user_id: UUID,
    account_id: UUID,
) -> bool:
    account = repository.get_account_for_update(db, user_id, account_id)
    if account is None:
        return False

    db.execute(
        update(Transaction)
        .where(
            Transaction.user_id == user_id,
            Transaction.type == TransactionType.TRANSFER,
            Transaction.source_account_id == account_id,
        )
        .values(type=TransactionType.INCOME, source_account_id=None)
    )
    db.execute(
        update(Transaction)
        .where(
            Transaction.user_id == user_id,
            Transaction.type == TransactionType.TRANSFER,
            Transaction.target_account_id == account_id,
        )
        .values(type=TransactionType.EXPENSE, target_account_id=None)
    )
    db.execute(
        delete(Transaction).where(
            Transaction.user_id == user_id,
            or_(
                Transaction.source_account_id == account_id,
                Transaction.target_account_id == account_id,
            ),
        )
    )
    db.delete(account)
    db.commit()
    return True
