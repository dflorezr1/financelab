from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel

from app.features.accounts.schemas import AccountResponse


class BudgetSummary(BaseModel):
    limit_amount: Decimal
    spent_amount: Decimal
    remaining_amount: Decimal
    progress: Decimal | None


class GoalSummary(BaseModel):
    id: UUID
    name: str
    target_amount: Decimal
    current_amount: Decimal
    remaining_amount: Decimal
    progress: Decimal


class HomeResponse(BaseModel):
    currency: str
    net_worth: Decimal
    assets: Decimal
    liabilities: Decimal
    budget: BudgetSummary
    goals: list[GoalSummary]
    accounts: list[AccountResponse]
    has_other_currencies: bool
