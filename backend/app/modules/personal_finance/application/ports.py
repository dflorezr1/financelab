from collections.abc import Callable
from datetime import date
from decimal import Decimal
from types import TracebackType
from typing import Protocol, Self
from uuid import UUID

from app.modules.personal_finance.domain.budgeting import MonthlyBudget
from app.modules.personal_finance.domain.entities import (
    Account,
    Category,
    Currency,
    JournalEntry,
    Workspace,
)
from app.modules.personal_finance.domain.enums import AccountType
from app.modules.personal_finance.domain.reporting import (
    AccountBalanceAggregate,
    ActivityAggregate,
    BalanceHistoryAggregate,
)


class WorkspaceRepository(Protocol):
    def add(self, workspace: Workspace) -> None: ...

    def get(self, workspace_id: UUID, *, for_update: bool = False) -> Workspace: ...


class CurrencyRepository(Protocol):
    def get_enabled_by_code(self, code: str) -> Currency | None: ...

    def get(self, currency_id: UUID) -> Currency | None: ...


class AccountRepository(Protocol):
    def add(self, account: Account) -> None: ...

    def get(
        self, workspace_id: UUID, account_id: UUID, *, for_update: bool = False
    ) -> Account: ...

    def get_many(
        self, workspace_id: UUID, account_ids: set[UUID], *, for_update: bool = False
    ) -> dict[UUID, Account]: ...

    def get_opening_balance_account(
        self, workspace_id: UUID, *, for_update: bool = False
    ) -> Account | None: ...
    def get_internal_account(
        self,
        workspace_id: UUID,
        account_type: AccountType,
        *,
        for_update: bool = False,
    ) -> Account | None: ...

    def has_unreversed_opening_balance(
        self, workspace_id: UUID, account_id: UUID
    ) -> bool: ...
    def accounts_with_unreversed_opening_balances(
        self, workspace_id: UUID
    ) -> frozenset[UUID]: ...

    def update(self, account: Account) -> None: ...
    def archive(self, account: Account) -> None: ...
    def list(
        self, workspace_id: UUID, *, limit: int, offset: int
    ) -> tuple[Account, ...]: ...


class CategoryRepository(Protocol):
    def add(self, category: Category) -> None: ...

    def get(
        self, workspace_id: UUID, category_id: UUID, *, for_update: bool = False
    ) -> Category: ...
    def list(
        self, workspace_id: UUID, *, limit: int, offset: int
    ) -> tuple[Category, ...]: ...


class MonthlyBudgetRepository(Protocol):
    def add(self, budget: MonthlyBudget) -> None: ...

    def update(self, budget: MonthlyBudget) -> None: ...

    def delete(self, workspace_id: UUID, budget_id: UUID) -> None: ...

    def get_for_category_month(
        self, workspace_id: UUID, category_id: UUID, month: date
    ) -> MonthlyBudget | None: ...

    def list_for_month(
        self, workspace_id: UUID, month: date
    ) -> tuple[MonthlyBudget, ...]: ...


class JournalEntryRepository(Protocol):
    def add(self, entry: JournalEntry) -> None: ...

    def get(self, workspace_id: UUID, entry_id: UUID) -> JournalEntry: ...

    def earliest_effective_date(
        self, workspace_id: UUID, *, date_to: date
    ) -> date | None: ...

    def get_by_idempotency_key(
        self, workspace_id: UUID, idempotency_key: UUID
    ) -> JournalEntry | None: ...

    def refunded_amount(self, workspace_id: UUID, entry_id: UUID) -> Decimal: ...

    def has_reversal(self, workspace_id: UUID, entry_id: UUID) -> bool: ...
    def reversed_entry_ids(
        self, workspace_id: UUID, entry_ids: tuple[UUID, ...]
    ) -> frozenset[UUID]: ...
    def list(
        self,
        workspace_id: UUID,
        *,
        date_from: date | None,
        date_to: date | None,
        account_id: UUID | None,
        category_id: UUID | None,
        entry_type: str | None,
        limit: int,
        offset: int,
    ) -> tuple[JournalEntry, ...]: ...


class PostingRepository(Protocol):
    def account_balances(
        self, workspace_id: UUID
    ) -> tuple[tuple[UUID, AccountType, Decimal], ...]: ...
    def account_balance(
        self,
        workspace_id: UUID,
        account_id: UUID,
        effective_date: date | None = None,
    ) -> Decimal: ...
    def summary(
        self,
        workspace_id: UUID,
        *,
        date_from: date | None,
        date_to: date | None,
    ) -> tuple[int, Decimal, Decimal, Decimal]: ...
    def dashboard_activity(
        self, workspace_id: UUID, *, date_from: date, date_to: date
    ) -> tuple[ActivityAggregate, ...]: ...
    def dashboard_balance_history(
        self, workspace_id: UUID, *, date_from: date, date_to: date
    ) -> tuple[BalanceHistoryAggregate, ...]: ...
    def dashboard_account_balances(
        self, workspace_id: UUID, *, effective_date: date
    ) -> tuple[AccountBalanceAggregate, ...]: ...


class UnitOfWork(Protocol):
    workspaces: WorkspaceRepository
    currencies: CurrencyRepository
    accounts: AccountRepository
    categories: CategoryRepository
    budgets: MonthlyBudgetRepository
    journal_entries: JournalEntryRepository
    postings: PostingRepository

    def __enter__(self) -> Self: ...

    def __exit__(
        self,
        exc_type: type[BaseException] | None,
        exc_value: BaseException | None,
        traceback: TracebackType | None,
    ) -> bool | None: ...


UnitOfWorkFactory = Callable[[], UnitOfWork]
