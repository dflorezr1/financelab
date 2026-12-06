from datetime import date
from decimal import Decimal
from enum import Enum

from pydantic import BaseModel


class EvolutionPeriod(str, Enum):
    ONE_MONTH = "1m"
    THREE_MONTHS = "3m"
    SIX_MONTHS = "6m"
    ONE_YEAR = "12m"
    ALL = "all"


class EvolutionPoint(BaseModel):
    day: date
    assets: Decimal
    liabilities: Decimal
    net_worth: Decimal


class MonthlyCashFlow(BaseModel):
    month: date
    income: Decimal
    expenses: Decimal
    savings: Decimal


class EvolutionResponse(BaseModel):
    currency: str
    period: EvolutionPeriod

    start_date: date
    end_date: date

    initial_net_worth: Decimal
    current_net_worth: Decimal

    variation: Decimal
    variation_percentage: Decimal | None

    assets: Decimal
    liabilities: Decimal

    income: Decimal
    expenses: Decimal
    savings: Decimal

    points: list[EvolutionPoint]
    monthly_cash_flow: list[MonthlyCashFlow]

    has_other_currencies: bool
