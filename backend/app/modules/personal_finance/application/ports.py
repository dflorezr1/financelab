from collections.abc import Callable
from datetime import date
from decimal import Decimal
from types import TracebackType
from typing import Protocol, Self
from uuid import UUID

from app.modules.personal_finance.domain.entities import (
    Account,
    Category,
    Currency,
    JournalEntry,
    Workspace,
)
from app.modules.personal_finance.domain.enums import AccountType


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

    def has_unreversed_opening_balance(
        self, workspace_id: UUID, account_id: UUID
    ) -> bool: ...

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


class JournalEntryRepository(Protocol):
    def add(self, entry: JournalEntry) -> None: ...

    def get(self, workspace_id: UUID, entry_id: UUID) -> JournalEntry: ...

    def get_by_idempotency_key(
        self, workspace_id: UUID, idempotency_key: UUID
    ) -> JournalEntry | None: ...

    def has_reversal(self, workspace_id: UUID, entry_id: UUID) -> bool: ...
    def list(
        self,
        workspace_id: UUID,
        *,
        date_from: date | None,
        date_to: date | None,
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


class UnitOfWork(Protocol):
    workspaces: WorkspaceRepository
    currencies: CurrencyRepository
    accounts: AccountRepository
    categories: CategoryRepository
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
