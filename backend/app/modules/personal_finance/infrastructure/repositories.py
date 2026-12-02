from datetime import date
from decimal import Decimal
from typing import cast
from uuid import UUID

from sqlalchemy import Date, and_, exists, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, SessionTransaction, aliased, sessionmaker

from app.modules.identity.infrastructure.models import (
    WorkspaceModel as IdentityWorkspaceModel,
)
from app.modules.personal_finance.application.ports import (
    AccountRepository,
    BankImportRepository,
    CategoryRepository,
    CurrencyRepository,
    JournalEntryRepository,
    MonthlyBudgetRepository,
    PostingRepository,
    WorkspaceRepository,
)
from app.modules.personal_finance.domain.budgeting import MonthlyBudget
from app.modules.personal_finance.domain.entities import (
    Account,
    Category,
    Currency,
    JournalEntry,
    Posting,
    Workspace,
)
from app.modules.personal_finance.domain.enums import (
    AccountSubtype,
    AccountType,
    CategoryKind,
)
from app.modules.personal_finance.domain.exceptions import (
    ConflictError,
    NotFoundError,
    PersistenceError,
)
from app.modules.personal_finance.domain.reporting import (
    AccountBalanceAggregate,
    ActivityAggregate,
    BalanceHistoryAggregate,
)
from app.modules.personal_finance.infrastructure.bank_import_repository import (
    SqlAlchemyBankImportRepository,
)
from app.modules.personal_finance.infrastructure.models import (
    AccountModel,
    CategoryModel,
    CurrencyModel,
    JournalEntryModel,
    MonthlyBudgetModel,
    PostingModel,
    WorkspaceModel,
)


class SqlAlchemyWorkspaceRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def add(self, workspace: Workspace) -> None:
        canonical = self._session.get(IdentityWorkspaceModel, workspace.id)
        if canonical is None:
            self._session.add(
                IdentityWorkspaceModel(
                    id=workspace.id,
                    name=workspace.name,
                    status="active",
                    created_at=workspace.created_at,
                    updated_at=workspace.updated_at,
                )
            )
        self._session.add(
            WorkspaceModel(
                id=workspace.id,
                name=workspace.name,
                functional_currency_id=workspace.functional_currency_id,
                timezone=workspace.timezone,
                created_at=workspace.created_at,
                updated_at=workspace.updated_at,
            )
        )
        self._session.flush()

    def get(self, workspace_id: UUID, *, for_update: bool = False) -> Workspace:
        statement = select(WorkspaceModel).where(WorkspaceModel.id == workspace_id)
        if for_update:
            statement = statement.with_for_update()
        model = self._session.scalar(statement)
        if model is None:
            raise NotFoundError("Workspace was not found.")
        return Workspace(
            id=model.id,
            name=model.name,
            functional_currency_id=model.functional_currency_id,
            timezone=model.timezone,
            created_at=model.created_at,
            updated_at=model.updated_at,
        )


class SqlAlchemyCurrencyRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def get_enabled_by_code(self, code: str) -> Currency | None:
        model = self._session.scalar(
            select(CurrencyModel).where(
                CurrencyModel.code == code,
                CurrencyModel.enabled.is_(True),
            )
        )
        return _currency_entity(model) if model is not None else None

    def get(self, currency_id: UUID) -> Currency | None:
        model = self._session.get(CurrencyModel, currency_id)
        return _currency_entity(model) if model is not None else None


class SqlAlchemyAccountRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def add(self, account: Account) -> None:
        self._session.add(
            AccountModel(
                id=account.id,
                workspace_id=account.workspace_id,
                name=account.name,
                account_type=account.account_type.value,
                account_subtype=(
                    account.account_subtype.value
                    if account.account_subtype is not None
                    else None
                ),
                institution=account.institution,
                is_internal=account.is_internal,
                currency_id=account.currency_id,
                archived_at=account.archived_at,
                created_at=account.created_at,
                updated_at=account.updated_at,
            )
        )
        self._session.flush()

    def get(
        self, workspace_id: UUID, account_id: UUID, *, for_update: bool = False
    ) -> Account:
        statement = select(AccountModel).where(
            AccountModel.workspace_id == workspace_id,
            AccountModel.id == account_id,
        )
        if for_update:
            statement = statement.with_for_update()
        model = self._session.scalar(statement)
        if model is None:
            raise NotFoundError("Account was not found in this workspace.")
        return _account_entity(model)

    def get_many(
        self, workspace_id: UUID, account_ids: set[UUID], *, for_update: bool = False
    ) -> dict[UUID, Account]:
        if not account_ids:
            return {}
        statement = (
            select(AccountModel)
            .where(
                AccountModel.workspace_id == workspace_id,
                AccountModel.id.in_(account_ids),
            )
            .order_by(AccountModel.id)
        )
        if for_update:
            statement = statement.with_for_update()
        models = self._session.scalars(statement).all()
        accounts: dict[UUID, Account] = {}
        for model in models:
            account = _account_entity(model)
            accounts[account.id] = account
        if accounts.keys() != account_ids:
            raise NotFoundError(
                "One or more accounts were not found in this workspace."
            )
        return accounts

    def get_opening_balance_account(
        self, workspace_id: UUID, *, for_update: bool = False
    ) -> Account | None:
        statement = select(AccountModel).where(
            AccountModel.workspace_id == workspace_id,
            AccountModel.account_subtype == AccountSubtype.OPENING_BALANCE.value,
        )
        if for_update:
            statement = statement.with_for_update()
        model = self._session.scalar(statement)
        return _account_entity(model) if model is not None else None

    def get_internal_account(
        self,
        workspace_id: UUID,
        account_type: AccountType,
        *,
        for_update: bool = False,
    ) -> Account | None:
        statement = select(AccountModel).where(
            AccountModel.workspace_id == workspace_id,
            AccountModel.account_type == account_type.value,
            AccountModel.is_internal.is_(True),
        )
        if for_update:
            statement = statement.with_for_update()
        model = self._session.scalar(statement)
        return _account_entity(model) if model is not None else None

    def archive(self, account: Account) -> None:
        model = self._session.scalar(
            select(AccountModel).where(
                AccountModel.workspace_id == account.workspace_id,
                AccountModel.id == account.id,
            )
        )
        if model is None:
            raise NotFoundError("Account was not found in this workspace.")
        model.archived_at = account.archived_at
        model.updated_at = account.updated_at

    def list(
        self, workspace_id: UUID, *, limit: int, offset: int
    ) -> tuple[Account, ...]:
        models = self._session.scalars(
            select(AccountModel)
            .where(
                AccountModel.workspace_id == workspace_id,
                AccountModel.is_internal.is_(False),
            )
            .order_by(AccountModel.created_at, AccountModel.id)
            .limit(limit)
            .offset(offset)
        ).all()
        return tuple(_account_entity(model) for model in models)

    def update(self, account: Account) -> None:
        model = self._session.scalar(
            select(AccountModel).where(
                AccountModel.workspace_id == account.workspace_id,
                AccountModel.id == account.id,
            )
        )
        if model is None:
            raise NotFoundError("Account was not found in this workspace.")
        model.name = account.name
        model.institution = account.institution
        model.updated_at = account.updated_at
        self._session.flush()

    def has_unreversed_opening_balance(
        self, workspace_id: UUID, account_id: UUID
    ) -> bool:
        original_entry = aliased(JournalEntryModel)
        reversal_entry = aliased(JournalEntryModel)
        reversal_exists = select(reversal_entry.id).where(
            reversal_entry.workspace_id == original_entry.workspace_id,
            reversal_entry.reversal_of_id == original_entry.id,
        )
        original_exists = select(original_entry.id).where(
            original_entry.workspace_id == workspace_id,
            original_entry.opening_account_id == account_id,
            original_entry.reversal_of_id.is_(None),
            ~exists(reversal_exists),
        )
        return bool(self._session.scalar(select(exists(original_exists))))

    def accounts_with_unreversed_opening_balances(
        self, workspace_id: UUID
    ) -> frozenset[UUID]:
        original_entry = aliased(JournalEntryModel)
        reversal_entry = aliased(JournalEntryModel)
        reversal_exists = select(reversal_entry.id).where(
            reversal_entry.workspace_id == original_entry.workspace_id,
            reversal_entry.reversal_of_id == original_entry.id,
        )
        statement = select(original_entry.opening_account_id).where(
            original_entry.workspace_id == workspace_id,
            original_entry.opening_account_id.is_not(None),
            original_entry.reversal_of_id.is_(None),
            ~exists(reversal_exists),
        )
        entry_ids: set[UUID] = set()
        for entry_id in self._session.scalars(statement).all():
            if entry_id is not None:
                entry_ids.add(entry_id)
        return frozenset(entry_ids)


class SqlAlchemyCategoryRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def add(self, category: Category) -> None:
        self._session.add(
            CategoryModel(
                id=category.id,
                workspace_id=category.workspace_id,
                name=category.name,
                kind=category.kind.value,
                archived_at=category.archived_at,
                created_at=category.created_at,
                updated_at=category.updated_at,
            )
        )
        self._session.flush()

    def get(
        self, workspace_id: UUID, category_id: UUID, *, for_update: bool = False
    ) -> Category:
        statement = select(CategoryModel).where(
            CategoryModel.workspace_id == workspace_id,
            CategoryModel.id == category_id,
            CategoryModel.archived_at.is_(None),
        )
        if for_update:
            statement = statement.with_for_update()
        model = self._session.scalar(statement)
        if model is None:
            raise NotFoundError("Active category was not found in this workspace.")
        return _category_entity(model)

    def list(
        self, workspace_id: UUID, *, limit: int, offset: int
    ) -> tuple[Category, ...]:
        models = self._session.scalars(
            select(CategoryModel)
            .where(
                CategoryModel.workspace_id == workspace_id,
                CategoryModel.archived_at.is_(None),
            )
            .order_by(CategoryModel.created_at, CategoryModel.id)
            .limit(limit)
            .offset(offset)
        ).all()
        return tuple(_category_entity(model) for model in models)


class SqlAlchemyMonthlyBudgetRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def add(self, budget: MonthlyBudget) -> None:
        self._session.add(
            MonthlyBudgetModel(
                id=budget.id,
                workspace_id=budget.workspace_id,
                category_id=budget.category_id,
                month=budget.month,
                amount=budget.amount,
            )
        )
        self._session.flush()

    def update(self, budget: MonthlyBudget) -> None:
        model = self._session.scalar(
            select(MonthlyBudgetModel).where(
                MonthlyBudgetModel.workspace_id == budget.workspace_id,
                MonthlyBudgetModel.id == budget.id,
            )
        )
        if model is None:
            raise NotFoundError("Monthly budget was not found in this workspace.")
        model.amount = budget.amount
        self._session.flush()

    def delete(self, workspace_id: UUID, budget_id: UUID) -> None:
        model = self._session.scalar(
            select(MonthlyBudgetModel).where(
                MonthlyBudgetModel.workspace_id == workspace_id,
                MonthlyBudgetModel.id == budget_id,
            )
        )
        if model is None:
            raise NotFoundError("Monthly budget was not found in this workspace.")
        self._session.delete(model)
        self._session.flush()

    def get_for_category_month(
        self, workspace_id: UUID, category_id: UUID, month: date
    ) -> MonthlyBudget | None:
        model = self._session.scalar(
            select(MonthlyBudgetModel).where(
                MonthlyBudgetModel.workspace_id == workspace_id,
                MonthlyBudgetModel.category_id == category_id,
                MonthlyBudgetModel.month == month,
            )
        )
        return _monthly_budget_entity(model) if model is not None else None

    def list_for_month(
        self, workspace_id: UUID, month: date
    ) -> tuple[MonthlyBudget, ...]:
        models = self._session.scalars(
            select(MonthlyBudgetModel)
            .where(
                MonthlyBudgetModel.workspace_id == workspace_id,
                MonthlyBudgetModel.month == month,
            )
            .order_by(MonthlyBudgetModel.category_id)
        ).all()
        return tuple(_monthly_budget_entity(model) for model in models)


class SqlAlchemyJournalEntryRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def earliest_effective_date(
        self, workspace_id: UUID, *, date_to: date
    ) -> date | None:
        return self._session.scalar(
            select(func.min(JournalEntryModel.effective_date)).where(
                JournalEntryModel.workspace_id == workspace_id,
                JournalEntryModel.effective_date <= date_to,
            )
        )

    def add(self, entry: JournalEntry) -> None:
        self._session.add(
            JournalEntryModel(
                id=entry.id,
                workspace_id=entry.workspace_id,
                reversal_of_id=entry.reversal_of_id,
                opening_account_id=entry.opening_account_id,
                refund_of_id=entry.refund_of_id,
                effective_date=entry.effective_date,
                description=entry.description,
                created_at=entry.created_at,
                idempotency_key=entry.idempotency_key,
                request_fingerprint=entry.request_fingerprint,
            )
        )
        self._session.flush()
        self._session.add_all(
            [
                PostingModel(
                    id=posting.id,
                    workspace_id=posting.workspace_id,
                    journal_entry_id=posting.journal_entry_id,
                    account_id=posting.account_id,
                    category_id=posting.category_id,
                    currency_id=posting.currency_id,
                    amount=posting.amount,
                    created_at=posting.created_at,
                )
                for posting in entry.postings
            ]
        )

    def get(self, workspace_id: UUID, entry_id: UUID) -> JournalEntry:
        model = self._session.scalar(
            select(JournalEntryModel).where(
                JournalEntryModel.workspace_id == workspace_id,
                JournalEntryModel.id == entry_id,
            )
        )
        if model is None:
            raise NotFoundError("Journal entry was not found in this workspace.")
        posting_models = self._session.scalars(
            select(PostingModel)
            .where(
                PostingModel.workspace_id == workspace_id,
                PostingModel.journal_entry_id == entry_id,
            )
            .order_by(PostingModel.id)
        ).all()
        postings = tuple(_posting_entity(row) for row in posting_models)
        return JournalEntry(
            id=model.id,
            workspace_id=model.workspace_id,
            effective_date=model.effective_date,
            description=model.description,
            postings=postings,
            reversal_of_id=model.reversal_of_id,
            opening_account_id=model.opening_account_id,
            refund_of_id=model.refund_of_id,
            idempotency_key=model.idempotency_key,
            request_fingerprint=model.request_fingerprint,
            created_at=model.created_at,
        )

    def get_by_idempotency_key(
        self, workspace_id: UUID, idempotency_key: UUID
    ) -> JournalEntry | None:
        model = self._session.scalar(
            select(JournalEntryModel).where(
                JournalEntryModel.workspace_id == workspace_id,
                JournalEntryModel.idempotency_key == idempotency_key,
            )
        )
        if model is None:
            return None
        return self.get(workspace_id, model.id)

    def find_reconciliation_candidates(
        self,
        workspace_id: UUID,
        account_id: UUID,
        amount: Decimal,
        *,
        date_from: date,
        date_to: date,
    ) -> tuple[JournalEntry, ...]:
        reversal = aliased(JournalEntryModel)
        entry_ids = self._session.scalars(
            select(JournalEntryModel.id)
            .join(
                PostingModel,
                and_(
                    PostingModel.workspace_id == JournalEntryModel.workspace_id,
                    PostingModel.journal_entry_id == JournalEntryModel.id,
                ),
            )
            .where(
                JournalEntryModel.workspace_id == workspace_id,
                JournalEntryModel.reversal_of_id.is_(None),
                JournalEntryModel.opening_account_id.is_(None),
                JournalEntryModel.effective_date.between(date_from, date_to),
                PostingModel.account_id == account_id,
                PostingModel.amount == amount,
                ~exists(
                    select(reversal.id).where(
                        reversal.workspace_id == JournalEntryModel.workspace_id,
                        reversal.reversal_of_id == JournalEntryModel.id,
                    )
                ),
            )
            .order_by(JournalEntryModel.effective_date, JournalEntryModel.id)
        ).all()
        return tuple(self.get(workspace_id, entry_id) for entry_id in entry_ids)

    def refunded_amount(self, workspace_id: UUID, entry_id: UUID) -> Decimal:
        refund = aliased(JournalEntryModel)
        amount = self._session.scalar(
            select(func.coalesce(func.sum(-PostingModel.amount), 0))
            .join(
                JournalEntryModel,
                and_(
                    JournalEntryModel.workspace_id == PostingModel.workspace_id,
                    JournalEntryModel.id == PostingModel.journal_entry_id,
                ),
            )
            .join(
                AccountModel,
                and_(
                    AccountModel.workspace_id == PostingModel.workspace_id,
                    AccountModel.id == PostingModel.account_id,
                ),
            )
            .where(
                JournalEntryModel.workspace_id == workspace_id,
                AccountModel.account_type == AccountType.EXPENSE.value,
                or_(
                    JournalEntryModel.refund_of_id == entry_id,
                    JournalEntryModel.reversal_of_id.in_(
                        select(refund.id).where(
                            refund.workspace_id == workspace_id,
                            refund.refund_of_id == entry_id,
                        )
                    ),
                ),
            )
        )
        return Decimal(str(amount))

    def has_reversal(self, workspace_id: UUID, entry_id: UUID) -> bool:
        return (
            self._session.scalar(
                select(JournalEntryModel.id)
                .where(
                    JournalEntryModel.workspace_id == workspace_id,
                    JournalEntryModel.reversal_of_id == entry_id,
                )
                .limit(1)
            )
            is not None
        )

    def reversed_entry_ids(
        self, workspace_id: UUID, entry_ids: tuple[UUID, ...]
    ) -> frozenset[UUID]:
        if not entry_ids:
            return frozenset()
        statement = select(JournalEntryModel.reversal_of_id).where(
            JournalEntryModel.workspace_id == workspace_id,
            JournalEntryModel.reversal_of_id.in_(entry_ids),
        )
        reversed_ids: set[UUID] = set()
        for reversed_id in self._session.scalars(statement).all():
            if reversed_id is not None:
                reversed_ids.add(reversed_id)
        return frozenset(reversed_ids)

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
    ) -> tuple[JournalEntry, ...]:
        statement = select(JournalEntryModel).where(
            JournalEntryModel.workspace_id == workspace_id
        )
        if date_from is not None:
            statement = statement.where(JournalEntryModel.effective_date >= date_from)
        if date_to is not None:
            statement = statement.where(JournalEntryModel.effective_date <= date_to)
        if account_id is not None:
            statement = statement.where(
                exists(
                    select(PostingModel.id).where(
                        PostingModel.workspace_id == workspace_id,
                        PostingModel.journal_entry_id == JournalEntryModel.id,
                        PostingModel.account_id == account_id,
                    )
                )
            )
        if category_id is not None:
            statement = statement.where(
                exists(
                    select(PostingModel.id).where(
                        PostingModel.workspace_id == workspace_id,
                        PostingModel.journal_entry_id == JournalEntryModel.id,
                        PostingModel.category_id == category_id,
                    )
                )
            )
        has_income_posting = _entry_has_posting_type(
            workspace_id,
            AccountType.INCOME,
        )
        has_expense_posting = _entry_has_posting_type(
            workspace_id,
            AccountType.EXPENSE,
        )
        if entry_type == "income":
            statement = statement.where(
                JournalEntryModel.reversal_of_id.is_(None),
                JournalEntryModel.opening_account_id.is_(None),
                has_income_posting,
            )
        elif entry_type == "expense":
            statement = statement.where(
                JournalEntryModel.reversal_of_id.is_(None),
                JournalEntryModel.opening_account_id.is_(None),
                has_expense_posting,
            )
        elif entry_type == "transfer":
            statement = statement.where(
                JournalEntryModel.opening_account_id.is_(None),
                JournalEntryModel.reversal_of_id.is_(None),
                ~has_income_posting,
                ~has_expense_posting,
            )
        elif entry_type == "opening_balance":
            statement = statement.where(
                JournalEntryModel.opening_account_id.is_not(None)
            )
        elif entry_type == "reversal":
            statement = statement.where(JournalEntryModel.reversal_of_id.is_not(None))
        models = self._session.scalars(
            statement.order_by(
                JournalEntryModel.effective_date.desc(),
                JournalEntryModel.id.desc(),
            )
            .limit(limit)
            .offset(offset)
        ).all()
        return tuple(self.get(workspace_id, model.id) for model in models)


def _entry_has_posting_type(workspace_id: UUID, account_type: AccountType):
    posting = aliased(PostingModel)
    account = aliased(AccountModel)
    return exists(
        select(posting.id)
        .join(
            account,
            (account.workspace_id == posting.workspace_id)
            & (account.id == posting.account_id),
        )
        .where(
            posting.workspace_id == workspace_id,
            posting.journal_entry_id == JournalEntryModel.id,
            account.account_type == account_type.value,
        )
    )


class SqlAlchemyPostingRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def account_balance(
        self,
        workspace_id: UUID,
        account_id: UUID,
        effective_date: date | None = None,
    ) -> Decimal:
        statement = (
            select(func.coalesce(func.sum(PostingModel.amount), Decimal("0")))
            .join(
                JournalEntryModel,
                (JournalEntryModel.workspace_id == PostingModel.workspace_id)
                & (JournalEntryModel.id == PostingModel.journal_entry_id),
            )
            .where(
                PostingModel.workspace_id == workspace_id,
                PostingModel.account_id == account_id,
            )
        )
        if effective_date is not None:
            statement = statement.where(
                JournalEntryModel.effective_date <= effective_date
            )
        return cast(Decimal, self._session.scalar(statement))

    def account_balances(
        self, workspace_id: UUID
    ) -> tuple[tuple[UUID, AccountType, Decimal], ...]:
        statement = (
            select(
                AccountModel.id,
                AccountModel.account_type,
                func.coalesce(func.sum(PostingModel.amount), Decimal("0")),
            )
            .outerjoin(
                PostingModel,
                (PostingModel.workspace_id == AccountModel.workspace_id)
                & (PostingModel.account_id == AccountModel.id),
            )
            .where(
                AccountModel.workspace_id == workspace_id,
                AccountModel.is_internal.is_(False),
            )
            .group_by(AccountModel.id, AccountModel.account_type)
            .order_by(AccountModel.created_at, AccountModel.id)
        )
        return tuple(
            (account_id, AccountType(account_type), Decimal(str(balance)))
            for account_id, account_type, balance in self._session.execute(statement)
        )

    def summary(
        self,
        workspace_id: UUID,
        *,
        date_from: date | None,
        date_to: date | None,
    ) -> tuple[int, Decimal, Decimal, Decimal]:
        entry_statement = select(func.count(JournalEntryModel.id)).where(
            JournalEntryModel.workspace_id == workspace_id
        )
        if date_from is not None:
            entry_statement = entry_statement.where(
                JournalEntryModel.effective_date >= date_from
            )
        if date_to is not None:
            entry_statement = entry_statement.where(
                JournalEntryModel.effective_date <= date_to
            )
        entry_count = int(self._session.scalar(entry_statement) or 0)

        posting_statement = (
            select(
                AccountModel.account_type,
                func.coalesce(func.sum(PostingModel.amount), Decimal("0")),
            )
            .join(
                AccountModel,
                (AccountModel.workspace_id == PostingModel.workspace_id)
                & (AccountModel.id == PostingModel.account_id),
            )
            .join(
                JournalEntryModel,
                (JournalEntryModel.workspace_id == PostingModel.workspace_id)
                & (JournalEntryModel.id == PostingModel.journal_entry_id),
            )
            .where(PostingModel.workspace_id == workspace_id)
            .group_by(AccountModel.account_type)
        )
        if date_from is not None:
            posting_statement = posting_statement.where(
                JournalEntryModel.effective_date >= date_from
            )
        if date_to is not None:
            posting_statement = posting_statement.where(
                JournalEntryModel.effective_date <= date_to
            )
        totals = {
            account_type: Decimal(str(amount))
            for account_type, amount in self._session.execute(posting_statement)
        }
        income = abs(totals.get("income", Decimal("0")))
        expense = totals.get("expense", Decimal("0"))
        net = income - expense
        return entry_count, income, expense, net

    def dashboard_activity(
        self, workspace_id: UUID, *, date_from: date, date_to: date
    ) -> tuple[ActivityAggregate, ...]:
        month = func.date_trunc("month", JournalEntryModel.effective_date).cast(Date)
        statement = (
            select(
                month,
                AccountModel.account_type,
                PostingModel.category_id,
                CategoryModel.name,
                func.sum(PostingModel.amount),
            )
            .join(
                JournalEntryModel,
                (JournalEntryModel.workspace_id == PostingModel.workspace_id)
                & (JournalEntryModel.id == PostingModel.journal_entry_id),
            )
            .join(
                AccountModel,
                (AccountModel.workspace_id == PostingModel.workspace_id)
                & (AccountModel.id == PostingModel.account_id),
            )
            .outerjoin(
                CategoryModel,
                (CategoryModel.workspace_id == PostingModel.workspace_id)
                & (CategoryModel.id == PostingModel.category_id),
            )
            .where(
                PostingModel.workspace_id == workspace_id,
                JournalEntryModel.effective_date >= date_from,
                JournalEntryModel.effective_date <= date_to,
                JournalEntryModel.opening_account_id.is_(None),
                AccountModel.account_type.in_(
                    (AccountType.INCOME.value, AccountType.EXPENSE.value)
                ),
            )
            .group_by(
                month,
                AccountModel.account_type,
                PostingModel.category_id,
                CategoryModel.name,
            )
            .order_by(month, AccountModel.account_type, CategoryModel.name)
        )
        rows = self._session.execute(statement)
        return tuple(
            ActivityAggregate(
                month=month_date,
                account_type=AccountType(account_type),
                amount=Decimal(str(amount)),
                category_id=category_id,
                category_name=category_name,
            )
            for month_date, account_type, category_id, category_name, amount in rows
        )

    def dashboard_balance_history(
        self, workspace_id: UUID, *, date_from: date, date_to: date
    ) -> tuple[BalanceHistoryAggregate, ...]:
        account_types = (AccountType.ASSET.value, AccountType.LIABILITY.value)
        entry_join = (PostingModel.workspace_id == JournalEntryModel.workspace_id) & (
            PostingModel.journal_entry_id == JournalEntryModel.id
        )
        account_join = (AccountModel.workspace_id == PostingModel.workspace_id) & (
            AccountModel.id == PostingModel.account_id
        )
        prior_statement = (
            select(AccountModel.account_type, func.sum(PostingModel.amount))
            .join(JournalEntryModel, entry_join)
            .join(AccountModel, account_join)
            .where(
                PostingModel.workspace_id == workspace_id,
                JournalEntryModel.effective_date < date_from,
                AccountModel.account_type.in_(account_types),
            )
            .group_by(AccountModel.account_type)
        )
        historical = [
            BalanceHistoryAggregate(
                month=None,
                account_type=AccountType(account_type),
                amount=Decimal(str(amount)),
            )
            for account_type, amount in self._session.execute(prior_statement)
        ]

        month = func.date_trunc("month", JournalEntryModel.effective_date).cast(Date)
        monthly_statement = (
            select(month, AccountModel.account_type, func.sum(PostingModel.amount))
            .join(JournalEntryModel, entry_join)
            .join(AccountModel, account_join)
            .where(
                PostingModel.workspace_id == workspace_id,
                JournalEntryModel.effective_date >= date_from,
                JournalEntryModel.effective_date <= date_to,
                AccountModel.account_type.in_(account_types),
            )
            .group_by(month, AccountModel.account_type)
            .order_by(month, AccountModel.account_type)
        )
        historical.extend(
            BalanceHistoryAggregate(
                month=month_date,
                account_type=AccountType(account_type),
                amount=Decimal(str(amount)),
            )
            for month_date, account_type, amount in self._session.execute(
                monthly_statement
            )
        )
        return tuple(historical)

    def dashboard_account_balances(
        self, workspace_id: UUID, *, effective_date: date
    ) -> tuple[AccountBalanceAggregate, ...]:
        balance_rows = (
            select(
                PostingModel.workspace_id.label("workspace_id"),
                PostingModel.account_id.label("account_id"),
                func.sum(PostingModel.amount).label("balance"),
            )
            .join(
                JournalEntryModel,
                (JournalEntryModel.workspace_id == PostingModel.workspace_id)
                & (JournalEntryModel.id == PostingModel.journal_entry_id),
            )
            .where(
                PostingModel.workspace_id == workspace_id,
                JournalEntryModel.effective_date <= effective_date,
            )
            .group_by(PostingModel.workspace_id, PostingModel.account_id)
            .subquery()
        )
        statement = (
            select(
                AccountModel.id,
                AccountModel.name,
                AccountModel.account_type,
                func.coalesce(balance_rows.c.balance, Decimal("0")),
            )
            .outerjoin(
                balance_rows,
                (balance_rows.c.workspace_id == AccountModel.workspace_id)
                & (balance_rows.c.account_id == AccountModel.id),
            )
            .where(
                AccountModel.workspace_id == workspace_id,
                AccountModel.is_internal.is_(False),
                AccountModel.account_type.in_(
                    (AccountType.ASSET.value, AccountType.LIABILITY.value)
                ),
            )
            .order_by(AccountModel.created_at, AccountModel.id)
        )
        return tuple(
            AccountBalanceAggregate(
                account_id=account_id,
                name=name,
                account_type=AccountType(account_type),
                amount=Decimal(str(amount)),
            )
            for account_id, name, account_type, amount in self._session.execute(
                statement
            )
        )


class SqlAlchemyUnitOfWork:
    def __init__(self, session_factory: sessionmaker[Session]) -> None:
        self._session_factory = session_factory
        self._session: Session | None = None
        self._transaction: SessionTransaction | None = None
        self.workspaces: WorkspaceRepository
        self.currencies: CurrencyRepository
        self.accounts: AccountRepository
        self.categories: CategoryRepository
        self.budgets: MonthlyBudgetRepository
        self.journal_entries: JournalEntryRepository
        self.postings: PostingRepository
        self.bank_imports: BankImportRepository

    def __enter__(self) -> "SqlAlchemyUnitOfWork":
        session = self._session_factory()
        transaction = session.begin()
        self._session = session
        self._transaction = transaction
        transaction.__enter__()
        self.workspaces = SqlAlchemyWorkspaceRepository(session)
        self.currencies = SqlAlchemyCurrencyRepository(session)
        self.accounts = SqlAlchemyAccountRepository(session)
        self.categories = SqlAlchemyCategoryRepository(session)
        self.budgets = SqlAlchemyMonthlyBudgetRepository(session)
        self.journal_entries = SqlAlchemyJournalEntryRepository(session)
        self.postings = SqlAlchemyPostingRepository(session)
        self.bank_imports = SqlAlchemyBankImportRepository(session)
        return self

    def __exit__(self, exc_type, exc_value, traceback) -> bool | None:
        if self._transaction is None:
            return None
        try:
            if isinstance(exc_value, IntegrityError):
                self._transaction.__exit__(exc_type, exc_value, traceback)
                self._raise_integrity_error(exc_value)
            try:
                return self._transaction.__exit__(exc_type, exc_value, traceback)
            except IntegrityError as error:
                self._raise_integrity_error(error)
        finally:
            if self._session is not None:
                self._session.close()

    @staticmethod
    def _raise_integrity_error(error: IntegrityError) -> None:
        constraint_name = getattr(
            getattr(error.orig, "diag", None), "constraint_name", None
        )
        if constraint_name == "uq_pf_entries_single_reversal":
            raise ConflictError("Journal entry has already been reversed.") from error
        raise PersistenceError(
            "Database constraints rejected the ledger transaction."
        ) from error


def _currency_entity(model: CurrencyModel) -> Currency:
    return Currency(
        id=model.id,
        code=model.code,
        name=model.name,
        minor_unit=model.minor_unit,
        enabled=model.enabled,
    )


def _account_entity(model: AccountModel) -> Account:
    return Account(
        id=model.id,
        workspace_id=model.workspace_id,
        name=model.name,
        account_type=AccountType(model.account_type),
        account_subtype=(
            AccountSubtype(model.account_subtype)
            if model.account_subtype is not None
            else None
        ),
        institution=model.institution,
        currency_id=model.currency_id,
        is_internal=model.is_internal,
        archived_at=model.archived_at,
        created_at=model.created_at,
        updated_at=model.updated_at,
    )


def _category_entity(model: CategoryModel) -> Category:
    return Category(
        id=model.id,
        workspace_id=model.workspace_id,
        name=model.name,
        kind=CategoryKind(model.kind),
        archived_at=model.archived_at,
        created_at=model.created_at,
        updated_at=model.updated_at,
    )


def _monthly_budget_entity(model: MonthlyBudgetModel) -> MonthlyBudget:
    return MonthlyBudget(
        id=model.id,
        workspace_id=model.workspace_id,
        category_id=model.category_id,
        month=model.month,
        amount=model.amount,
    )


def _posting_entity(model: PostingModel) -> Posting:
    return Posting(
        id=model.id,
        workspace_id=model.workspace_id,
        journal_entry_id=model.journal_entry_id,
        account_id=model.account_id,
        category_id=model.category_id,
        currency_id=model.currency_id,
        amount=model.amount,
        created_at=model.created_at,
    )
