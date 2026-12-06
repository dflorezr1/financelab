from datetime import date
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator


class BudgetCreate(BaseModel):
    category_id: UUID
    month: date

    limit_amount: Decimal = Field(
        ge=0,
        max_digits=24,
        decimal_places=8,
        allow_inf_nan=False,
    )

    @field_validator("month")
    @classmethod
    def validate_month(cls, value: date) -> date:
        if value.day != 1:
            raise ValueError("Month must start on the first day.")

        return value


class BudgetUpdate(BaseModel):
    limit_amount: Decimal = Field(
        ge=0,
        max_digits=24,
        decimal_places=8,
        allow_inf_nan=False,
    )


class BudgetResponse(BaseModel):
    id: UUID
    category_id: UUID
    category_name: str
    month: date
    currency: str
    limit_amount: Decimal
    spent_amount: Decimal
    remaining_amount: Decimal
    progress: Decimal | None

class MonthlyCashFlow(BaseModel):
    month: date
    income: Decimal
    expenses: Decimal
    savings: Decimal
    savings_rate: Decimal | None


class BudgetOverviewResponse(BaseModel):
    month: date
    currency: str
    limit_amount: Decimal
    spent_amount: Decimal
    remaining_amount: Decimal
    progress: Decimal | None

    cash_flow: MonthlyCashFlow
    items: list[BudgetResponse]
