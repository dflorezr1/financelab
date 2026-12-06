from datetime import date, datetime
from decimal import Decimal
from uuid import UUID
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.core.types import MoneyDecimal


class AccountCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    type: Literal["asset"]
    currency: str = Field(default="EUR", pattern=r"^[A-Z]{3}$")
    icon: str | None = Field(default=None, max_length=100)

    initial_balance: Decimal = Field(
        default=Decimal("0"),
        max_digits=24,
        decimal_places=8,
        allow_inf_nan=False,
    )

    initial_balance_date: date = Field(default_factory=date.today)


class AccountUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    icon: str | None = Field(default=None, max_length=100)


class AccountResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    type: str
    currency: str
    icon: str | None
    initial_balance: MoneyDecimal
    initial_balance_date: date
    balance: MoneyDecimal
    is_archived: bool
    created_at: datetime
    updated_at: datetime
