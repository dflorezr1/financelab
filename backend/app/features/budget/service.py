from datetime import date
from decimal import Decimal
from uuid import UUID

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.features.budget import repository
from app.features.budget.models import Budget
from app.features.budget.schemas import (
    BudgetCreate,
    BudgetResponse,
    BudgetUpdate,
    BudgetOverviewResponse,
    MonthlyCashFlow,
)
from app.features.categories import repository as categories_repository
from app.features.categories.models import CategoryType
from app.features.users.models import User


def next_month(month: date) -> date:
    if month.month == 12:
        return date(month.year + 1, 1, 1)

    return date(month.year, month.month + 1, 1)


class BudgetCopyConflict(ValueError):
    pass


def build_response(
    db: Session,
    user: User,
    budget: Budget,
) -> BudgetResponse:
    category = categories_repository.get_category(
        db,
        user.id,
        budget.category_id,
    )

    spent = repository.get_category_spending(
        db=db,
        user_id=user.id,
        category_id=budget.category_id,
        start_date=budget.month,
        end_date=next_month(budget.month),
        currency=user.base_currency,
    )

    remaining = budget.limit_amount - spent

    progress = (
    (spent / budget.limit_amount * Decimal("100"))
    .quantize(Decimal("0.01"))
    if budget.limit_amount > 0
    else None
)

    return BudgetResponse(
        id=budget.id,
        category_id=budget.category_id,
        category_name=category.name,
        month=budget.month,
        currency=user.base_currency,
        limit_amount=budget.limit_amount,
        spent_amount=spent,
        remaining_amount=remaining,
        progress=progress,
    )


def list_budgets(
    db: Session,
    user: User,
    month: date,
) -> list[BudgetResponse]:
    budgets = repository.list_budgets(db, user.id, month)

    return [
        build_response(db, user, budget)
        for budget in budgets
    ]


def create_budget(
    db: Session,
    user: User,
    data: BudgetCreate,
) -> BudgetResponse:
    category = categories_repository.get_category(
        db,
        user.id,
        data.category_id,
    )

    if category is None:
        raise ValueError("Invalid category.")

    if category.type != CategoryType.EXPENSE:
        raise ValueError("Budgets require an expense category.")

    try:
        repository.lock_user_budgets(db, user.id)
        budget = repository.create_budget(db, user.id, data)
        db.commit()

    except IntegrityError:
        db.rollback()
        raise ValueError("Budget already exists or is invalid.") from None

    return build_response(db, user, budget)


def copy_previous_month(db: Session, user: User, month: date) -> None:
    if month.day != 1 or month == date.min:
        raise ValueError("Invalid budget month.")

    previous_month = date(
        month.year - 1 if month.month == 1 else month.year,
        12 if month.month == 1 else month.month - 1,
        1,
    )
    repository.lock_user_budgets(db, user.id)

    if repository.list_budgets(db, user.id, month):
        db.rollback()
        raise BudgetCopyConflict("The selected month already has budget limits.")

    previous = repository.list_budgets(db, user.id, previous_month)
    if not previous:
        db.rollback()
        raise BudgetCopyConflict("The previous month has no budget limits.")

    try:
        db.add_all(
            Budget(
                user_id=user.id,
                category_id=budget.category_id,
                month=month,
                limit_amount=budget.limit_amount,
            )
            for budget in previous
        )
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise BudgetCopyConflict("The budget limits could not be copied.") from exc


def update_budget(
    db: Session,
    user: User,
    budget_id: UUID,
    data: BudgetUpdate,
) -> BudgetResponse | None:
    budget = repository.get_budget(db, user.id, budget_id)

    if budget is None:
        return None

    budget.limit_amount = data.limit_amount

    db.commit()

    return build_response(db, user, budget)


def delete_budget(
    db: Session,
    user: User,
    budget_id: UUID,
) -> bool:
    budget = repository.get_budget(db, user.id, budget_id)

    if budget is None:
        return False

    db.delete(budget)
    db.commit()

    return True

def get_overview(
    db: Session,
    user: User,
    month: date,
) -> BudgetOverviewResponse:

    zero = Decimal("0")

    budgets = list_budgets(db, user, month)

    limit_amount = sum(
        (budget.limit_amount for budget in budgets),
        zero,
    )

    spent_amount = sum(
        (budget.spent_amount for budget in budgets),
        zero,
    )

    progress = (
        (spent_amount / limit_amount * 100).quantize(
            Decimal("0.01")
        )
        if limit_amount > zero
        else None
    )

    income, expenses = repository.get_monthly_cash_flow(
        db=db,
        user_id=user.id,
        start_date=month,
        end_date=next_month(month),
        currency=user.base_currency,
    )

    savings = income - expenses

    savings_rate = (
        (savings / income * 100).quantize(
            Decimal("0.01")
        )
        if income > zero
        else None
    )

    return BudgetOverviewResponse(
        month=month,
        currency=user.base_currency,
        limit_amount=limit_amount,
        spent_amount=spent_amount,
        remaining_amount=limit_amount - spent_amount,
        progress=progress,
        cash_flow=MonthlyCashFlow(
            month=month,
            income=income,
            expenses=expenses,
            savings=savings,
            savings_rate=savings_rate,
        ),
        items=budgets,
    )
