from datetime import date
from enum import Enum

from pydantic import BaseModel

from app.core.types import MoneyDecimal


class EvolutionPeriod(str, Enum):
    ONE_MONTH = "1m"
    THREE_MONTHS = "3m"
    SIX_MONTHS = "6m"
    ONE_YEAR = "12m"
    ALL = "all"


class EvolutionPoint(BaseModel):
    day: date

    assets: MoneyDecimal
    liabilities: MoneyDecimal
    net_worth: MoneyDecimal


class MonthlyCashFlow(BaseModel):
    month: date

    income: MoneyDecimal
    expenses: MoneyDecimal
    savings: MoneyDecimal


class EvolutionResponse(BaseModel):
    currency: str
    period: EvolutionPeriod

    start_date: date
    end_date: date

    initial_net_worth: MoneyDecimal
    current_net_worth: MoneyDecimal

    variation: MoneyDecimal
    variation_percentage: MoneyDecimal | None

    assets: MoneyDecimal
    liabilities: MoneyDecimal

    income: MoneyDecimal
    expenses: MoneyDecimal
    savings: MoneyDecimal

    points: list[EvolutionPoint]
    monthly_cash_flow: list[MonthlyCashFlow]

    has_other_currencies: bool
