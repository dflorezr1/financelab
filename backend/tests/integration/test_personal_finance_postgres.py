import os
from collections.abc import Iterator
from datetime import UTC, date, datetime
from decimal import Decimal
from pathlib import Path
from uuid import UUID, uuid4

import pytest
from alembic.config import Config
from sqlalchemy import create_engine, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from alembic import command
from app.modules.personal_finance.application.services import (
    PersonalFinanceService,
    PostingCommand,
)
from app.modules.personal_finance.domain.entities import Account, Workspace
from app.modules.personal_finance.domain.enums import (
    AccountSubtype,
    AccountType,
    CategoryKind,
)
from app.modules.personal_finance.domain.exceptions import (
    AccountArchivedError,
    ConflictError,
    NotFoundError,
    UnbalancedEntryError,
)
from app.modules.personal_finance.domain.services import record_expense_refund
from app.modules.personal_finance.infrastructure.models import (
    AccountModel,
    BankImportBatchModel,
    BankImportEntryLinkModel,
    BankImportFileModel,
    BankImportProfileModel,
    BankImportRowModel,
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


def test_historical_imported_refund_remains_in_ledger(
    finance_service: PersonalFinanceService,
    finance_session_factory: sessionmaker[Session],
) -> None:
    workspace, bank = create_workspace_and_account(
        finance_service, name="Historical import", account_type=AccountType.ASSET
    )
    category = finance_service.create_category(
        workspace_id=workspace.id, name="Travel", kind=CategoryKind.EXPENSE
    )
    original = finance_service.record_expense(
        workspace_id=workspace.id,
        idempotency_key=uuid4(),
        effective_date=date(2026, 5, 1),
        description="Ticket",
        funding_account_id=bank.id,
        amount=Decimal("100.00"),
        category_id=category.id,
    )
    expense_account_id = next(
        posting.account_id for posting in original.postings if posting.amount > 0
    )
    with SqlAlchemyUnitOfWork(finance_session_factory) as uow:
        refund = record_expense_refund(
            original=original,
            expense_account=uow.accounts.get(workspace.id, expense_account_id),
            original_funding_account=uow.accounts.get(workspace.id, bank.id),
            receiving_account=uow.accounts.get(workspace.id, bank.id),
            amount=Decimal("40.00"),
            effective_date=date(2026, 5, 4),
            description="Historical refund",
        )
        uow.journal_entries.add(refund)

    profile_id, file_id, batch_id, row_id = (uuid4() for _ in range(4))
    with finance_session_factory.begin() as session:
        session.add(
            BankImportProfileModel(
                id=profile_id,
                workspace_id=workspace.id,
                name="Legacy",
                configuration={},
            )
        )
        session.add(
            BankImportFileModel(
                id=file_id,
                workspace_id=workspace.id,
                filename="legacy.csv",
                content=b"x",
                byte_length=1,
                sha256="0" * 64,
            )
        )
        session.flush()
        session.add(
            BankImportBatchModel(
                id=batch_id,
                workspace_id=workspace.id,
                account_id=bank.id,
                profile_id=profile_id,
                profile_snapshot={},
                file_id=file_id,
                file_sha256="0" * 64,
                status="confirmed",
                idempotency_key=uuid4(),
                request_fingerprint="0" * 64,
                expires_at=datetime(2030, 1, 1, tzinfo=UTC),
            )
        )
        session.flush()
        session.add(
            BankImportRowModel(
                id=row_id,
                workspace_id=workspace.id,
                batch_id=batch_id,
                source_row_number=1,
                raw_values={},
                currency_code="EUR",
                fingerprint="0" * 64,
                status="posted",
                resolution="create",
                operation="refund",
                refund_of_id=original.id,
            )
        )
        session.flush()
        session.add(
            BankImportEntryLinkModel(
                workspace_id=workspace.id,
                row_id=row_id,
                journal_entry_id=refund.id,
                account_id=bank.id,
                link_kind="created",
            )
        )

    entries = finance_service.list_entries(workspace_id=workspace.id)
    assert {original.id, refund.id} <= {entry.id for entry in entries}
    assert finance_service.get_account_balance(
        workspace_id=workspace.id, account_id=bank.id
    ) == Decimal("-60.00")
    other_workspace = finance_service.create_workspace("Other workspace")
    with pytest.raises(NotFoundError):
        finance_service.get_entry(workspace_id=other_workspace.id, entry_id=refund.id)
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
    reversal = finance_service.reverse_entry(
        workspace_id=workspace.id,
        idempotency_key=uuid4(),
        entry_id=original.id,
        effective_date=date(2026, 5, 7),
        description="Reverse expense",
    )
    assert reversal.reversal_of_id == original.id
    with finance_session_factory() as session:
        link = session.scalar(
            select(BankImportEntryLinkModel).where(
                BankImportEntryLinkModel.workspace_id == workspace.id,
                BankImportEntryLinkModel.row_id == row_id,
            )
        )
        assert link is not None
        assert link.journal_entry_id == refund.id
