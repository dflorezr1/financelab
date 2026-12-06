from datetime import date
from uuid import UUID

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.features.accounts import repository as accounts_repository
from app.features.categories import repository as categories_repository
from app.features.transactions import repository
from app.features.transactions.models import (
    Transaction,
    TransactionType,
)
from app.features.transactions.schemas import TransactionCreate


def validate_transaction(
    db: Session,
    user_id: UUID,
    data: TransactionCreate,
) -> None:

    source = None
    target = None

    if data.source_account_id is not None:
        source = accounts_repository.get_account(
            db, user_id, data.source_account_id
        )

        if source is None or source.is_archived:
            raise ValueError("Invalid source account.")

    if data.target_account_id is not None:
        target = accounts_repository.get_account(
            db, user_id, data.target_account_id
        )

        if target is None or target.is_archived:
            raise ValueError("Invalid target account.")

    if data.type == TransactionType.INCOME:
        if source is not None or target is None:
            raise ValueError("Invalid income transaction.")

    elif data.type == TransactionType.EXPENSE:
        if source is None or target is not None:
            raise ValueError("Invalid expense transaction.")

    elif data.type == TransactionType.TRANSFER:
        if source is None or target is None:
            raise ValueError("Transfer requires two accounts.")

        if source.id == target.id:
            raise ValueError("Accounts must be different.")

        if source.currency != target.currency:
            raise ValueError(
                "Multicurrency transfers are not supported."
            )

        if data.category_id is not None:
            raise ValueError("Transfers cannot have a category.")

    if data.category_id is not None:
        category = categories_repository.get_category(
            db, user_id, data.category_id
        )

        if category is None:
            raise ValueError("Invalid category.")

        if category.type.value != data.type.value:
            raise ValueError("Category type mismatch.")

    for account in (source, target):
        if account is not None:
            if data.date < account.initial_balance_date:
                raise ValueError(
                    "Transaction predates the opening balance."
                )

    if data.date > date.today():
        raise ValueError("Future transactions are not supported.")


def create_transaction(
    db: Session,
    user_id: UUID,
    data: TransactionCreate,
) -> Transaction:

    validate_transaction(db, user_id, data)

    try:
        transaction = repository.create_transaction(
            db, user_id, data
        )

        db.commit()

    except IntegrityError:
        db.rollback()
        raise ValueError(
            "Unable to register transaction."
        ) from None

    return transaction


def list_transactions(
    db: Session,
    user_id: UUID,
    account_id: UUID | None = None,
    limit: int = 50,
    offset: int = 0,
    date_from: date | None = None,
    date_to: date | None = None,
    category_id: UUID | None = None,
    transaction_type: TransactionType | None = None,
) -> list[Transaction]:

    return repository.list_transactions(
        db=db,
        user_id=user_id,
        account_id=account_id,
        limit=limit,
        offset=offset,
        date_from=date_from,
        date_to=date_to,
        category_id=category_id,
        transaction_type=transaction_type,
    )
