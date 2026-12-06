from uuid import UUID

from pydantic import BaseModel

from app.core.types import MoneyDecimal
from app.features.accounts.schemas import AccountResponse


class BudgetSummary(BaseModel):
    limit_amount: MoneyDecimal
    spent_amount: MoneyDecimal
    remaining_amount: MoneyDecimal
    progress: MoneyDecimal | None


class GoalSummary(BaseModel):
    id: UUID
    name: str

    target_amount: MoneyDecimal
    current_amount: MoneyDecimal
    remaining_amount: MoneyDecimal
    progress: MoneyDecimal


class HomeResponse(BaseModel):
    currency: str

    net_worth: MoneyDecimal
    assets: MoneyDecimal
    liabilities: MoneyDecimal

    budget: BudgetSummary
    goals: list[GoalSummary]
    accounts: list[AccountResponse]

    has_other_currencies: bool
