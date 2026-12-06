from datetime import date, datetime
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.core.types import MoneyDecimal


class GoalCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: str = Field(min_length=1, max_length=100)

    target_amount: Decimal = Field(
        gt=0,
        max_digits=24,
        decimal_places=8,
        allow_inf_nan=False,
    )

    target_date: date | None = None


class GoalUpdate(GoalCreate):
    pass


class GoalResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    target_amount: MoneyDecimal
    target_date: date | None
    created_at: datetime
