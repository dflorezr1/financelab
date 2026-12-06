from uuid import UUID

from sqlalchemy import or_, select
from sqlalchemy.orm import Session
from datetime import date

from app.features.transactions.models import TransactionType
from app.features.transactions.models import Transaction
from app.features.transactions.schemas import TransactionCreate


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

    statement = select(Transaction).where(
        Transaction.user_id == user_id
    )

    if account_id is not None:
        statement = statement.where(
            or_(
                Transaction.source_account_id == account_id,
                Transaction.target_account_id == account_id,
            )
        )

    if date_from is not None:
        statement = statement.where(
            Transaction.date >= date_from
        )

    if date_to is not None:
        statement = statement.where(
            Transaction.date <= date_to
        )

    if category_id is not None:
        statement = statement.where(
            Transaction.category_id == category_id
        )

    if transaction_type is not None:
        statement = statement.where(
            Transaction.type == transaction_type
        )

    statement = (
        statement
        .order_by(
            Transaction.date.desc(),
            Transaction.created_at.desc(),
            Transaction.id.desc(),
        )
        .limit(limit)
        .offset(offset)
    )

    return list(db.scalars(statement).all())

def get_transaction(
    db: Session,
    user_id: UUID,
    transaction_id: UUID,
) -> Transaction | None:

    statement = select(Transaction).where(
        Transaction.id == transaction_id,
        Transaction.user_id == user_id,
    )

    return db.scalar(statement)


def create_transaction(
    db: Session,
    user_id: UUID,
    data: TransactionCreate,
) -> Transaction:

    transaction = Transaction(
        user_id=user_id,
        **data.model_dump(),
    )

    db.add(transaction)
    db.flush()

    return transaction
