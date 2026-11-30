from dataclasses import replace
from datetime import date
from decimal import Decimal
from uuid import UUID, uuid4

import pytest

from app.modules.personal_finance.domain.entities import (
    Account,
    Category,
    JournalEntry,
    Posting,
)
from app.modules.personal_finance.domain.enums import (
    AccountSubtype,
    AccountType,
    CategoryKind,
)
from app.modules.personal_finance.domain.exceptions import (
    AccountArchivedError,
    InvalidReversalError,
    UnbalancedEntryError,
    ValidationError,
)
from app.modules.personal_finance.domain.services import (
    create_entry,
    record_expense,
    record_income,
    record_opening_balance,
    reverse_entry,
    summarize_balance_sheet,
    transfer,
)

WORKSPACE_ID = uuid4()
EUR_ID = uuid4()


def account(
    account_type: AccountType,
    *,
    subtype: AccountSubtype | None = None,
    workspace_id: UUID = WORKSPACE_ID,
) -> Account:
    return Account(
        id=uuid4(),
        workspace_id=workspace_id,
        name=f"{account_type.value} account",
        account_type=account_type,
        account_subtype=subtype,
        currency_id=EUR_ID,
    )


def category(kind: CategoryKind) -> Category:
    return Category(
        id=uuid4(),
        workspace_id=WORKSPACE_ID,
        name=f"{kind.value} category",
        kind=kind,
    )


def test_record_income_uses_balanced_debit_and_income_credit() -> None:
    cash = account(AccountType.ASSET, subtype=AccountSubtype.CHECKING)
    income = account(AccountType.INCOME)
    income_category = category(CategoryKind.INCOME)

    entry = record_income(
        workspace_id=WORKSPACE_ID,
        functional_currency_id=EUR_ID,
        effective_date=date(2026, 1, 2),
        description="Salary",
        receiving_account=cash,
        income_account=income,
        amount=Decimal("2500.00"),
        category=income_category,
    )

    assert [posting.amount for posting in entry.postings] == [
        Decimal("2500.00"),
        Decimal("-2500.00"),
    ]
    assert entry.postings[1].category_id == income_category.id


def test_record_expense_uses_expense_debit_and_funding_credit() -> None:
    groceries = account(AccountType.EXPENSE)
    card = account(AccountType.LIABILITY, subtype=AccountSubtype.CREDIT_CARD)
    expense_category = category(CategoryKind.EXPENSE)

    entry = record_expense(
        workspace_id=WORKSPACE_ID,
        functional_currency_id=EUR_ID,
        effective_date=date(2026, 1, 3),
        description="Groceries",
        expense_account=groceries,
        funding_account=card,
        amount=Decimal("48.25"),
        category=expense_category,
    )

    assert [posting.amount for posting in entry.postings] == [
        Decimal("48.25"),
        Decimal("-48.25"),
    ]
    assert entry.postings[0].category_id == expense_category.id


def test_transfer_does_not_assign_income_or_expense_categories() -> None:
    checking = account(AccountType.ASSET, subtype=AccountSubtype.CHECKING)
    savings = account(AccountType.ASSET, subtype=AccountSubtype.SAVINGS)

    entry = transfer(
        workspace_id=WORKSPACE_ID,
        functional_currency_id=EUR_ID,
        effective_date=date(2026, 1, 4),
        description="Move to savings",
        source_account=checking,
        destination_account=savings,
        amount=Decimal("100.00"),
    )

    assert [posting.amount for posting in entry.postings] == [
        Decimal("-100.00"),
        Decimal("100.00"),
    ]
    assert all(posting.category_id is None for posting in entry.postings)


def test_opening_balance_offsets_against_equity_account() -> None:
    bank = account(AccountType.ASSET, subtype=AccountSubtype.CHECKING)
    opening_equity = account(
        AccountType.EQUITY,
        subtype=AccountSubtype.OPENING_BALANCE,
    )

    entry = record_opening_balance(
        workspace_id=WORKSPACE_ID,
        functional_currency_id=EUR_ID,
        effective_date=date(2026, 1, 1),
        account=bank,
        opening_equity_account=opening_equity,
        amount=Decimal("1200.00"),
    )

    assert [posting.amount for posting in entry.postings] == [
        Decimal("1200.00"),
        Decimal("-1200.00"),
    ]
    assert entry.postings[1].category_id is None
    assert entry.opening_account_id == bank.id


def test_balance_sheet_summary_uses_exact_signed_liability_balances() -> None:
    assets, liabilities, net_worth = summarize_balance_sheet(
        (
            (AccountType.ASSET, Decimal("125.12345678")),
            (AccountType.LIABILITY, Decimal("-25.00000001")),
            (AccountType.INCOME, Decimal("-900.00")),
        )
    )

    assert assets == Decimal("125.12345678")
    assert liabilities == Decimal("25.00000001")
    assert net_worth == Decimal("100.12345677")


def test_empty_balance_sheet_uses_eight_decimal_places_without_negative_zero() -> None:
    assets, liabilities, net_worth = summarize_balance_sheet(())

    assert assets == Decimal("0.00000000")
    assert liabilities == Decimal("0.00000000")
    assert net_worth == Decimal("0.00000000")


def test_reversal_creates_exact_opposite_postings_even_for_archived_accounts() -> None:
    checking = account(AccountType.ASSET, subtype=AccountSubtype.CHECKING)
    expense = account(AccountType.EXPENSE)
    original = record_expense(
        workspace_id=WORKSPACE_ID,
        functional_currency_id=EUR_ID,
        effective_date=date(2026, 1, 3),
        description="Utility bill",
        expense_account=expense,
        funding_account=checking,
        amount=Decimal("80.00"),
    )
    archived_checking = replace(checking, archived_at=checking.created_at)
    archived_expense = replace(expense, archived_at=expense.created_at)

    reversal = reverse_entry(
        original=original,
        accounts={
            archived_checking.id: archived_checking,
            archived_expense.id: archived_expense,
        },
        effective_date=date(2026, 1, 5),
        description="Reverse utility bill",
    )

    assert reversal.reversal_of_id == original.id
    assert {posting.account_id: posting.amount for posting in reversal.postings} == {
        posting.account_id: -posting.amount for posting in original.postings
    }


def test_domain_rejects_unbalanced_entry() -> None:
    cash = account(AccountType.ASSET)
    expense = account(AccountType.EXPENSE)

    with pytest.raises(UnbalancedEntryError):
        create_entry(
            workspace_id=WORKSPACE_ID,
            functional_currency_id=EUR_ID,
            effective_date=date(2026, 1, 1),
            description="Unbalanced",
            lines=[
                (expense, Decimal("10.00"), None),
                (cash, Decimal("-9.00"), None),
            ],
        )


def test_domain_rejects_ordinary_postings_to_archived_account() -> None:
    archived_cash = Account(
        id=uuid4(),
        workspace_id=WORKSPACE_ID,
        name="Archived cash",
        account_type=AccountType.ASSET,
        account_subtype=AccountSubtype.CASH,
        currency_id=EUR_ID,
        archived_at=account(AccountType.ASSET).created_at,
    )
    income = account(AccountType.INCOME)

    with pytest.raises(AccountArchivedError):
        record_income(
            workspace_id=WORKSPACE_ID,
            functional_currency_id=EUR_ID,
            effective_date=date(2026, 1, 1),
            description="Income",
            receiving_account=archived_cash,
            income_account=income,
            amount=Decimal("10.00"),
        )


def test_reversal_cannot_reverse_a_reversal() -> None:
    checking = account(AccountType.ASSET, subtype=AccountSubtype.CHECKING)
    savings = account(AccountType.ASSET, subtype=AccountSubtype.SAVINGS)
    original = transfer(
        workspace_id=WORKSPACE_ID,
        functional_currency_id=EUR_ID,
        effective_date=date(2026, 1, 1),
        description="Transfer",
        source_account=checking,
        destination_account=savings,
        amount=Decimal("5.00"),
    )
    reversal = reverse_entry(
        original=original,
        accounts={checking.id: checking, savings.id: savings},
        effective_date=date(2026, 1, 2),
        description="Reverse transfer",
    )

    with pytest.raises(InvalidReversalError):
        reverse_entry(
            original=reversal,
            accounts={checking.id: checking, savings.id: savings},
            effective_date=date(2026, 1, 3),
            description="Reverse the reversal",
        )


def test_reversal_preserves_historical_category_id() -> None:
    checking = account(AccountType.ASSET, subtype=AccountSubtype.CHECKING)
    expense = account(AccountType.EXPENSE)
    expense_category = category(CategoryKind.EXPENSE)
    original = record_expense(
        workspace_id=WORKSPACE_ID,
        functional_currency_id=EUR_ID,
        effective_date=date(2026, 1, 1),
        description="Historical category",
        expense_account=expense,
        funding_account=checking,
        amount=Decimal("12.00"),
        category=expense_category,
    )

    reversal = reverse_entry(
        original=original,
        accounts={checking.id: checking, expense.id: expense},
        effective_date=date(2026, 1, 2),
        description="Reverse historical category",
    )

    original_by_account = {posting.account_id: posting for posting in original.postings}
    reversal_by_account = {posting.account_id: posting for posting in reversal.postings}
    assert reversal_by_account[expense.id].category_id == expense_category.id
    assert (
        reversal_by_account[expense.id].amount
        == -original_by_account[expense.id].amount
    )


def test_reversal_cannot_be_effective_before_original() -> None:
    cash = account(AccountType.ASSET)
    income = account(AccountType.INCOME)
    original = record_income(
        workspace_id=WORKSPACE_ID,
        functional_currency_id=EUR_ID,
        effective_date=date(2026, 1, 2),
        description="Income",
        receiving_account=cash,
        income_account=income,
        amount=Decimal("10.00"),
    )

    with pytest.raises(InvalidReversalError):
        reverse_entry(
            original=original,
            accounts={cash.id: cash, income.id: income},
            effective_date=date(2026, 1, 1),
            description="Premature reversal",
        )


def test_mortgage_subtype_is_liability_only() -> None:
    mortgage = account(AccountType.LIABILITY, subtype=AccountSubtype.MORTGAGE)
    assert mortgage.account_subtype == AccountSubtype.MORTGAGE

    with pytest.raises(ValidationError):
        account(AccountType.ASSET, subtype=AccountSubtype.MORTGAGE)


def test_journal_entry_rejects_unbalanced_lines() -> None:
    entry_id = uuid4()
    account_id = uuid4()

    with pytest.raises(UnbalancedEntryError):
        JournalEntry(
            id=entry_id,
            workspace_id=WORKSPACE_ID,
            effective_date=date(2026, 1, 1),
            description="Invalid",
            postings=(
                Posting(
                    id=uuid4(),
                    workspace_id=WORKSPACE_ID,
                    journal_entry_id=entry_id,
                    account_id=account_id,
                    currency_id=EUR_ID,
                    amount=Decimal("10.00"),
                ),
                Posting(
                    id=uuid4(),
                    workspace_id=WORKSPACE_ID,
                    journal_entry_id=entry_id,
                    account_id=account_id,
                    currency_id=EUR_ID,
                    amount=Decimal("-9.00"),
                ),
            ),
        )
