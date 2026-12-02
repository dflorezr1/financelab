from dataclasses import dataclass
from datetime import date
from decimal import ROUND_HALF_UP, Decimal
from uuid import UUID

from app.modules.personal_finance.domain.exceptions import ValidationError


@dataclass(frozen=True, slots=True)
class MonthlyBudget:
    id: UUID
    workspace_id: UUID
    category_id: UUID
    month: date
    amount: Decimal


@dataclass(frozen=True, slots=True)
class MonthlyBudgetSummary:
    category_id: UUID
    category_name: str
    amount: Decimal
    spent: Decimal
    remaining: Decimal
    percent: Decimal
    progress_width: Decimal
    over_budget: bool


@dataclass(frozen=True, slots=True)
class MonthlyBudgetOverview:
    month: date
    amount: Decimal
    spent: Decimal
    remaining: Decimal
    percent: Decimal
    progress_width: Decimal
    over_budget: bool
    items: tuple[MonthlyBudgetSummary, ...]


def validate_budget_amount(amount: Decimal, minor_unit: int) -> Decimal:
    if not amount.is_finite() or amount <= 0:
        raise ValidationError("Budget amounts must be positive and finite.")
    if amount.adjusted() > 11:
        raise ValidationError("Budget amounts exceed the supported precision.")
    quantum = Decimal(1).scaleb(-minor_unit)
    if amount != amount.quantize(quantum):
        raise ValidationError("Budget amounts exceed the currency precision.")
    return amount


def build_monthly_budget_summary(
    *,
    category_id: UUID,
    category_name: str,
    amount: Decimal,
    spent: Decimal,
) -> MonthlyBudgetSummary:
    percent = (spent * Decimal("100") / amount).quantize(
        Decimal("0.1"), rounding=ROUND_HALF_UP
    )
    progress_width = min(max(percent, Decimal("0")), Decimal("100"))
    return MonthlyBudgetSummary(
        category_id=category_id,
        category_name=category_name,
        amount=amount,
        spent=spent,
        remaining=amount - spent,
        percent=percent,
        progress_width=progress_width,
        over_budget=spent > amount,
    )


def build_monthly_budget_overview(
    *, month: date, items: tuple[MonthlyBudgetSummary, ...]
) -> MonthlyBudgetOverview:
    amount = sum((item.amount for item in items), Decimal("0"))
    spent = sum((item.spent for item in items), Decimal("0"))
    percent = (
        (spent * Decimal("100") / amount).quantize(
            Decimal("0.1"), rounding=ROUND_HALF_UP
        )
        if amount > 0
        else Decimal("0")
    )
    return MonthlyBudgetOverview(
        month=month,
        amount=amount,
        spent=spent,
        remaining=amount - spent,
        percent=percent,
        progress_width=min(max(percent, Decimal("0")), Decimal("100")),
        over_budget=amount > 0 and spent > amount,
        items=items,
    )
