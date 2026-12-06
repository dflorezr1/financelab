from datetime import date
from decimal import Decimal

from sqlalchemy.orm import Session

from app.features.accounts import repository as accounts_repository
from app.features.accounts.schemas import AccountResponse
from app.features.budget import service as budget_service
from app.features.goals import repository as goals_repository
from app.features.home.schemas import (
    BudgetSummary,
    GoalSummary,
    HomeResponse,
)
from app.features.users.models import User


ZERO = Decimal("0")
HUNDRED = Decimal("100")


def calculate_percentage(
    current: Decimal,
    target: Decimal,
) -> Decimal | None:
    if target <= ZERO:
        return None

    return (
        current / target * HUNDRED
    ).quantize(Decimal("0.01"))


def get_home(db: Session, user: User) -> HomeResponse:

    # Accounts
    accounts = accounts_repository.list_accounts(
        db, user.id
    )

    base_accounts = [
        account
        for account in accounts
        if account.currency == user.base_currency
        and account.initial_balance_date <= date.today()
    ]

    # Net worth
    assets = sum(
        (
            account.balance
            for account in base_accounts
            if account.balance > ZERO
        ),
        ZERO,
    )

    liabilities = sum(
        (
            abs(account.balance)
            for account in base_accounts
            if account.balance < ZERO
        ),
        ZERO,
    )

    net_worth = assets - liabilities

    # Monthly budget
    month = date.today().replace(day=1)

    budgets = budget_service.list_budgets(
        db, user, month
    )

    budget_limit = sum(
        (budget.limit_amount for budget in budgets),
        ZERO,
    )

    budget_spent = sum(
        (budget.spent_amount for budget in budgets),
        ZERO,
    )

    budget_summary = BudgetSummary(
        limit_amount=budget_limit,
        spent_amount=budget_spent,
        remaining_amount=budget_limit - budget_spent,
        progress=calculate_percentage(
            budget_spent,
            budget_limit,
        ),
    )

    # Savings goals
    goals = goals_repository.list_goals(db, user.id)

    goal_summaries = [
        GoalSummary(
            id=goal.id,
            name=goal.name,
            target_amount=goal.target_amount,
            current_amount=net_worth,
            remaining_amount=max(
                goal.target_amount - net_worth,
                ZERO,
            ),
            progress=calculate_percentage(
                net_worth,
                goal.target_amount,
            ) or ZERO,
        )
        for goal in goals
    ]

    return HomeResponse(
        currency=user.base_currency,
        net_worth=net_worth,
        assets=assets,
        liabilities=liabilities,
        budget=budget_summary,
        goals=goal_summaries,
        accounts=[
            AccountResponse.model_validate(account)
            for account in accounts
        ],
        has_other_currencies=any(
            account.currency != user.base_currency
            for account in accounts
        ),
    )
