from collections import defaultdict
from dataclasses import dataclass
from datetime import date
from decimal import ROUND_HALF_UP, Decimal
from uuid import UUID

from app.modules.personal_finance.domain.enums import AccountType

ZERO = Decimal("0")
SAVINGS_RATE_QUANTUM = Decimal("0.01")


@dataclass(frozen=True, slots=True)
class ActivityAggregate:
    month: date
    account_type: AccountType
    amount: Decimal
    category_id: UUID | None
    category_name: str | None


@dataclass(frozen=True, slots=True)
class BalanceHistoryAggregate:
    month: date | None
    account_type: AccountType
    amount: Decimal


@dataclass(frozen=True, slots=True)
class AccountBalanceAggregate:
    account_id: UUID
    name: str
    account_type: AccountType
    amount: Decimal


@dataclass(frozen=True, slots=True)
class MonthlyCashFlow:
    month: date
    income: Decimal
    expenses: Decimal
    savings: Decimal
    savings_rate: Decimal | None


@dataclass(frozen=True, slots=True)
class NetWorthPoint:
    month: date
    assets: Decimal
    liabilities: Decimal
    net_worth: Decimal


@dataclass(frozen=True, slots=True)
class ExpenseCategoryTotal:
    category_id: UUID | None
    category_name: str | None
    amount: Decimal


@dataclass(frozen=True, slots=True)
class AccountComposition:
    account_id: UUID
    name: str
    account_type: AccountType
    amount: Decimal


@dataclass(frozen=True, slots=True)
class DashboardMetrics:
    income: Decimal
    expenses: Decimal
    savings: Decimal
    savings_rate: Decimal | None
    assets: Decimal
    liabilities: Decimal
    net_worth: Decimal
    net_worth_at_period_start: Decimal
    net_worth_change: Decimal
    net_worth_change_rate: Decimal | None
    monthly_cash_flow: tuple[MonthlyCashFlow, ...]
    net_worth_history: tuple[NetWorthPoint, ...]
    expenses_by_category: tuple[ExpenseCategoryTotal, ...]
    composition: tuple[AccountComposition, ...]


def build_dashboard_metrics(
    *,
    period_start: date,
    period_end: date,
    activity: tuple[ActivityAggregate, ...],
    balance_history: tuple[BalanceHistoryAggregate, ...],
    account_balances: tuple[AccountBalanceAggregate, ...],
) -> DashboardMetrics:
    months = _months_between(period_start, period_end)
    monthly_income = dict.fromkeys(months, ZERO)
    monthly_expenses = dict.fromkeys(months, ZERO)
    expenses_by_category: dict[
        tuple[UUID | None, str | None], Decimal
    ] = defaultdict(lambda: ZERO)

    for aggregate in activity:
        if aggregate.account_type == AccountType.INCOME:
            monthly_income[aggregate.month] -= aggregate.amount
        elif aggregate.account_type == AccountType.EXPENSE:
            monthly_expenses[aggregate.month] += aggregate.amount
            expenses_by_category[
                (aggregate.category_id, aggregate.category_name)
            ] += aggregate.amount

    monthly_cash_flow = tuple(
        _monthly_cash_flow(month, monthly_income[month], monthly_expenses[month])
        for month in months
    )
    total_income = sum((month.income for month in monthly_cash_flow), ZERO)
    total_expenses = sum((month.expenses for month in monthly_cash_flow), ZERO)
    savings = total_income - total_expenses
    savings_rate = _savings_rate(total_income, savings)

    opening_assets = ZERO
    opening_liabilities = ZERO
    monthly_net_changes: dict[date, tuple[Decimal, Decimal]] = {
        month: (ZERO, ZERO) for month in months
    }
    for aggregate in balance_history:
        if aggregate.account_type == AccountType.ASSET:
            if aggregate.month is None:
                opening_assets += aggregate.amount
            else:
                assets, liabilities = monthly_net_changes[aggregate.month]
                monthly_net_changes[aggregate.month] = (
                    assets + aggregate.amount,
                    liabilities,
                )
        elif aggregate.account_type == AccountType.LIABILITY:
            if aggregate.month is None:
                opening_liabilities -= aggregate.amount
            else:
                assets, liabilities = monthly_net_changes[aggregate.month]
                monthly_net_changes[aggregate.month] = (
                    assets,
                    liabilities - aggregate.amount,
                )

    net_worth_at_period_start = opening_assets - opening_liabilities
    history: list[NetWorthPoint] = []
    assets = opening_assets
    liabilities = opening_liabilities
    for month in months:
        asset_change, liability_change = monthly_net_changes[month]
        assets += asset_change
        liabilities += liability_change
        history.append(
            NetWorthPoint(
                month=month,
                assets=assets,
                liabilities=liabilities,
                net_worth=assets - liabilities,
            )
        )

    composition = tuple(
        AccountComposition(
            account_id=account.account_id,
            name=account.name,
            account_type=account.account_type,
            amount=(
                account.amount
                if account.account_type == AccountType.ASSET
                else -account.amount
            ),
        )
        for account in account_balances
        if account.account_type in {AccountType.ASSET, AccountType.LIABILITY}
    )
    total_assets = sum(
        (item.amount for item in composition if item.account_type == AccountType.ASSET),
        ZERO,
    )
    total_liabilities = sum(
        (
            item.amount
            for item in composition
            if item.account_type == AccountType.LIABILITY
        ),
        ZERO,
    )
    net_worth = total_assets - total_liabilities
    net_worth_change = net_worth - net_worth_at_period_start
    categories = tuple(
        ExpenseCategoryTotal(category_id, category_name, amount)
        for (category_id, category_name), amount in sorted(
            expenses_by_category.items(),
            key=lambda item: (
                item[0][1] is None,
                (item[0][1] or "").casefold(),
                str(item[0][0] or ""),
            ),
        )
    )
    return DashboardMetrics(
        income=total_income,
        expenses=total_expenses,
        savings=savings,
        savings_rate=savings_rate,
        assets=total_assets,
        liabilities=total_liabilities,
        net_worth=net_worth,
        net_worth_at_period_start=net_worth_at_period_start,
        net_worth_change=net_worth_change,
        net_worth_change_rate=_percent_change(
            net_worth_at_period_start, net_worth_change
        ),
        monthly_cash_flow=monthly_cash_flow,
        net_worth_history=tuple(history),
        expenses_by_category=categories,
        composition=composition,
    )


def period_start_for_months(period_end: date, months: int) -> date:
    total_month = period_end.year * 12 + period_end.month - 1 - (months - 1)
    year, month = divmod(total_month, 12)
    return date(year, month + 1, 1)


def _months_between(period_start: date, period_end: date) -> tuple[date, ...]:
    result: list[date] = []
    year, month = period_start.year, period_start.month
    while (year, month) <= (period_end.year, period_end.month):
        result.append(date(year, month, 1))
        if month == 12:
            year, month = year + 1, 1
        else:
            month += 1
    return tuple(result)


def _monthly_cash_flow(
    month: date, income: Decimal, expenses: Decimal
) -> MonthlyCashFlow:
    savings = income - expenses
    return MonthlyCashFlow(
        month=month,
        income=income,
        expenses=expenses,
        savings=savings,
        savings_rate=_savings_rate(income, savings),
    )


def _savings_rate(income: Decimal, savings: Decimal) -> Decimal | None:
    if income <= ZERO:
        return None
    return (savings * Decimal("100") / income).quantize(
        SAVINGS_RATE_QUANTUM, rounding=ROUND_HALF_UP
    )


def _percent_change(previous: Decimal, change: Decimal) -> Decimal | None:
    if previous <= ZERO:
        return None
    return (change * Decimal("100") / previous).quantize(
        SAVINGS_RATE_QUANTUM, rounding=ROUND_HALF_UP
    )
