from datetime import date
from uuid import UUID

from sqlalchemy import func, literal, select, union_all
from sqlalchemy.orm import Session

from app.features.transactions.models import Transaction


def get_daily_movements(
    db: Session,
    user_id: UUID,
    end_date: date,
):
    incoming = (
        select(
            Transaction.target_account_id.label("account_id"),
            Transaction.date.label("day"),
            Transaction.amount.label("amount"),
        )
        .where(
            Transaction.user_id == user_id,
            Transaction.target_account_id.is_not(None),
            Transaction.date <= end_date,
        )
    )

    outgoing = (
        select(
            Transaction.source_account_id.label("account_id"),
            Transaction.date.label("day"),
            (-Transaction.amount).label("amount"),
        )
        .where(
            Transaction.user_id == user_id,
            Transaction.source_account_id.is_not(None),
            Transaction.date <= end_date,
        )
    )

    movements = union_all(
        incoming,
        outgoing,
    ).subquery()

    statement = (
        select(
            movements.c.account_id,
            movements.c.day,
            func.sum(movements.c.amount).label("amount"),
        )
        .group_by(
            movements.c.account_id,
            movements.c.day,
        )
        .order_by(movements.c.day)
    )

    return db.execute(statement).all()


def get_daily_cash_flow(
    db: Session,
    user_id: UUID,
    start_date: date,
    end_date: date,
):
    income = (
        select(
            Transaction.target_account_id.label("account_id"),
            Transaction.date.label("day"),
            Transaction.amount.label("amount"),
            literal("INCOME").label("kind"),
        )
        .where(
            Transaction.user_id == user_id,
            Transaction.type == "INCOME",
            Transaction.date >= start_date,
            Transaction.date <= end_date,
        )
    )

    expenses = (
        select(
            Transaction.source_account_id.label("account_id"),
            Transaction.date.label("day"),
            Transaction.amount.label("amount"),
            literal("EXPENSE").label("kind"),
        )
        .where(
            Transaction.user_id == user_id,
            Transaction.type == "EXPENSE",
            Transaction.date >= start_date,
            Transaction.date <= end_date,
        )
    )

    cash_flow = union_all(
        income,
        expenses,
    ).subquery()

    statement = (
        select(
            cash_flow.c.account_id,
            cash_flow.c.day,
            cash_flow.c.kind,
            func.sum(cash_flow.c.amount).label("amount"),
        )
        .group_by(
            cash_flow.c.account_id,
            cash_flow.c.day,
            cash_flow.c.kind,
        )
        .order_by(cash_flow.c.day)
    )

    return db.execute(statement).all()
