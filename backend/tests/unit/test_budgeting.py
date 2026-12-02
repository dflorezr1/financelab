from datetime import date
from decimal import Decimal
from uuid import uuid4

import pytest

from app.modules.personal_finance.domain.budgeting import (
    build_monthly_budget_overview,
    build_monthly_budget_summary,
    validate_budget_amount,
)
from app.modules.personal_finance.domain.exceptions import ValidationError


def test_monthly_budget_uses_decimal_amounts_for_progress_and_remaining() -> None:
    category_id = uuid4()
    item = build_monthly_budget_summary(
        category_id=category_id,
        category_name="Essentials",
        amount=Decimal("1800.00"),
        spent=Decimal("1500.00"),
    )
    overview = build_monthly_budget_overview(
        month=date(2026, 11, 1),
        items=(item,),
    )

    assert item.remaining == Decimal("300.00")
    assert item.percent == Decimal("83.3")
    assert item.progress_width == Decimal("83.3")
    assert overview.amount == Decimal("1800.00")
    assert overview.spent == Decimal("1500.00")
    assert overview.remaining == Decimal("300.00")


def test_monthly_budget_progress_is_capped_but_percent_is_not() -> None:
    item = build_monthly_budget_summary(
        category_id=uuid4(),
        category_name="Clothing",
        amount=Decimal("180.00"),
        spent=Decimal("254.44"),
    )

    assert item.percent == Decimal("141.4")
    assert item.progress_width == Decimal("100")


@pytest.mark.parametrize("amount", [Decimal("0"), Decimal("-1"), Decimal("1.001")])
def test_budget_amount_requires_positive_currency_precision(amount: Decimal) -> None:
    with pytest.raises(ValidationError):
        validate_budget_amount(amount, 2)


def test_budget_amount_keeps_valid_decimal_precision() -> None:
    assert validate_budget_amount(Decimal("19.97"), 2) == Decimal("19.97")
