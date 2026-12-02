from datetime import date
from decimal import Decimal
from uuid import uuid4

from app.modules.personal_finance.domain.enums import AccountType
from app.modules.personal_finance.domain.reporting import (
    AccountBalanceAggregate,
    ActivityAggregate,
    BalanceHistoryAggregate,
    build_dashboard_metrics,
    period_start_for_months,
)


def test_dashboard_nets_reversals_and_includes_opening_balances_only_in_net_worth() -> (
    None
):
    category_id = uuid4()
    metrics = build_dashboard_metrics(
        period_start=date(2026, 1, 1),
        period_end=date(2026, 2, 28),
        activity=(
            ActivityAggregate(
                date(2026, 1, 1),
                AccountType.INCOME,
                Decimal("-1000"),
                None,
                None,
            ),
            ActivityAggregate(
                date(2026, 1, 1),
                AccountType.INCOME,
                Decimal("100"),
                None,
                None,
            ),
            ActivityAggregate(
                date(2026, 1, 1),
                AccountType.EXPENSE,
                Decimal("200"),
                category_id,
                "Housing",
            ),
            ActivityAggregate(
                date(2026, 2, 1),
                AccountType.EXPENSE,
                Decimal("-50"),
                category_id,
                "Housing",
            ),
        ),
        balance_history=(
            BalanceHistoryAggregate(None, AccountType.ASSET, Decimal("1000")),
            BalanceHistoryAggregate(None, AccountType.LIABILITY, Decimal("-300")),
            BalanceHistoryAggregate(
                date(2026, 1, 1), AccountType.ASSET, Decimal("800")
            ),
            BalanceHistoryAggregate(
                date(2026, 1, 1), AccountType.LIABILITY, Decimal("-10")
            ),
        ),
        account_balances=(
            AccountBalanceAggregate(
                uuid4(), "Bank", AccountType.ASSET, Decimal("1800")
            ),
            AccountBalanceAggregate(
                uuid4(), "Card", AccountType.LIABILITY, Decimal("-310")
            ),
        ),
    )

    assert metrics.income == Decimal("900")
    assert metrics.expenses == Decimal("150")
    assert metrics.savings == Decimal("750")
    assert metrics.savings_rate == Decimal("83.33")
    assert metrics.expenses_by_category[0].amount == Decimal("150")
    assert metrics.net_worth_history[0].net_worth == Decimal("1490")
    assert metrics.assets == Decimal("1800")
    assert metrics.liabilities == Decimal("310")
    assert metrics.net_worth == Decimal("1490")
    assert metrics.net_worth_at_period_start == Decimal("700")
    assert metrics.net_worth_change == Decimal("790")
    assert metrics.net_worth_change_rate == Decimal("112.86")
    assert metrics.monthly_cash_flow[1].income == Decimal("0")
    assert metrics.monthly_cash_flow[1].expenses == Decimal("-50")


def test_dashboard_period_starts_on_first_day_of_selected_month() -> None:
    assert period_start_for_months(date(2026, 1, 15), 3) == date(2025, 11, 1)
