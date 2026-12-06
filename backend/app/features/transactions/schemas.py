from datetime import date as Date
from datetime import datetime
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.core.types import MoneyDecimal
from app.features.transactions.models import TransactionType


class TransactionCreate(BaseModel):
    type: TransactionType

    amount: Decimal = Field(
        gt=0,
        max_digits=24,
        decimal_places=8,
        allow_inf_nan=False,
    )

    source_account_id: UUID | None = None
    target_account_id: UUID | None = None
    category_id: UUID | None = None

    description: str | None = Field(
        default=None,
        max_length=1000,
    )

    date: Date = Field(default_factory=Date.today)


class TransactionUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    amount: Decimal = Field(
        gt=0,
        max_digits=24,
        decimal_places=8,
        allow_inf_nan=False,
    )
    category_id: UUID | None
    description: str | None = Field(max_length=1000)
    date: Date


class TransactionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    type: TransactionType
    amount: MoneyDecimal
    source_account_id: UUID | None
    target_account_id: UUID | None
    category_id: UUID | None
    description: str | None
    date: Date
    created_at: datetime
    updated_at: datetime
