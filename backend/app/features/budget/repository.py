from datetime import date
from decimal import Decimal
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.features.accounts.models import Account
from app.features.budget.models import Budget
from app.features.budget.schemas import BudgetCreate
from app.features.transactions.models import (
    Transaction,
    TransactionType,
)
from app.features.users.models import User


def lock_user_budgets(db: Session, user_id: UUID) -> None:
    db.execute(
        select(User.id).where(User.id == user_id).with_for_update()
    ).scalar_one()


def list_budgets(
    db: Session,
    user_id: UUID,
    month: date,
) -> list[Budget]:
    statement = select(Budget).where(
        Budget.user_id == user_id,
        Budget.month == month,
    )

    return list(db.scalars(statement).all())


def get_budget(
    db: Session,
    user_id: UUID,
    budget_id: UUID,
) -> Budget | None:
    statement = select(Budget).where(
        Budget.user_id == user_id,
        Budget.id == budget_id,
    )

    return db.scalar(statement)


def create_budget(
    db: Session,
    user_id: UUID,
    data: BudgetCreate,
) -> Budget:
    budget = Budget(
        user_id=user_id,
        **data.model_dump(),
    )

    db.add(budget)
    db.flush()

    return budget


def get_category_spending(
    db: Session,
    user_id: UUID,
    category_id: UUID,
    start_date: date,
    end_date: date,
    currency: str,
) -> Decimal:
    statement = (
        select(
            func.coalesce(
                func.sum(Transaction.amount),
                0,
            )
        )
        .join(
            Account,
            (Account.id == Transaction.source_account_id)
            & (Account.user_id == Transaction.user_id),
        )
        .where(
            Transaction.user_id == user_id,
            Transaction.category_id == category_id,
            Transaction.type == TransactionType.EXPENSE,
            Transaction.date >= start_date,
            Transaction.date < end_date,
            Transaction.date <= func.current_date(),
            Account.currency == currency,
        )
    )

    return db.scalar(statement) or Decimal("0")


def get_monthly_cash_flow(
    db: Session,
    user_id: UUID,
    start_date: date,
    end_date: date,
    currency: str,
) -> tuple[Decimal, Decimal]:

    statement = (
        select(
            Transaction.type,
            func.sum(Transaction.amount),
        )
        .join(
            Account,
            (Account.user_id == Transaction.user_id)
            & (
                (Account.id == Transaction.source_account_id)
                | (Account.id == Transaction.target_account_id)
            ),
        )
        .where(
            Transaction.user_id == user_id,
            Transaction.type.in_([
                TransactionType.INCOME,
                TransactionType.EXPENSE,
            ]),
            Transaction.date >= start_date,
            Transaction.date < end_date,
            Transaction.date <= func.current_date(),
            Account.currency == currency,
        )
        .group_by(Transaction.type)
    )

    totals = dict(db.execute(statement).all())

    return (
        totals.get(TransactionType.INCOME, Decimal("0")),
        totals.get(TransactionType.EXPENSE, Decimal("0")),
    )
