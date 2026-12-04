import json
from calendar import monthrange
from dataclasses import dataclass, replace
from datetime import UTC, date, datetime
from decimal import Decimal
from hashlib import sha256
from uuid import UUID, uuid4
from zoneinfo import ZoneInfo

from app.modules.personal_finance.application.ports import UnitOfWork, UnitOfWorkFactory
from app.modules.personal_finance.domain.budgeting import (
    MonthlyBudget,
    MonthlyBudgetOverview,
    build_monthly_budget_overview,
    build_monthly_budget_summary,
    validate_budget_amount,
)
from app.modules.personal_finance.domain.entities import (
    Account,
    Category,
    JournalEntry,
    Workspace,
)
from app.modules.personal_finance.domain.enums import (
    AccountSubtype,
    AccountType,
    CategoryKind,
)
from app.modules.personal_finance.domain.exceptions import (
    ConflictError,
    InvalidAccountError,
    InvalidCategoryError,
    ValidationError,
)
from app.modules.personal_finance.domain.reporting import (
    DashboardMetrics,
    build_dashboard_metrics,
    period_start_for_months,
)
from app.modules.personal_finance.domain.services import (
    create_entry,
    summarize_balance_sheet,
)
from app.modules.personal_finance.domain.services import (
    record_expense as build_expense,
)
from app.modules.personal_finance.domain.services import (
    record_income as build_income,
)
from app.modules.personal_finance.domain.services import (
    record_opening_balance as build_opening_balance,
)
from app.modules.personal_finance.domain.services import (
    reverse_entry as build_reversal,
)
from app.modules.personal_finance.domain.services import (
    transfer as build_transfer,
)


@dataclass(frozen=True, slots=True)
class PostingCommand:
    account_id: UUID
    amount: Decimal
    category_id: UUID | None = None


@dataclass(frozen=True, slots=True)
class FinancialDashboard:
    workspace_id: UUID
    currency_code: str
    currency_minor_unit: int
    period_months: int
    date_from: date
    date_to: date
    metrics: DashboardMetrics
    recent_entries: tuple[JournalEntry, ...]


class PersonalFinanceService:
    def __init__(self, unit_of_work_factory: UnitOfWorkFactory) -> None:
        self._unit_of_work_factory = unit_of_work_factory

    def create_workspace(
        self,
        name: str,
        timezone_name: str = "UTC",
        workspace_id: UUID | None = None,
    ) -> Workspace:
        with self._unit_of_work_factory() as uow:
            currency = uow.currencies.get_enabled_by_code("EUR")
            if currency is None:
                raise ConflictError("The EUR currency seed is missing or disabled.")
            workspace = Workspace(
                id=workspace_id or uuid4(),
                name=name,
                functional_currency_id=currency.id,
                timezone=timezone_name,
            )
            uow.workspaces.add(workspace)
            _ensure_internal_accounts(uow, workspace)
            return workspace

    def create_account(
        self,
        *,
        workspace_id: UUID,
        name: str,
        account_type: AccountType,
        account_subtype: AccountSubtype | None = None,
        institution: str | None = None,
        currency_id: UUID | None = None,
    ) -> Account:
        with self._unit_of_work_factory() as uow:
            workspace = uow.workspaces.get(workspace_id)
            selected_currency_id = (
                currency_id
                if currency_id is not None
                else workspace.functional_currency_id
            )
            currency = uow.currencies.get(selected_currency_id)
            if currency is None or not currency.enabled:
                raise InvalidAccountError("Account currency is not enabled.")
            if selected_currency_id != workspace.functional_currency_id:
                raise InvalidAccountError(
                    "Accounts must use the workspace functional currency in phase one."
                )
            if account_subtype == AccountSubtype.OPENING_BALANCE:
                raise InvalidAccountError(
                    "The opening-balance equity account is managed by the module."
                )
            account = Account(
                id=uuid4(),
                workspace_id=workspace_id,
                name=name,
                account_type=account_type,
                account_subtype=account_subtype,
                institution=institution,
                currency_id=selected_currency_id,
            )
            uow.accounts.add(account)
            return account

    def list_accounts(
        self, *, workspace_id: UUID, limit: int = 100, offset: int = 0
    ) -> tuple[Account, ...]:
        with self._unit_of_work_factory() as uow:
            uow.workspaces.get(workspace_id)
            return uow.accounts.list(workspace_id, limit=limit, offset=offset)

    def update_account(
        self,
        *,
        workspace_id: UUID,
        account_id: UUID,
        name: str,
        institution: str | None,
    ) -> Account:
        with self._unit_of_work_factory() as uow:
            account = uow.accounts.get(workspace_id, account_id, for_update=True)
            if account.is_internal:
                raise InvalidAccountError("Managed accounts cannot be edited.")
            if account.account_subtype == AccountSubtype.OPENING_BALANCE:
                raise InvalidAccountError(
                    "The opening-balance equity account is managed by the module."
                )
            if account.is_archived:
                raise InvalidAccountError("Archived accounts cannot be edited.")
            updated = replace(
                account,
                name=name.strip(),
                institution=(institution.strip() or None)
                if institution is not None
                else None,
                updated_at=datetime.now(UTC),
            )
            uow.accounts.update(updated)
            return updated

    def list_categories(
        self, *, workspace_id: UUID, limit: int = 100, offset: int = 0
    ) -> tuple[Category, ...]:
        with self._unit_of_work_factory() as uow:
            uow.workspaces.get(workspace_id)
            return uow.categories.list(workspace_id, limit=limit, offset=offset)

    def list_entries(
        self,
        *,
        workspace_id: UUID,
        date_from: date | None = None,
        date_to: date | None = None,
        account_id: UUID | None = None,
        category_id: UUID | None = None,
        entry_type: str | None = None,
        limit: int = 100,
        offset: int = 0,
    ) -> tuple[JournalEntry, ...]:
        with self._unit_of_work_factory() as uow:
            uow.workspaces.get(workspace_id)
            return uow.journal_entries.list(
                workspace_id,
                date_from=date_from,
                date_to=date_to,
                account_id=account_id,
                category_id=category_id,
                entry_type=entry_type,
                limit=limit,
                offset=offset,
            )

    def get_entry(self, *, workspace_id: UUID, entry_id: UUID) -> JournalEntry:
        with self._unit_of_work_factory() as uow:
            uow.workspaces.get(workspace_id)
            return uow.journal_entries.get(workspace_id, entry_id)

    def account_types(
        self, *, workspace_id: UUID, account_ids: set[UUID]
    ) -> dict[UUID, AccountType]:
        with self._unit_of_work_factory() as uow:
            uow.workspaces.get(workspace_id)
            accounts = uow.accounts.get_many(workspace_id, account_ids)
            return {
                account_id: account.account_type
                for account_id, account in accounts.items()
            }

    def reversed_entry_ids(
        self, *, workspace_id: UUID, entry_ids: tuple[UUID, ...]
    ) -> frozenset[UUID]:
        with self._unit_of_work_factory() as uow:
            uow.workspaces.get(workspace_id)
            return uow.journal_entries.reversed_entry_ids(workspace_id, entry_ids)

    def financial_summary(
        self,
        *,
        workspace_id: UUID,
        date_from: date | None = None,
        date_to: date | None = None,
    ) -> tuple[int, Decimal, Decimal, Decimal]:
        with self._unit_of_work_factory() as uow:
            uow.workspaces.get(workspace_id)
            return uow.postings.summary(
                workspace_id,
                date_from=date_from,
                date_to=date_to,
            )

    def list_monthly_budgets(
        self, *, workspace_id: UUID, month: date
    ) -> MonthlyBudgetOverview:
        if month.day != 1:
            raise ValidationError("Budget month must be the first day of a month.")
        with self._unit_of_work_factory() as uow:
            uow.workspaces.get(workspace_id)
            categories = {
                category.id: category
                for category in uow.categories.list(
                    workspace_id, limit=500, offset=0
                )
                if category.kind == CategoryKind.EXPENSE
            }
            spent_by_category: dict[UUID, Decimal] = {}
            for activity in uow.postings.dashboard_activity(
                workspace_id,
                date_from=month,
                date_to=date(
                    month.year,
                    month.month,
                    monthrange(month.year, month.month)[1],
                ),
            ):
                if (
                    activity.account_type == AccountType.EXPENSE
                    and activity.category_id is not None
                ):
                    spent_by_category[activity.category_id] = (
                        spent_by_category.get(activity.category_id, Decimal("0"))
                        + activity.amount
                    )
            items = tuple(
                build_monthly_budget_summary(
                    category_id=budget.category_id,
                    category_name=categories[budget.category_id].name,
                    amount=budget.amount,
                    spent=spent_by_category.get(budget.category_id, Decimal("0")),
                )
                for budget in uow.budgets.list_for_month(workspace_id, month)
                if budget.category_id in categories
            )
            return build_monthly_budget_overview(month=month, items=items)

    def set_monthly_budget(
        self,
        *,
        workspace_id: UUID,
        category_id: UUID,
        month: date,
        amount: Decimal,
    ) -> MonthlyBudget:
        if month.day != 1:
            raise ValidationError("Budget month must be the first day of a month.")
        with self._unit_of_work_factory() as uow:
            workspace = uow.workspaces.get(workspace_id)
            currency = uow.currencies.get(workspace.functional_currency_id)
            if currency is None:
                raise ConflictError("Workspace functional currency was not found.")
            validated_amount = validate_budget_amount(amount, currency.minor_unit)
            category = uow.categories.get(workspace_id, category_id)
            if category.kind != CategoryKind.EXPENSE:
                raise InvalidCategoryError("Budgets can only use expense categories.")
            existing = uow.budgets.get_for_category_month(
                workspace_id, category_id, month
            )
            if existing is None:
                budget = MonthlyBudget(
                    id=uuid4(),
                    workspace_id=workspace_id,
                    category_id=category_id,
                    month=month,
                    amount=validated_amount,
                )
                uow.budgets.add(budget)
                return budget
            updated = replace(existing, amount=validated_amount)
            uow.budgets.update(updated)
            return updated

    def delete_monthly_budget(
        self, *, workspace_id: UUID, category_id: UUID, month: date
    ) -> None:
        if month.day != 1:
            raise ValidationError("Budget month must be the first day of a month.")
        with self._unit_of_work_factory() as uow:
            uow.workspaces.get(workspace_id)
            budget = uow.budgets.get_for_category_month(
                workspace_id, category_id, month
            )
            if budget is None:
                raise ConflictError("Monthly budget was not found.")
            uow.budgets.delete(workspace_id, budget.id)

    def financial_dashboard(
        self,
        *,
        workspace_id: UUID,
        months: int,
        date_to: date | None = None,
    ) -> FinancialDashboard:
        with self._unit_of_work_factory() as uow:
            workspace = uow.workspaces.get(workspace_id)
            currency = uow.currencies.get(workspace.functional_currency_id)
            if currency is None:
                raise ConflictError("Workspace functional currency was not found.")
            period_end = date_to or datetime.now(ZoneInfo(workspace.timezone)).date()
            if months == 0:
                first_entry_date = uow.journal_entries.earliest_effective_date(
                    workspace_id, date_to=period_end
                )
                if first_entry_date is None or first_entry_date > period_end:
                    period_start = period_start_for_months(period_end, 1)
                else:
                    period_start = date(
                        first_entry_date.year,
                        first_entry_date.month,
                        1,
                    )
                period_months = (
                    (period_end.year - period_start.year) * 12
                    + period_end.month
                    - period_start.month
                    + 1
                )
            else:
                period_start = period_start_for_months(period_end, months)
                period_months = months
            metrics = build_dashboard_metrics(
                period_start=period_start,
                period_end=period_end,
                activity=uow.postings.dashboard_activity(
                    workspace_id,
                    date_from=period_start,
                    date_to=period_end,
                ),
                balance_history=uow.postings.dashboard_balance_history(
                    workspace_id,
                    date_from=period_start,
                    date_to=period_end,
                ),
                account_balances=uow.postings.dashboard_account_balances(
                    workspace_id,
                    effective_date=period_end,
                ),
            )
            recent_entries = uow.journal_entries.list(
                workspace_id,
                date_from=period_start,
                date_to=period_end,
                account_id=None,
                category_id=None,
                entry_type=None,
                limit=8,
                offset=0,
            )
            return FinancialDashboard(
                workspace_id=workspace_id,
                currency_code=currency.code,
                currency_minor_unit=currency.minor_unit,
                period_months=period_months,
                date_from=period_start,
                date_to=period_end,
                metrics=metrics,
                recent_entries=recent_entries,
            )

    def create_category(
        self, *, workspace_id: UUID, name: str, kind: CategoryKind
    ) -> Category:
        with self._unit_of_work_factory() as uow:
            uow.workspaces.get(workspace_id)
            category = Category(
                id=uuid4(),
                workspace_id=workspace_id,
                name=name,
                kind=kind,
            )
            uow.categories.add(category)
            return category

    def record_journal_entry(
        self,
        *,
        workspace_id: UUID,
        idempotency_key: UUID,
        effective_date: date,
        description: str,
        postings: tuple[PostingCommand, ...],
    ) -> JournalEntry:
        fingerprint = _request_fingerprint(
            "journal_entry",
            workspace_id=workspace_id,
            effective_date=effective_date,
            description=description,
            postings=sorted(
                (
                    str(line.account_id),
                    _decimal_text(line.amount),
                    str(line.category_id) if line.category_id is not None else "",
                )
                for line in postings
            ),
        )
        with self._unit_of_work_factory() as uow:
            workspace = uow.workspaces.get(workspace_id, for_update=True)
            replay = _find_replay(uow, workspace_id, idempotency_key, fingerprint)
            if replay is not None:
                return replay
            account_ids = {line.account_id for line in postings}
            accounts = uow.accounts.get_many(workspace_id, account_ids, for_update=True)
            if any(account.is_internal for account in accounts.values()):
                raise InvalidAccountError(
                    "Internal accounts are reserved for managed ledger operations."
                )
            category_ids = {
                line.category_id for line in postings if line.category_id is not None
            }
            categories = {
                category_id: uow.categories.get(workspace_id, category_id)
                for category_id in category_ids
            }
            entry = create_entry(
                workspace_id=workspace_id,
                functional_currency_id=workspace.functional_currency_id,
                effective_date=effective_date,
                description=description,
                lines=tuple(
                    (
                        accounts[line.account_id],
                        line.amount,
                        (
                            categories[line.category_id]
                            if line.category_id is not None
                            else None
                        ),
                    )
                    for line in postings
                ),
            )
            entry = _with_idempotency(entry, idempotency_key, fingerprint)
            uow.journal_entries.add(entry)
            return entry

    def record_income(
        self,
        *,
        workspace_id: UUID,
        idempotency_key: UUID,
        effective_date: date,
        description: str,
        receiving_account_id: UUID,
        amount: Decimal,
        category_id: UUID | None = None,
    ) -> JournalEntry:
        fingerprint = _request_fingerprint(
            "income",
            workspace_id=workspace_id,
            effective_date=effective_date,
            description=description,
            receiving_account_id=receiving_account_id,
            amount=amount,
            category_id=category_id,
        )
        with self._unit_of_work_factory() as uow:
            workspace = uow.workspaces.get(workspace_id, for_update=True)
            replay = _find_replay(uow, workspace_id, idempotency_key, fingerprint)
            if replay is not None:
                return replay
            income_account = _ensure_internal_account(
                uow, workspace, AccountType.INCOME
            )
            accounts = uow.accounts.get_many(
                workspace_id,
                {receiving_account_id},
                for_update=True,
            )
            category = (
                uow.categories.get(workspace_id, category_id)
                if category_id is not None
                else None
            )
            entry = build_income(
                workspace_id=workspace_id,
                functional_currency_id=workspace.functional_currency_id,
                effective_date=effective_date,
                description=description,
                receiving_account=accounts[receiving_account_id],
                income_account=income_account,
                amount=amount,
                category=category,
            )
            entry = _with_idempotency(entry, idempotency_key, fingerprint)
            uow.journal_entries.add(entry)
            return entry

    def record_expense(
        self,
        *,
        workspace_id: UUID,
        idempotency_key: UUID,
        effective_date: date,
        description: str,
        funding_account_id: UUID,
        amount: Decimal,
        category_id: UUID | None = None,
    ) -> JournalEntry:
        fingerprint = _request_fingerprint(
            "expense",
            workspace_id=workspace_id,
            effective_date=effective_date,
            description=description,
            funding_account_id=funding_account_id,
            amount=amount,
            category_id=category_id,
        )
        with self._unit_of_work_factory() as uow:
            workspace = uow.workspaces.get(workspace_id, for_update=True)
            replay = _find_replay(uow, workspace_id, idempotency_key, fingerprint)
            if replay is not None:
                return replay
            expense_account = _ensure_internal_account(
                uow, workspace, AccountType.EXPENSE
            )
            accounts = uow.accounts.get_many(
                workspace_id,
                {funding_account_id},
                for_update=True,
            )
            category = (
                uow.categories.get(workspace_id, category_id)
                if category_id is not None
                else None
            )
            entry = build_expense(
                workspace_id=workspace_id,
                functional_currency_id=workspace.functional_currency_id,
                effective_date=effective_date,
                description=description,
                expense_account=expense_account,
                funding_account=accounts[funding_account_id],
                amount=amount,
                category=category,
            )
            entry = _with_idempotency(entry, idempotency_key, fingerprint)
            uow.journal_entries.add(entry)
            return entry

    def transfer(
        self,
        *,
        workspace_id: UUID,
        idempotency_key: UUID,
        effective_date: date,
        description: str,
        source_account_id: UUID,
        destination_account_id: UUID,
        amount: Decimal,
    ) -> JournalEntry:
        fingerprint = _request_fingerprint(
            "transfer",
            workspace_id=workspace_id,
            effective_date=effective_date,
            description=description,
            source_account_id=source_account_id,
            destination_account_id=destination_account_id,
            amount=amount,
        )
        with self._unit_of_work_factory() as uow:
            workspace = uow.workspaces.get(workspace_id, for_update=True)
            replay = _find_replay(uow, workspace_id, idempotency_key, fingerprint)
            if replay is not None:
                return replay
            _ensure_internal_accounts(uow, workspace)
            accounts = uow.accounts.get_many(
                workspace_id,
                {source_account_id, destination_account_id},
                for_update=True,
            )
            entry = build_transfer(
                workspace_id=workspace_id,
                functional_currency_id=workspace.functional_currency_id,
                effective_date=effective_date,
                description=description,
                source_account=accounts[source_account_id],
                destination_account=accounts[destination_account_id],
                amount=amount,
            )
            entry = _with_idempotency(entry, idempotency_key, fingerprint)
            uow.journal_entries.add(entry)
            return entry

    def record_opening_balance(
        self,
        *,
        workspace_id: UUID,
        idempotency_key: UUID,
        account_id: UUID,
        effective_date: date,
        amount: Decimal,
    ) -> JournalEntry:
        fingerprint = _request_fingerprint(
            "opening_balance",
            workspace_id=workspace_id,
            account_id=account_id,
            effective_date=effective_date,
            amount=amount,
        )
        with self._unit_of_work_factory() as uow:
            workspace = uow.workspaces.get(workspace_id, for_update=True)
            replay = _find_replay(uow, workspace_id, idempotency_key, fingerprint)
            if replay is not None:
                return replay
            account = uow.accounts.get(workspace_id, account_id, for_update=True)
            if uow.accounts.has_unreversed_opening_balance(workspace_id, account_id):
                raise ConflictError(
                    "This account already has an active opening balance; reverse it "
                    "before recording a replacement."
                )
            opening_equity = _ensure_internal_account(
                uow, workspace, AccountType.EQUITY
            )
            entry = build_opening_balance(
                workspace_id=workspace_id,
                functional_currency_id=workspace.functional_currency_id,
                effective_date=effective_date,
                account=account,
                opening_equity_account=opening_equity,
                amount=amount,
            )
            entry = _with_idempotency(entry, idempotency_key, fingerprint)
            uow.journal_entries.add(entry)
            return entry

    def reverse_entry(
        self,
        *,
        workspace_id: UUID,
        idempotency_key: UUID,
        entry_id: UUID,
        effective_date: date,
        description: str,
    ) -> JournalEntry:
        fingerprint = _request_fingerprint(
            "reversal",
            workspace_id=workspace_id,
            entry_id=entry_id,
            effective_date=effective_date,
            description=description,
        )
        with self._unit_of_work_factory() as uow:
            uow.workspaces.get(workspace_id, for_update=True)
            replay = _find_replay(uow, workspace_id, idempotency_key, fingerprint)
            if replay is not None:
                return replay
            original = uow.journal_entries.get(workspace_id, entry_id)
            if original.reversal_of_id is not None or uow.journal_entries.has_reversal(
                workspace_id, entry_id
            ):
                raise ConflictError("Journal entry has already been reversed.")
            if uow.journal_entries.refunded_amount(workspace_id, entry_id) > 0:
                raise ConflictError(
                    "An expense with refunds cannot be reversed; "
                    "reverse the refund first."
                )
            account_ids = {posting.account_id for posting in original.postings}
            accounts = uow.accounts.get_many(workspace_id, account_ids, for_update=True)
            reversal = build_reversal(
                original=original,
                accounts=accounts,
                effective_date=effective_date,
                description=description,
            )
            reversal = _with_idempotency(reversal, idempotency_key, fingerprint)
            uow.journal_entries.add(reversal)
            return reversal

    def archive_account(self, *, workspace_id: UUID, account_id: UUID) -> Account:
        with self._unit_of_work_factory() as uow:
            account = uow.accounts.get(workspace_id, account_id, for_update=True)
            if account.is_internal:
                raise InvalidAccountError("Managed accounts cannot be archived.")
            if account.account_subtype == AccountSubtype.OPENING_BALANCE:
                raise InvalidAccountError(
                    "The opening-balance equity account cannot be archived."
                )
            if account.is_archived:
                return account
            now = datetime.now(UTC)
            archived = replace(
                account,
                archived_at=now,
                updated_at=now,
            )
            uow.accounts.archive(archived)
            return archived

    def restore_account(self, *, workspace_id: UUID, account_id: UUID) -> Account:
        with self._unit_of_work_factory() as uow:
            account = uow.accounts.get(workspace_id, account_id, for_update=True)
            if (
                account.is_internal
                or account.account_subtype == AccountSubtype.OPENING_BALANCE
            ):
                raise InvalidAccountError("Managed accounts cannot be restored.")
            if not account.is_archived:
                return account
            restored = replace(account, archived_at=None, updated_at=datetime.now(UTC))
            uow.accounts.archive(restored)
            return restored

    def account_balance_summary(
        self, *, workspace_id: UUID
    ) -> tuple[
        str,
        int,
        Decimal,
        Decimal,
        Decimal,
        tuple[tuple[UUID, Decimal, bool], ...],
    ]:
        with self._unit_of_work_factory() as uow:
            workspace = uow.workspaces.get(workspace_id)
            currency = uow.currencies.get(workspace.functional_currency_id)
            if currency is None:
                raise ConflictError("Workspace functional currency was not found.")
            account_balances = uow.postings.account_balances(workspace_id)
            accounts_with_opening_balances = (
                uow.accounts.accounts_with_unreversed_opening_balances(workspace_id)
            )
            assets, liabilities, net_worth = summarize_balance_sheet(
                tuple(
                    (account_type, balance)
                    for _, account_type, balance in account_balances
                )
            )
            return (
                currency.code,
                currency.minor_unit,
                assets,
                liabilities,
                net_worth,
                tuple(
                    (
                        account_id,
                        balance,
                        account_id in accounts_with_opening_balances,
                    )
                    for account_id, _, balance in account_balances
                ),
            )

    def get_account_balance(
        self,
        *,
        workspace_id: UUID,
        account_id: UUID,
        effective_date: date | None = None,
    ) -> Decimal:
        with self._unit_of_work_factory() as uow:
            uow.accounts.get(workspace_id, account_id)
            return uow.postings.account_balance(
                workspace_id, account_id, effective_date
            )


def _ensure_internal_accounts(uow: UnitOfWork, workspace: Workspace) -> None:
    for account_type in (
        AccountType.INCOME,
        AccountType.EXPENSE,
        AccountType.EQUITY,
    ):
        _ensure_internal_account(uow, workspace, account_type)


def _ensure_internal_account(
    uow: UnitOfWork, workspace: Workspace, account_type: AccountType
) -> Account:
    account = uow.accounts.get_internal_account(
        workspace.id, account_type, for_update=True
    )
    if account is not None:
        return account

    account = Account(
        id=uuid4(),
        workspace_id=workspace.id,
        name={
            AccountType.INCOME: "Internal income",
            AccountType.EXPENSE: "Internal expenses",
            AccountType.EQUITY: "Opening balances",
        }[account_type],
        account_type=account_type,
        account_subtype=(
            AccountSubtype.OPENING_BALANCE
            if account_type == AccountType.EQUITY
            else None
        ),
        currency_id=workspace.functional_currency_id,
        is_internal=True,
    )
    uow.accounts.add(account)
    return account


def _request_fingerprint(operation: str, **fields: object) -> str:
    payload = json.dumps(
        {"operation": operation, "fields": _normalize_fingerprint_value(fields)},
        default=str,
        sort_keys=True,
        separators=(",", ":"),
    )
    return sha256(payload.encode("utf-8")).hexdigest()


def _normalize_fingerprint_value(value: object) -> object:
    if isinstance(value, Decimal):
        return _decimal_text(value)
    if isinstance(value, UUID):
        return str(value)
    if isinstance(value, datetime | date):
        return value.isoformat()
    if isinstance(value, dict):
        return {
            str(key): _normalize_fingerprint_value(item) for key, item in value.items()
        }
    if isinstance(value, list | tuple):
        return [_normalize_fingerprint_value(item) for item in value]
    return value


def _decimal_text(value: Decimal) -> str:
    if not isinstance(value, Decimal):
        return str(value)
    if not value.is_finite():
        return str(value)
    normalized = value.normalize()
    return "0" if normalized == 0 else format(normalized, "f")


def _find_replay(
    uow: UnitOfWork,
    workspace_id: UUID,
    idempotency_key: UUID,
    fingerprint: str,
) -> JournalEntry | None:
    entry = uow.journal_entries.get_by_idempotency_key(workspace_id, idempotency_key)
    if entry is None:
        return None
    if entry.request_fingerprint != fingerprint:
        raise ConflictError(
            "Idempotency key was already used for a different operation."
        )
    return entry


def _with_idempotency(
    entry: JournalEntry, idempotency_key: UUID, fingerprint: str
) -> JournalEntry:
    return replace(
        entry,
        idempotency_key=idempotency_key,
        request_fingerprint=fingerprint,
    )
