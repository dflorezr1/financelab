from calendar import monthrange
from collections import defaultdict
from datetime import date
from decimal import Decimal
from uuid import UUID

from sqlalchemy.orm import Session

from app.features.accounts import repository as accounts_repository
from app.features.evolution import repository
from app.features.evolution.schemas import (
    EvolutionPeriod,
    EvolutionPoint,
    EvolutionResponse,
    MonthlyCashFlow,
)
from app.features.users.models import User


ZERO = Decimal("0")


PERIOD_MONTHS = {
    EvolutionPeriod.ONE_MONTH: 1,
    EvolutionPeriod.THREE_MONTHS: 3,
    EvolutionPeriod.SIX_MONTHS: 6,
    EvolutionPeriod.ONE_YEAR: 12,
}


def subtract_months(day: date, months: int) -> date:
    month_index = day.year * 12 + day.month - 1 - months

    year, month = divmod(month_index, 12)
    month += 1

    last_day = monthrange(year, month)[1]

    return date(
        year,
        month,
        min(day.day, last_day),
    )


def next_month(day: date) -> date:
    if day.month == 12:
        return date(day.year + 1, 1, 1)

    return date(day.year, day.month + 1, 1)


def build_point(
    day: date,
    balances: dict[UUID, Decimal],
) -> EvolutionPoint:
    assets = sum(
        (balance for balance in balances.values() if balance > ZERO),
        ZERO,
    )

    liabilities = sum(
        (abs(balance) for balance in balances.values() if balance < ZERO),
        ZERO,
    )

    return EvolutionPoint(
        day=day,
        assets=assets,
        liabilities=liabilities,
        net_worth=assets - liabilities,
    )


def build_monthly_cash_flow(
    db: Session,
    user: User,
    accounts: dict,
    start_date: date,
    end_date: date,
) -> list[MonthlyCashFlow]:

    monthly_income = defaultdict(Decimal)
    monthly_expenses = defaultdict(Decimal)

    movements = repository.get_daily_cash_flow(
        db,
        user.id,
        start_date,
        end_date,
    )

    for movement in movements:
        account = accounts.get(movement.account_id)

        if account is None:
            continue

        if movement.day < account.initial_balance_date:
            continue

        month = movement.day.replace(day=1)

        if movement.kind == "INCOME":
            monthly_income[month] += movement.amount

        elif movement.kind == "EXPENSE":
            monthly_expenses[month] += movement.amount

    result: list[MonthlyCashFlow] = []

    month = start_date.replace(day=1)
    last_month = end_date.replace(day=1)

    while month <= last_month:
        income = monthly_income[month]
        expenses = monthly_expenses[month]

        result.append(
            MonthlyCashFlow(
                month=month,
                income=income,
                expenses=expenses,
                savings=income - expenses,
            )
        )

        month = next_month(month)

    return result


def get_evolution(
    db: Session,
    user: User,
    period: EvolutionPeriod,
) -> EvolutionResponse:

    today = date.today()

    all_accounts = accounts_repository.list_accounts(
        db,
        user.id,
    )

    accounts = {
        account.id: account
        for account in all_accounts
        if account.currency == user.base_currency
        and account.initial_balance_date <= today
    }

    if period == EvolutionPeriod.ALL:
        start_date = min(
            (
                account.initial_balance_date
                for account in accounts.values()
            ),
            default=today,
        )
    else:
        start_date = subtract_months(
            today,
            PERIOD_MONTHS[period],
        )

    events = defaultdict(lambda: defaultdict(Decimal))

    for account in accounts.values():
        events[account.initial_balance_date][account.id] += (
            account.initial_balance
        )

    movements = repository.get_daily_movements(
        db,
        user.id,
        today,
    )

    for movement in movements:
        account = accounts.get(movement.account_id)

        if account is None:
            continue

        if movement.day < account.initial_balance_date:
            continue

        events[movement.day][account.id] += movement.amount

    balances: dict[UUID, Decimal] = defaultdict(Decimal)

    points: list[EvolutionPoint] = []

    for day in sorted(events):
        if day >= start_date:
            break

        for account_id, amount in events[day].items():
            balances[account_id] += amount

    days = sorted(
        {
            start_date,
            today,
            *(
                day
                for day in events
                if start_date <= day <= today
            ),
        }
    )

    for day in days:
        for account_id, amount in events.get(day, {}).items():
            balances[account_id] += amount

        points.append(
            build_point(day, balances)
        )

    initial_net_worth = points[0].net_worth
    current_net_worth = points[-1].net_worth

    variation = current_net_worth - initial_net_worth

    variation_percentage = None

    if initial_net_worth > ZERO:
        variation_percentage = (
            variation
            / initial_net_worth
            * Decimal("100")
        ).quantize(Decimal("0.01"))

    monthly_cash_flow = build_monthly_cash_flow(
        db,
        user,
        accounts,
        start_date,
        today,
    )

    income = sum(
        (item.income for item in monthly_cash_flow),
        ZERO,
    )

    expenses = sum(
        (item.expenses for item in monthly_cash_flow),
        ZERO,
    )

    return EvolutionResponse(
        currency=user.base_currency,
        period=period,
        start_date=start_date,
        end_date=today,
        initial_net_worth=initial_net_worth,
        current_net_worth=current_net_worth,
        variation=variation,
        variation_percentage=variation_percentage,
        assets=points[-1].assets,
        liabilities=points[-1].liabilities,
        income=income,
        expenses=expenses,
        savings=income - expenses,
        points=points,
        monthly_cash_flow=monthly_cash_flow,
        has_other_currencies=any(
            account.currency != user.base_currency
            for account in all_accounts
        ),
    )
