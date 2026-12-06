from uuid import UUID
from typing import Literal
from calendar import monthrange

from sqlalchemy import or_, select
from sqlalchemy.orm import Session
from datetime import date

from app.features.transactions.models import TransactionType
from app.features.transactions.models import Transaction
from app.features.transactions.schemas import TransactionCreate
from app.features.accounts.models import Account
from app.features.categories.models import Category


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
    search: str | None = None,
    sort: Literal["newest", "oldest"] = "newest",
    month: date | None = None,
) -> list[Transaction]:

    statement = select(Transaction).where(
        Transaction.user_id == user_id
    )

    if month is not None:
        last_day = month.replace(day=monthrange(month.year, month.month)[1])
        statement = statement.where(
            Transaction.date >= month.replace(day=1),
            Transaction.date <= last_day,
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

    if search:
        category_match = select(Category.id).where(
            Category.user_id == Transaction.user_id,
            Category.id == Transaction.category_id,
            Category.name.icontains(search, autoescape=True),
        ).exists()
        account_match = select(Account.id).where(
            Account.user_id == Transaction.user_id,
            or_(
                Account.id == Transaction.source_account_id,
                Account.id == Transaction.target_account_id,
            ),
            Account.name.icontains(search, autoescape=True),
        ).exists()
        statement = statement.where(or_(
            Transaction.description.icontains(search, autoescape=True),
            category_match,
            account_match,
        ))

    ordering = (
        (Transaction.date.asc(), Transaction.created_at.asc(), Transaction.id.asc())
        if sort == "oldest"
        else (Transaction.date.desc(), Transaction.created_at.desc(), Transaction.id.desc())
    )
    statement = (
        statement
        .order_by(*ordering)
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


def get_transaction_for_update(
    db: Session,
    user_id: UUID,
    transaction_id: UUID,
) -> Transaction | None:
    statement = (
        select(Transaction)
        .where(Transaction.id == transaction_id, Transaction.user_id == user_id)
        .with_for_update()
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
