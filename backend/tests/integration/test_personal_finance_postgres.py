import os
from collections.abc import Iterator
from datetime import date
from decimal import Decimal
from pathlib import Path
from uuid import UUID, uuid4

import pytest
from alembic.config import Config
from sqlalchemy import create_engine, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from alembic import command
from app.modules.personal_finance.application.bank_import import BankImportService
from app.modules.personal_finance.application.services import (
    PersonalFinanceService,
    PostingCommand,
)
from app.modules.personal_finance.domain.bank_import import (
    BankImportProfile,
    ImportMatchKind,
    ImportOperation,
    ImportResolution,
    ImportRowStatus,
)
from app.modules.personal_finance.domain.entities import Account, Workspace
from app.modules.personal_finance.domain.enums import (
    AccountSubtype,
    AccountType,
    CategoryKind,
)
from app.modules.personal_finance.domain.exceptions import (
    AccountArchivedError,
    AmountError,
    ConflictError,
    NotFoundError,
    UnbalancedEntryError,
)
from app.modules.personal_finance.infrastructure.models import (
    AccountModel,
    BankImportEntryLinkModel,
    CategoryModel,
    CurrencyModel,
    JournalEntryModel,
    PostingModel,
)
from app.modules.personal_finance.infrastructure.repositories import (
    SqlAlchemyUnitOfWork,
)


@pytest.fixture(scope="session")
def finance_session_factory() -> Iterator[sessionmaker[Session]]:
    database_url = os.getenv("FINANCELAB_TEST_DATABASE_URL")
    if not database_url:
        pytest.skip(
            "Set FINANCELAB_TEST_DATABASE_URL to run PostgreSQL integration tests."
        )
    admin_engine = create_engine(database_url, pool_pre_ping=True)
    schema = f"test_pf_{uuid4().hex}"
    test_engine = None
    schema_created = False
    try:
        with admin_engine.begin() as connection:
            connection.execute(text(f'CREATE SCHEMA "{schema}"'))
        schema_created = True
        test_engine = create_engine(
            database_url,
            pool_pre_ping=True,
            connect_args={"options": f"-csearch_path={schema}"},
        )
        with test_engine.connect() as connection:
            alembic_config = Config(str(Path(__file__).parents[2] / "alembic.ini"))
            alembic_config.attributes["connection"] = connection
            command.upgrade(alembic_config, "head")
            command.check(alembic_config)
            command.downgrade(alembic_config, "20261130_0001")
            command.upgrade(alembic_config, "head")
            command.check(alembic_config)
        factory = sessionmaker(
            bind=test_engine, autoflush=False, expire_on_commit=False
        )
        yield factory
    finally:
        if test_engine is not None:
            test_engine.dispose()
        if schema_created:
            with admin_engine.begin() as connection:
                connection.execute(text(f'DROP SCHEMA "{schema}" CASCADE'))
        admin_engine.dispose()


@pytest.fixture(scope="session")
def finance_service(
    finance_session_factory: sessionmaker[Session],
) -> PersonalFinanceService:
    return PersonalFinanceService(lambda: SqlAlchemyUnitOfWork(finance_session_factory))


@pytest.fixture(scope="session")
def bank_import_service(
    finance_session_factory: sessionmaker[Session],
) -> BankImportService:
    return BankImportService(lambda: SqlAlchemyUnitOfWork(finance_session_factory))


def create_workspace_and_account(
    service: PersonalFinanceService,
    *,
    name: str,
    account_type: AccountType,
    subtype: AccountSubtype | None = None,
    institution: str | None = None,
) -> tuple[Workspace, Account]:
    workspace = service.create_workspace(name)
    account = service.create_account(
        workspace_id=workspace.id,
        name=f"{name} account",
        account_type=account_type,
        account_subtype=subtype,
        institution=institution,
    )
    return workspace, account


def test_persists_income_expense_transfer_and_derived_balances(
    finance_service: PersonalFinanceService,
) -> None:
    service = finance_service
    workspace = service.create_workspace("Income expense transfer test")
    bank = service.create_account(
        workspace_id=workspace.id,
        name="Main account",
        account_type=AccountType.ASSET,
        account_subtype=AccountSubtype.CHECKING,
        institution="Example Bank",
    )
    savings = service.create_account(
        workspace_id=workspace.id,
        name="Savings",
        account_type=AccountType.ASSET,
        account_subtype=AccountSubtype.SAVINGS,
    )
    income_category = service.create_category(
        workspace_id=workspace.id,
        name="Employment",
        kind=CategoryKind.INCOME,
    )
    expense_category = service.create_category(
        workspace_id=workspace.id,
        name="Home",
        kind=CategoryKind.EXPENSE,
    )

    income_entry = service.record_income(
        workspace_id=workspace.id,
        idempotency_key=uuid4(),
        effective_date=date(2026, 2, 1),
        description="Pay",
        receiving_account_id=bank.id,
        amount=Decimal("3000.00"),
        category_id=income_category.id,
    )
    service.record_expense(
        workspace_id=workspace.id,
        idempotency_key=uuid4(),
        effective_date=date(2026, 2, 2),
        description="Electricity",
        funding_account_id=bank.id,
        amount=Decimal("120.25"),
        category_id=expense_category.id,
    )
    summary_before_transfer = service.financial_summary(workspace_id=workspace.id)
    service.transfer(
        workspace_id=workspace.id,
        idempotency_key=uuid4(),
        effective_date=date(2026, 2, 3),
        description="Savings transfer",
        source_account_id=bank.id,
        destination_account_id=savings.id,
        amount=Decimal("500.00"),
    )

    assert service.get_account_balance(
        workspace_id=workspace.id, account_id=bank.id
    ) == Decimal("2379.75")
    assert service.get_account_balance(
        workspace_id=workspace.id,
        account_id=bank.id,
        effective_date=date(2026, 2, 1),
    ) == Decimal("3000.00")
    internal_income_id = next(
        posting.account_id
        for posting in income_entry.postings
        if posting.account_id != bank.id
    )
    assert service.get_account_balance(
        workspace_id=workspace.id, account_id=internal_income_id
    ) == Decimal("-3000.00")
    summary_after_transfer = service.financial_summary(workspace_id=workspace.id)
    assert summary_after_transfer[0] == summary_before_transfer[0] + 1
    assert summary_after_transfer[1:] == summary_before_transfer[1:]
    assert {
        account.id for account in service.list_accounts(workspace_id=workspace.id)
    } == {bank.id, savings.id}


def test_workspace_provisions_hidden_counter_accounts_once(
    finance_service: PersonalFinanceService,
    finance_session_factory: sessionmaker[Session],
) -> None:
    service = finance_service
    workspace = service.create_workspace("Managed accounts test")
    assert service.list_accounts(workspace_id=workspace.id) == ()

    bank = service.create_account(
        workspace_id=workspace.id,
        name="Bank",
        account_type=AccountType.ASSET,
    )
    assert service.list_accounts(workspace_id=workspace.id) == (bank,)

    income_key = uuid4()
    income = service.record_income(
        workspace_id=workspace.id,
        idempotency_key=income_key,
        effective_date=date(2026, 2, 1),
        description="Income",
        receiving_account_id=bank.id,
        amount=Decimal("10.00"),
    )
    assert (
        service.record_income(
            workspace_id=workspace.id,
            idempotency_key=income_key,
            effective_date=date(2026, 2, 1),
            description="Income",
            receiving_account_id=bank.id,
            amount=Decimal("10.00"),
        ).id
        == income.id
    )
    expense = service.record_expense(
        workspace_id=workspace.id,
        idempotency_key=uuid4(),
        effective_date=date(2026, 2, 2),
        description="Expense",
        funding_account_id=bank.id,
        amount=Decimal("3.00"),
    )

    income_counter = next(
        posting.account_id
        for posting in income.postings
        if posting.account_id != bank.id
    )
    expense_counter = next(
        posting.account_id
        for posting in expense.postings
        if posting.account_id != bank.id
    )
    with finance_session_factory() as session:
        accounts = session.scalars(
            select(AccountModel).where(
                AccountModel.workspace_id == workspace.id,
                AccountModel.is_internal.is_(True),
            )
        ).all()
        assert {account.account_type for account in accounts} == {
            "income",
            "expense",
            "equity",
        }
        assert len(accounts) == 3
        assert {income_counter, expense_counter}.issubset(
            {account.id for account in accounts}
        )
        assert len({account.id for account in accounts}) == 3

    visible_accounts = service.list_accounts(workspace_id=workspace.id)
    assert visible_accounts == (bank,)
    visible_balance_ids = {
        account_id
        for account_id, _, _ in service.account_balance_summary(
            workspace_id=workspace.id
        )[-1]
    }
    assert visible_balance_ids == {bank.id}


def test_financial_operation_replays_by_idempotency_key(
    finance_service: PersonalFinanceService,
) -> None:
    service = finance_service
    workspace = service.create_workspace("Idempotency test")
    bank = service.create_account(
        workspace_id=workspace.id,
        name="Bank",
        account_type=AccountType.ASSET,
    )
    key = uuid4()
    command = {
        "workspace_id": workspace.id,
        "idempotency_key": key,
        "effective_date": date(2026, 2, 1),
        "description": "Same income command",
        "receiving_account_id": bank.id,
        "amount": Decimal("20.00"),
    }

    original = service.record_income(**command)
    replay = service.record_income(**{**command, "amount": Decimal("20.0")})

    assert replay.id == original.id
    assert service.get_account_balance(
        workspace_id=workspace.id, account_id=bank.id
    ) == Decimal("20.00")
    with pytest.raises(ConflictError):
        service.record_income(**{**command, "amount": Decimal("21.00")})


def test_opening_balances_use_equity_counter_account(
    finance_service: PersonalFinanceService,
    finance_session_factory: sessionmaker[Session],
) -> None:
    service = finance_service
    workspace = service.create_workspace("Opening balances test")
    bank = service.create_account(
        workspace_id=workspace.id,
        name="Cash",
        account_type=AccountType.ASSET,
    )
    loan = service.create_account(
        workspace_id=workspace.id,
        name="Loan",
        account_type=AccountType.LIABILITY,
    )

    opening_key = uuid4()
    asset_command = {
        "workspace_id": workspace.id,
        "idempotency_key": opening_key,
        "account_id": bank.id,
        "effective_date": date(2026, 1, 1),
        "amount": Decimal("1000.00"),
    }
    asset_entry = service.record_opening_balance(**asset_command)
    assert service.record_opening_balance(**asset_command).id == asset_entry.id
    with pytest.raises(ConflictError):
        service.record_opening_balance(**{**asset_command, "idempotency_key": uuid4()})
    opening_equity_id = next(
        line.account_id for line in asset_entry.postings if line.account_id != bank.id
    )
    with pytest.raises(IntegrityError):
        with finance_session_factory.begin() as session:
            bank_model = session.get(AccountModel, bank.id)
            equity_model = session.get(AccountModel, opening_equity_id)
            assert bank_model is not None and equity_model is not None
            duplicate_id = uuid4()
            session.add(
                JournalEntryModel(
                    id=duplicate_id,
                    workspace_id=workspace.id,
                    opening_account_id=bank.id,
                    effective_date=date(2026, 1, 1),
                    description="Direct duplicate opening balance",
                )
            )
            session.flush()
            session.add_all(
                [
                    PostingModel(
                        id=uuid4(),
                        workspace_id=workspace.id,
                        journal_entry_id=duplicate_id,
                        account_id=bank.id,
                        currency_id=bank_model.currency_id,
                        amount=Decimal("10.00"),
                    ),
                    PostingModel(
                        id=uuid4(),
                        workspace_id=workspace.id,
                        journal_entry_id=duplicate_id,
                        account_id=opening_equity_id,
                        currency_id=equity_model.currency_id,
                        amount=Decimal("-10.00"),
                    ),
                ]
            )

    liability_entry = service.record_opening_balance(
        workspace_id=workspace.id,
        idempotency_key=uuid4(),
        account_id=loan.id,
        effective_date=date(2026, 1, 1),
        amount=Decimal("300.00"),
    )

    assert [posting.amount for posting in asset_entry.postings] == [
        Decimal("1000.00"),
        Decimal("-1000.00"),
    ]
    assert [posting.amount for posting in liability_entry.postings] == [
        Decimal("-300.00"),
        Decimal("300.00"),
    ]
    assert service.get_account_balance(
        workspace_id=workspace.id, account_id=loan.id
    ) == Decimal("-300.00")
    service.reverse_entry(
        workspace_id=workspace.id,
        idempotency_key=uuid4(),
        entry_id=asset_entry.id,
        effective_date=date(2026, 1, 2),
        description="Correct opening balance",
    )
    replacement = service.record_opening_balance(
        workspace_id=workspace.id,
        idempotency_key=uuid4(),
        account_id=bank.id,
        effective_date=date(2026, 1, 2),
        amount=Decimal("1100.00"),
    )
    assert replacement.reversal_of_id is None
    assert service.get_account_balance(
        workspace_id=workspace.id, account_id=bank.id
    ) == Decimal("1100.00")


def test_reversal_is_a_new_entry_and_cannot_be_repeated(
    finance_service: PersonalFinanceService,
) -> None:
    service = finance_service
    workspace = service.create_workspace("Reversal test")
    bank = service.create_account(
        workspace_id=workspace.id,
        name="Bank",
        account_type=AccountType.ASSET,
    )
    expense = service.create_account(
        workspace_id=workspace.id,
        name="Food",
        account_type=AccountType.EXPENSE,
    )
    original = service.record_journal_entry(
        workspace_id=workspace.id,
        idempotency_key=uuid4(),
        effective_date=date(2026, 3, 1),
        description="Incorrect expense",
        postings=(
            PostingCommand(expense.id, Decimal("42.00")),
            PostingCommand(bank.id, Decimal("-42.00")),
        ),
    )
    service.archive_account(workspace_id=workspace.id, account_id=bank.id)
    service.archive_account(workspace_id=workspace.id, account_id=expense.id)

    reversal = service.reverse_entry(
        workspace_id=workspace.id,
        idempotency_key=uuid4(),
        entry_id=original.id,
        effective_date=date(2026, 3, 2),
        description="Correction",
    )

    assert reversal.reversal_of_id == original.id
    assert service.get_account_balance(
        workspace_id=workspace.id, account_id=bank.id
    ) == Decimal("0")
    with pytest.raises(ConflictError):
        service.reverse_entry(
            workspace_id=workspace.id,
            idempotency_key=uuid4(),
            entry_id=original.id,
            effective_date=date(2026, 3, 3),
            description="Duplicate correction",
        )


def test_reversal_preserves_archived_category_and_exact_lines(
    finance_service: PersonalFinanceService,
    finance_session_factory: sessionmaker[Session],
) -> None:
    service = finance_service
    workspace = service.create_workspace("Archived category reversal")
    bank = service.create_account(
        workspace_id=workspace.id,
        name="Bank",
        account_type=AccountType.ASSET,
    )
    category = service.create_category(
        workspace_id=workspace.id,
        name="Home",
        kind=CategoryKind.EXPENSE,
    )
    original = service.record_expense(
        workspace_id=workspace.id,
        idempotency_key=uuid4(),
        effective_date=date(2026, 3, 1),
        description="Classified expense",
        funding_account_id=bank.id,
        amount=Decimal("15.00"),
        category_id=category.id,
    )
    with finance_session_factory.begin() as session:
        category_model = session.get(CategoryModel, category.id)
        assert category_model is not None
        category_model.archived_at = category_model.created_at

    reversal = service.reverse_entry(
        workspace_id=workspace.id,
        idempotency_key=uuid4(),
        entry_id=original.id,
        effective_date=date(2026, 3, 2),
        description="Reverse classified expense",
    )
    original_lines = {
        (line.account_id, line.currency_id, line.category_id): line.amount
        for line in original.postings
    }
    reversed_lines = {
        (line.account_id, line.currency_id, line.category_id): line.amount
        for line in reversal.postings
    }
    reversed_expense = next(
        line for line in reversal.postings if line.category_id == category.id
    )
    assert reversed_expense.category_id == category.id
    assert reversed_lines == {key: -amount for key, amount in original_lines.items()}


def test_postgres_rejects_non_exact_or_earlier_reversals(
    finance_service: PersonalFinanceService,
    finance_session_factory: sessionmaker[Session],
) -> None:
    service = finance_service
    workspace = service.create_workspace("Database reversal validation")
    bank = service.create_account(
        workspace_id=workspace.id,
        name="Bank",
        account_type=AccountType.ASSET,
    )
    expense = service.create_account(
        workspace_id=workspace.id,
        name="Expense",
        account_type=AccountType.EXPENSE,
    )
    category = service.create_category(
        workspace_id=workspace.id,
        name="Original category",
        kind=CategoryKind.EXPENSE,
    )
    other_category = service.create_category(
        workspace_id=workspace.id,
        name="Other category",
        kind=CategoryKind.EXPENSE,
    )
    original = service.record_journal_entry(
        workspace_id=workspace.id,
        idempotency_key=uuid4(),
        effective_date=date(2026, 3, 10),
        description="Original entry",
        postings=(
            PostingCommand(expense.id, Decimal("42.00"), category.id),
            PostingCommand(bank.id, Decimal("-42.00")),
        ),
    )

    def insert_direct_reversal(
        reversal_date: date, expense_amount: Decimal, category_id: UUID
    ) -> None:
        with finance_session_factory.begin() as session:
            bank_model = session.get(AccountModel, bank.id)
            expense_model = session.get(AccountModel, expense.id)
            assert bank_model is not None and expense_model is not None
            entry_id = uuid4()
            session.add(
                JournalEntryModel(
                    id=entry_id,
                    workspace_id=workspace.id,
                    reversal_of_id=original.id,
                    effective_date=reversal_date,
                    description="Direct reversal validation",
                )
            )
            session.flush()
            session.add_all(
                [
                    PostingModel(
                        id=uuid4(),
                        workspace_id=workspace.id,
                        journal_entry_id=entry_id,
                        account_id=expense.id,
                        currency_id=expense_model.currency_id,
                        amount=expense_amount,
                        category_id=category_id,
                    ),
                    PostingModel(
                        id=uuid4(),
                        workspace_id=workspace.id,
                        journal_entry_id=entry_id,
                        account_id=bank.id,
                        currency_id=bank_model.currency_id,
                        amount=-expense_amount,
                    ),
                ]
            )

    with pytest.raises(IntegrityError):
        insert_direct_reversal(date(2026, 3, 11), Decimal("-41.00"), category.id)
    with pytest.raises(IntegrityError):
        insert_direct_reversal(date(2026, 3, 9), Decimal("-42.00"), category.id)
    with pytest.raises(IntegrityError):
        insert_direct_reversal(date(2026, 3, 11), Decimal("-42.00"), other_category.id)


def test_account_type_and_currency_are_immutable_after_posting(
    finance_service: PersonalFinanceService,
    finance_session_factory: sessionmaker[Session],
) -> None:
    service = finance_service
    workspace = service.create_workspace("Immutable account identity")
    bank = service.create_account(
        workspace_id=workspace.id,
        name="Bank",
        account_type=AccountType.ASSET,
    )
    service.record_income(
        workspace_id=workspace.id,
        idempotency_key=uuid4(),
        effective_date=date(2026, 4, 1),
        description="Income",
        receiving_account_id=bank.id,
        amount=Decimal("5.00"),
    )

    with pytest.raises(IntegrityError):
        with finance_session_factory.begin() as session:
            account_model = session.get(AccountModel, bank.id)
            assert account_model is not None
            account_model.account_type = AccountType.LIABILITY.value

    with pytest.raises(IntegrityError):
        with finance_session_factory.begin() as session:
            currency_id = uuid4()
            session.add(
                CurrencyModel(
                    id=currency_id,
                    code="GBP",
                    name="Pound Sterling",
                    minor_unit=2,
                    enabled=False,
                )
            )
            session.flush()
            account_model = session.get(AccountModel, bank.id)
            assert account_model is not None
            account_model.currency_id = currency_id


def test_mortgage_subtype_is_persisted_as_a_liability(
    finance_service: PersonalFinanceService,
) -> None:
    workspace = finance_service.create_workspace("Mortgage subtype")
    mortgage = finance_service.create_account(
        workspace_id=workspace.id,
        name="Home mortgage",
        account_type=AccountType.LIABILITY,
        account_subtype=AccountSubtype.MORTGAGE,
    )
    assert mortgage.account_subtype == AccountSubtype.MORTGAGE


def test_rejects_unbalanced_commands_and_deferred_database_writes(
    finance_service: PersonalFinanceService,
    finance_session_factory: sessionmaker[Session],
) -> None:
    service = finance_service
    workspace, account = create_workspace_and_account(
        service,
        name="Unbalanced test",
        account_type=AccountType.ASSET,
    )
    expense = service.create_account(
        workspace_id=workspace.id,
        name="Expense",
        account_type=AccountType.EXPENSE,
    )

    with pytest.raises(UnbalancedEntryError):
        service.record_journal_entry(
            workspace_id=workspace.id,
            idempotency_key=uuid4(),
            effective_date=date(2026, 1, 1),
            description="Unbalanced",
            postings=(
                PostingCommand(account.id, Decimal("10.00")),
                PostingCommand(expense.id, Decimal("-9.00")),
            ),
        )

    with pytest.raises(IntegrityError):
        with finance_session_factory.begin() as session:
            account_model = session.get(AccountModel, account.id)
            assert account_model is not None
            currency_id = account_model.currency_id
            entry_id = uuid4()
            session.add(
                JournalEntryModel(
                    id=entry_id,
                    workspace_id=workspace.id,
                    effective_date=date(2026, 1, 1),
                    description="Database trigger test",
                )
            )
            session.flush()
            session.add_all(
                [
                    PostingModel(
                        id=uuid4(),
                        workspace_id=workspace.id,
                        journal_entry_id=entry_id,
                        account_id=account.id,
                        currency_id=currency_id,
                        amount=Decimal("10.00"),
                    ),
                    PostingModel(
                        id=uuid4(),
                        workspace_id=workspace.id,
                        journal_entry_id=entry_id,
                        account_id=expense.id,
                        currency_id=currency_id,
                        amount=Decimal("-9.00"),
                    ),
                ]
            )

    existing_entry = service.record_income(
        workspace_id=workspace.id,
        idempotency_key=uuid4(),
        effective_date=date(2026, 1, 2),
        description="Already committed entry",
        receiving_account_id=account.id,
        amount=Decimal("3.00"),
    )
    internal_income_id = next(
        posting.account_id
        for posting in existing_entry.postings
        if posting.account_id != account.id
    )
    with pytest.raises(IntegrityError):
        with finance_session_factory.begin() as session:
            account_model = session.get(AccountModel, account.id)
            assert account_model is not None
            currency_id = account_model.currency_id
            session.add_all(
                [
                    PostingModel(
                        id=uuid4(),
                        workspace_id=workspace.id,
                        journal_entry_id=existing_entry.id,
                        account_id=account.id,
                        currency_id=currency_id,
                        amount=Decimal("2.00"),
                    ),
                    PostingModel(
                        id=uuid4(),
                        workspace_id=workspace.id,
                        journal_entry_id=existing_entry.id,
                        account_id=internal_income_id,
                        currency_id=currency_id,
                        amount=Decimal("-2.00"),
                    ),
                ]
            )


def test_workspace_isolation_and_account_archival(
    finance_service: PersonalFinanceService,
    finance_session_factory: sessionmaker[Session],
) -> None:
    service = finance_service
    workspace_a, account_a = create_workspace_and_account(
        service,
        name="Workspace A",
        account_type=AccountType.ASSET,
    )
    workspace_b, account_b = create_workspace_and_account(
        service,
        name="Workspace B",
        account_type=AccountType.ASSET,
    )
    with pytest.raises(NotFoundError):
        service.transfer(
            workspace_id=workspace_a.id,
            idempotency_key=uuid4(),
            effective_date=date(2026, 1, 1),
            description="Cross-workspace transfer",
            source_account_id=account_a.id,
            destination_account_id=account_b.id,
            amount=Decimal("1.00"),
        )

    entry_b = service.record_income(
        workspace_id=workspace_b.id,
        idempotency_key=uuid4(),
        effective_date=date(2026, 1, 1),
        description="Workspace B income",
        receiving_account_id=account_b.id,
        amount=Decimal("1.00"),
    )
    entry_a = service.record_income(
        workspace_id=workspace_a.id,
        idempotency_key=uuid4(),
        effective_date=date(2026, 1, 1),
        description="Workspace A income",
        receiving_account_id=account_a.id,
        amount=Decimal("1.00"),
    )
    internal_income_a_id = next(
        posting.account_id
        for posting in entry_a.postings
        if posting.account_id != account_a.id
    )
    with pytest.raises(IntegrityError):
        with finance_session_factory.begin() as session:
            account_model = session.get(AccountModel, account_a.id)
            assert account_model is not None
            session.add(
                PostingModel(
                    id=uuid4(),
                    workspace_id=workspace_a.id,
                    journal_entry_id=entry_b.id,
                    account_id=account_a.id,
                    currency_id=account_model.currency_id,
                    amount=Decimal("1.00"),
                )
            )
            session.flush()

    archived = service.archive_account(
        workspace_id=workspace_a.id,
        account_id=account_a.id,
    )
    assert archived.archived_at is not None
    with pytest.raises(AccountArchivedError):
        service.record_income(
            workspace_id=workspace_a.id,
            idempotency_key=uuid4(),
            effective_date=date(2026, 1, 2),
            description="Income to archived account",
            receiving_account_id=account_a.id,
            amount=Decimal("1.00"),
        )

    with pytest.raises(IntegrityError):
        with finance_session_factory.begin() as session:
            account_model = session.get(AccountModel, account_a.id)
            assert account_model is not None
            entry_id = uuid4()
            session.add(
                JournalEntryModel(
                    id=entry_id,
                    workspace_id=workspace_a.id,
                    effective_date=date(2026, 1, 3),
                    description="Direct archived-account attempt",
                )
            )
            session.flush()
            session.add_all(
                [
                    PostingModel(
                        id=uuid4(),
                        workspace_id=workspace_a.id,
                        journal_entry_id=entry_id,
                        account_id=account_a.id,
                        currency_id=account_model.currency_id,
                        amount=Decimal("1.00"),
                    ),
                    PostingModel(
                        id=uuid4(),
                        workspace_id=workspace_a.id,
                        journal_entry_id=entry_id,
                        account_id=internal_income_a_id,
                        currency_id=account_model.currency_id,
                        amount=Decimal("-1.00"),
                    ),
                ]
            )


def _create_import_profile(
    bank_import_service: BankImportService, workspace_id: UUID
) -> BankImportProfile:
    return bank_import_service.create_profile(
        BankImportProfile(
            workspace_id=workspace_id,
            name="Generic integration profile",
            date_column="Date",
            description_column="Description",
            amount_column="Amount",
            external_id_column="Transaction ID",
        )
    )


def test_bank_import_stages_rows_and_reconciles_transfer_without_activity(
    finance_service: PersonalFinanceService,
    bank_import_service: BankImportService,
    finance_session_factory: sessionmaker[Session],
) -> None:
    workspace = finance_service.create_workspace("Bank import transfer")
    bank = finance_service.create_account(
        workspace_id=workspace.id,
        name="Checking",
        account_type=AccountType.ASSET,
        account_subtype=AccountSubtype.CHECKING,
    )
    savings = finance_service.create_account(
        workspace_id=workspace.id,
        name="Savings",
        account_type=AccountType.ASSET,
        account_subtype=AccountSubtype.SAVINGS,
    )
    groceries = finance_service.create_category(
        workspace_id=workspace.id,
        name="Groceries",
        kind=CategoryKind.EXPENSE,
    )
    profile = _create_import_profile(bank_import_service, workspace.id)
    expense_batch = bank_import_service.stage_csv(
        workspace_id=workspace.id,
        account_id=bank.id,
        profile_id=profile.id,
        filename="../../statement.csv",
        content=(
            b"Date,Description,Amount,Transaction ID\n"
            b"2026-03-01,Groceries,-25.00,expense-1\n"
        ),
        idempotency_key=uuid4(),
    )
    expense_row = bank_import_service.preview(
        workspace_id=workspace.id, batch_id=expense_batch.id
    ).rows[0]
    assert expense_batch.profile_snapshot["date_column"] == "Date"
    assert expense_batch.profile_snapshot["amount_column"] == "Amount"
    assert expense_row.status == ImportRowStatus.NEEDS_REVIEW
    assert finance_service.list_entries(workspace_id=workspace.id) == ()

    bank_import_service.review_row(
        workspace_id=workspace.id,
        batch_id=expense_batch.id,
        row_id=expense_row.id,
        resolution=ImportResolution.CREATE,
        operation=ImportOperation.EXPENSE,
        category_id=groceries.id,
    )
    expense_entry_ids = bank_import_service.confirm(
        workspace_id=workspace.id,
        batch_id=expense_batch.id,
        row_ids=(expense_row.id,),
        idempotency_key=uuid4(),
    )
    assert len(expense_entry_ids) == 1
    activity_before_transfer = finance_service.financial_summary(
        workspace_id=workspace.id
    )

    source_batch = bank_import_service.stage_csv(
        workspace_id=workspace.id,
        account_id=bank.id,
        profile_id=profile.id,
        filename="source.csv",
        content=(
            b"Date,Description,Amount,Transaction ID\n"
            b"2026-03-04,Move to savings,-100.00,transfer-out\n"
        ),
        idempotency_key=uuid4(),
    )
    destination_batch = bank_import_service.stage_csv(
        workspace_id=workspace.id,
        account_id=savings.id,
        profile_id=profile.id,
        filename="destination.csv",
        content=(
            b"Date,Description,Amount,Transaction ID\n"
            b"2026-03-06,Transfer from checking,100.00,transfer-in\n"
        ),
        idempotency_key=uuid4(),
    )
    source_row = bank_import_service.preview(
        workspace_id=workspace.id, batch_id=source_batch.id
    ).rows[0]
    destination_preview = bank_import_service.preview(
        workspace_id=workspace.id, batch_id=destination_batch.id
    )
    destination_row = destination_preview.rows[0]
    assert any(
        match.kind == ImportMatchKind.TRANSFER_ROW
        and match.candidate_row_id == source_row.id
        for match in destination_preview.matches
    )
    assert len(finance_service.list_entries(workspace_id=workspace.id)) == 1

    bank_import_service.review_row(
        workspace_id=workspace.id,
        batch_id=source_batch.id,
        row_id=source_row.id,
        resolution=ImportResolution.CREATE,
        operation=ImportOperation.TRANSFER,
        paired_row_id=destination_row.id,
    )
    transfer_confirmation_key = uuid4()
    transfer_entry_ids = bank_import_service.confirm(
        workspace_id=workspace.id,
        batch_id=source_batch.id,
        row_ids=(source_row.id,),
        idempotency_key=transfer_confirmation_key,
    )
    assert len(transfer_entry_ids) == 1
    assert (
        bank_import_service.confirm(
            workspace_id=workspace.id,
            batch_id=source_batch.id,
            row_ids=(source_row.id,),
            idempotency_key=transfer_confirmation_key,
        )
        == transfer_entry_ids
    )

    activity_after_transfer = finance_service.financial_summary(
        workspace_id=workspace.id
    )
    assert activity_after_transfer[0] == activity_before_transfer[0] + 1
    assert activity_after_transfer[1:] == activity_before_transfer[1:]
    assert (
        finance_service.list_entries(workspace_id=workspace.id, entry_type="income")
        == ()
    )
    assert (
        len(
            finance_service.list_entries(
                workspace_id=workspace.id, entry_type="expense"
            )
        )
        == 1
    )
    transfer_entry = finance_service.get_entry(
        workspace_id=workspace.id, entry_id=transfer_entry_ids[0]
    )
    assert transfer_entry.effective_date == date(2026, 3, 6)
    assert all(posting.category_id is None for posting in transfer_entry.postings)

    with finance_session_factory() as session:
        links = session.scalars(
            select(BankImportEntryLinkModel).where(
                BankImportEntryLinkModel.workspace_id == workspace.id,
                BankImportEntryLinkModel.journal_entry_id == transfer_entry.id,
            )
        ).all()
    assert {link.account_id for link in links} == {bank.id, savings.id}
    assert {link.row_id for link in links} == {source_row.id, destination_row.id}


def test_bank_import_links_manual_entries_without_reposting(
    finance_service: PersonalFinanceService,
    bank_import_service: BankImportService,
) -> None:
    workspace = finance_service.create_workspace("Manual entry reconciliation")
    bank = finance_service.create_account(
        workspace_id=workspace.id,
        name="Checking",
        account_type=AccountType.ASSET,
    )
    category = finance_service.create_category(
        workspace_id=workspace.id,
        name="Dining",
        kind=CategoryKind.EXPENSE,
    )
    manual_entry = finance_service.record_expense(
        workspace_id=workspace.id,
        idempotency_key=uuid4(),
        effective_date=date(2026, 4, 3),
        description="Manual restaurant expense",
        funding_account_id=bank.id,
        amount=Decimal("18.50"),
        category_id=category.id,
    )
    profile = _create_import_profile(bank_import_service, workspace.id)
    batch = bank_import_service.stage_csv(
        workspace_id=workspace.id,
        account_id=bank.id,
        profile_id=profile.id,
        filename="manual-match.csv",
        content=(
            b"Date,Description,Amount,Transaction ID\n"
            b"2026-04-03,Restaurant,-18.50,manual-match-1\n"
        ),
        idempotency_key=uuid4(),
    )
    preview = bank_import_service.preview(workspace_id=workspace.id, batch_id=batch.id)
    row = preview.rows[0]
    assert any(
        match.kind == ImportMatchKind.EXISTING_ENTRY
        and match.candidate_entry_id == manual_entry.id
        for match in preview.matches
    )
    bank_import_service.review_row(
        workspace_id=workspace.id,
        batch_id=batch.id,
        row_id=row.id,
        resolution=ImportResolution.LINK_EXISTING,
        operation=ImportOperation.EXPENSE,
        matched_entry_id=manual_entry.id,
    )
    linked_entry_ids = bank_import_service.confirm(
        workspace_id=workspace.id,
        batch_id=batch.id,
        row_ids=(row.id,),
        idempotency_key=uuid4(),
    )

    assert linked_entry_ids == (manual_entry.id,)
    assert tuple(
        entry.id for entry in finance_service.list_entries(workspace_id=workspace.id)
    ) == (manual_entry.id,)
    assert (
        bank_import_service.preview(workspace_id=workspace.id, batch_id=batch.id)
        .rows[0]
        .status
        == ImportRowStatus.RECONCILED
    )
    other_workspace = finance_service.create_workspace("Other import workspace")
    with pytest.raises(NotFoundError):
        bank_import_service.preview(workspace_id=other_workspace.id, batch_id=batch.id)


def test_bank_import_refunds_cannot_overrun_or_hide_reversals(
    finance_service: PersonalFinanceService,
    bank_import_service: BankImportService,
) -> None:
    workspace = finance_service.create_workspace("Refund reconciliation")
    bank = finance_service.create_account(
        workspace_id=workspace.id,
        name="Checking",
        account_type=AccountType.ASSET,
    )
    category = finance_service.create_category(
        workspace_id=workspace.id,
        name="Travel",
        kind=CategoryKind.EXPENSE,
    )
    original = finance_service.record_expense(
        workspace_id=workspace.id,
        idempotency_key=uuid4(),
        effective_date=date(2026, 5, 1),
        description="Train ticket",
        funding_account_id=bank.id,
        amount=Decimal("100.00"),
        category_id=category.id,
    )
    profile = _create_import_profile(bank_import_service, workspace.id)
    batch = bank_import_service.stage_csv(
        workspace_id=workspace.id,
        account_id=bank.id,
        profile_id=profile.id,
        filename="refund.csv",
        content=(
            b"Date,Description,Amount,Transaction ID\n"
            b"2026-05-04,Partial train refund,40.00,refund-1\n"
        ),
        idempotency_key=uuid4(),
    )
    row = bank_import_service.preview(
        workspace_id=workspace.id, batch_id=batch.id
    ).rows[0]
    bank_import_service.review_row(
        workspace_id=workspace.id,
        batch_id=batch.id,
        row_id=row.id,
        resolution=ImportResolution.CREATE,
        operation=ImportOperation.REFUND,
        refund_of_id=original.id,
    )
    refund_ids = bank_import_service.confirm(
        workspace_id=workspace.id,
        batch_id=batch.id,
        row_ids=(row.id,),
        idempotency_key=uuid4(),
    )
    refund = finance_service.get_entry(
        workspace_id=workspace.id, entry_id=refund_ids[0]
    )
    assert refund.refund_of_id == original.id
    assert sum((posting.amount for posting in refund.postings), Decimal(0)) == 0

    excessive_batch = bank_import_service.stage_csv(
        workspace_id=workspace.id,
        account_id=bank.id,
        profile_id=profile.id,
        filename="excessive-refund.csv",
        content=(
            b"Date,Description,Amount,Transaction ID\n"
            b"2026-05-05,Excessive refund,61.00,refund-2\n"
        ),
        idempotency_key=uuid4(),
    )
    excessive_row = bank_import_service.preview(
        workspace_id=workspace.id, batch_id=excessive_batch.id
    ).rows[0]
    with pytest.raises(AmountError):
        bank_import_service.review_row(
            workspace_id=workspace.id,
            batch_id=excessive_batch.id,
            row_id=excessive_row.id,
            resolution=ImportResolution.CREATE,
            operation=ImportOperation.REFUND,
            refund_of_id=original.id,
        )
    with pytest.raises(ConflictError):
        finance_service.reverse_entry(
            workspace_id=workspace.id,
            idempotency_key=uuid4(),
            entry_id=original.id,
            effective_date=date(2026, 5, 6),
            description="Reverse refunded expense",
        )

    finance_service.reverse_entry(
        workspace_id=workspace.id,
        idempotency_key=uuid4(),
        entry_id=refund.id,
        effective_date=date(2026, 5, 6),
        description="Reverse refund",
    )
    original_reversal = finance_service.reverse_entry(
        workspace_id=workspace.id,
        idempotency_key=uuid4(),
        entry_id=original.id,
        effective_date=date(2026, 5, 7),
        description="Reverse expense after refund reversal",
    )
    assert original_reversal.reversal_of_id == original.id


def test_bank_import_confirmation_rolls_back_all_rows_on_failure(
    finance_service: PersonalFinanceService,
    bank_import_service: BankImportService,
    finance_session_factory: sessionmaker[Session],
) -> None:
    workspace = finance_service.create_workspace("Atomic import confirmation")
    bank = finance_service.create_account(
        workspace_id=workspace.id,
        name="Checking",
        account_type=AccountType.ASSET,
    )
    categories = (
        finance_service.create_category(
            workspace_id=workspace.id,
            name="Active income",
            kind=CategoryKind.INCOME,
        ),
        finance_service.create_category(
            workspace_id=workspace.id,
            name="To be archived",
            kind=CategoryKind.INCOME,
        ),
    )
    profile = _create_import_profile(bank_import_service, workspace.id)
    batch = bank_import_service.stage_csv(
        workspace_id=workspace.id,
        account_id=bank.id,
        profile_id=profile.id,
        filename="atomic.csv",
        content=(
            b"Date,Description,Amount,Transaction ID\n"
            b"2026-06-01,First income,10.00,atomic-1\n"
            b"2026-06-02,Second income,20.00,atomic-2\n"
        ),
        idempotency_key=uuid4(),
    )
    rows = bank_import_service.preview(
        workspace_id=workspace.id, batch_id=batch.id
    ).rows
    ordered_rows = tuple(sorted(rows, key=lambda row: str(row.id)))
    bank_import_service.review_row(
        workspace_id=workspace.id,
        batch_id=batch.id,
        row_id=ordered_rows[0].id,
        resolution=ImportResolution.CREATE,
        operation=ImportOperation.INCOME,
        category_id=categories[0].id,
    )
    bank_import_service.review_row(
        workspace_id=workspace.id,
        batch_id=batch.id,
        row_id=ordered_rows[1].id,
        resolution=ImportResolution.CREATE,
        operation=ImportOperation.INCOME,
        category_id=categories[1].id,
    )
    with finance_session_factory.begin() as session:
        category_model = session.get(CategoryModel, categories[1].id)
        assert category_model is not None
        category_model.archived_at = category_model.created_at

    with pytest.raises(NotFoundError):
        bank_import_service.confirm(
            workspace_id=workspace.id,
            batch_id=batch.id,
            row_ids=tuple(row.id for row in ordered_rows),
            idempotency_key=uuid4(),
        )

    assert finance_service.list_entries(workspace_id=workspace.id) == ()
    assert tuple(
        row.status
        for row in bank_import_service.preview(
            workspace_id=workspace.id, batch_id=batch.id
        ).rows
    ) == (ImportRowStatus.NEEDS_REVIEW, ImportRowStatus.NEEDS_REVIEW)


def test_bank_import_upload_is_idempotent_and_suggests_duplicates(
    finance_service: PersonalFinanceService,
    bank_import_service: BankImportService,
) -> None:
    workspace = finance_service.create_workspace("Duplicate bank import")
    bank = finance_service.create_account(
        workspace_id=workspace.id,
        name="Checking",
        account_type=AccountType.ASSET,
    )
    profile = _create_import_profile(bank_import_service, workspace.id)
    content = (
        b"Date,Description,Amount,Transaction ID\n"
        b"2026-07-01,Salary,500.00,transaction-1\n"
    )
    upload_key = uuid4()
    first_batch = bank_import_service.stage_csv(
        workspace_id=workspace.id,
        account_id=bank.id,
        profile_id=profile.id,
        filename="first.csv",
        content=content,
        idempotency_key=upload_key,
    )
    replay = bank_import_service.stage_csv(
        workspace_id=workspace.id,
        account_id=bank.id,
        profile_id=profile.id,
        filename="replayed.csv",
        content=content,
        idempotency_key=upload_key,
    )
    assert replay.id == first_batch.id
    original_row = bank_import_service.preview(
        workspace_id=workspace.id, batch_id=first_batch.id
    ).rows[0]
    bank_import_service.review_row(
        workspace_id=workspace.id,
        batch_id=first_batch.id,
        row_id=original_row.id,
        resolution=ImportResolution.EXCLUDE,
    )

    duplicate_batch = bank_import_service.stage_csv(
        workspace_id=workspace.id,
        account_id=bank.id,
        profile_id=profile.id,
        filename="duplicate.csv",
        content=content,
        idempotency_key=uuid4(),
    )
    duplicate_preview = bank_import_service.preview(
        workspace_id=workspace.id, batch_id=duplicate_batch.id
    )
    assert any(
        match.kind == ImportMatchKind.DUPLICATE_ROW
        and match.candidate_row_id == original_row.id
        for match in duplicate_preview.matches
    )
    assert finance_service.list_entries(workspace_id=workspace.id) == ()


def test_bank_import_row_corrections_persist_before_confirmation(
    finance_service: PersonalFinanceService,
    bank_import_service: BankImportService,
) -> None:
    workspace = finance_service.create_workspace("Correct imported row")
    bank = finance_service.create_account(
        workspace_id=workspace.id,
        name="Checking",
        account_type=AccountType.ASSET,
    )
    profile = bank_import_service.create_profile(
        BankImportProfile(
            workspace_id=workspace.id,
            name="Currency column profile",
            date_column="Date",
            description_column="Description",
            amount_column="Amount",
            currency_column="Currency",
        )
    )
    batch = bank_import_service.stage_csv(
        workspace_id=workspace.id,
        account_id=bank.id,
        profile_id=profile.id,
        filename="wrong-currency.csv",
        content=(b"Date,Description,Amount,Currency\n2026-07-02,Purchase,-10.00,USD\n"),
        idempotency_key=uuid4(),
    )
    invalid_row = bank_import_service.preview(
        workspace_id=workspace.id, batch_id=batch.id
    ).rows[0]
    assert invalid_row.status == ImportRowStatus.INVALID

    corrected = bank_import_service.correct_row(
        workspace_id=workspace.id,
        batch_id=batch.id,
        row_id=invalid_row.id,
        effective_date=date(2026, 7, 2),
        description="Corrected purchase",
        amount=Decimal("-10.00"),
    )
    persisted_row = bank_import_service.preview(
        workspace_id=workspace.id, batch_id=batch.id
    ).rows[0]
    assert persisted_row.amount == Decimal("-10.00")
    assert persisted_row.description == "Corrected purchase"
    assert persisted_row.currency_code == "EUR"
    assert persisted_row.fingerprint == corrected.fingerprint
    assert persisted_row.status == ImportRowStatus.NEEDS_REVIEW

    bank_import_service.review_row(
        workspace_id=workspace.id,
        batch_id=batch.id,
        row_id=invalid_row.id,
        resolution=ImportResolution.CREATE,
        operation=ImportOperation.EXPENSE,
    )
    entry_ids = bank_import_service.confirm(
        workspace_id=workspace.id,
        batch_id=batch.id,
        row_ids=(invalid_row.id,),
        idempotency_key=uuid4(),
    )
    assert len(entry_ids) == 1
    assert finance_service.get_account_balance(
        workspace_id=workspace.id, account_id=bank.id
    ) == Decimal("-10.00")
