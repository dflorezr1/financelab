from collections.abc import Sequence
from datetime import date
from decimal import Decimal
from uuid import UUID, uuid4

from app.modules.personal_finance.domain.entities import (
    Account,
    Category,
    JournalEntry,
    Posting,
)
from app.modules.personal_finance.domain.enums import (
    AccountSubtype,
    AccountType,
)
from app.modules.personal_finance.domain.exceptions import (
    AccountArchivedError,
    AmountError,
    InvalidAccountError,
    InvalidCategoryError,
    InvalidReversalError,
    UnbalancedEntryError,
    ValidationError,
)


def create_entry(
    *,
    workspace_id: UUID,
    functional_currency_id: UUID,
    effective_date: date,
    description: str,
    lines: Sequence[tuple[Account, Decimal, Category | None]],
    reversal_of_id: UUID | None = None,
    opening_account_id: UUID | None = None,
    allow_opening_balance_account: bool = False,
) -> JournalEntry:
    if len(lines) < 2:
        raise UnbalancedEntryError("A journal entry needs at least two postings.")
    if not description.strip():
        raise ValidationError("Journal entry description cannot be empty.")

    currency_totals: dict[UUID, Decimal] = {}
    for account, amount, category in lines:
        if account.workspace_id != workspace_id:
            raise InvalidAccountError("All accounts must belong to this workspace.")
        if account.currency_id != functional_currency_id:
            raise InvalidAccountError(
                "Accounts must use the workspace functional currency in phase one."
            )
        if account.is_archived:
            raise AccountArchivedError("Archived accounts cannot receive new postings.")
        if (
            account.account_subtype == AccountSubtype.OPENING_BALANCE
            and not allow_opening_balance_account
        ):
            raise InvalidAccountError(
                "The opening-balance equity account is reserved for initialization."
            )
        if not isinstance(amount, Decimal) or not amount.is_finite() or amount == 0:
            raise AmountError("Posting amounts must be finite, nonzero Decimals.")
        exponent = amount.as_tuple().exponent
        if not isinstance(exponent, int):
            raise AmountError("Posting amount must be finite.")
        if max(-exponent, 0) > 8 or amount.copy_abs().adjusted() >= 16:
            raise AmountError("Posting amount exceeds NUMERIC(24, 8).")
        if category is not None:
            if category.workspace_id != workspace_id or category.is_archived:
                raise InvalidCategoryError(
                    "Category must be active and belong to this workspace."
                )
            if category.kind.value != account.account_type.value:
                raise InvalidCategoryError(
                    "Category kind must match the posting account type."
                )
        currency_totals[account.currency_id] = (
            currency_totals.get(account.currency_id, Decimal("0")) + amount
        )
    if any(total != 0 for total in currency_totals.values()):
        raise UnbalancedEntryError(
            "Journal entry postings must sum to zero in each currency."
        )

    entry_id = uuid4()
    postings = tuple(
        Posting(
            id=uuid4(),
            workspace_id=workspace_id,
            journal_entry_id=entry_id,
            account_id=account.id,
            currency_id=account.currency_id,
            amount=amount,
            category_id=category.id if category is not None else None,
        )
        for account, amount, category in lines
    )
    return JournalEntry(
        id=entry_id,
        workspace_id=workspace_id,
        effective_date=effective_date,
        description=description,
        postings=postings,
        reversal_of_id=reversal_of_id,
        opening_account_id=opening_account_id,
    )


def summarize_balance_sheet(
    balances: Sequence[tuple[AccountType, Decimal]],
) -> tuple[Decimal, Decimal, Decimal]:
    zero = Decimal("0.00000000")
    assets = sum(
        (
            balance
            for account_type, balance in balances
            if account_type == AccountType.ASSET
        ),
        zero,
    )
    liability_balance = sum(
        (
            balance
            for account_type, balance in balances
            if account_type == AccountType.LIABILITY
        ),
        zero,
    )
    liabilities = -liability_balance if liability_balance else zero
    return assets, liabilities, assets - liabilities


def record_income(
    *,
    workspace_id: UUID,
    functional_currency_id: UUID,
    effective_date: date,
    description: str,
    receiving_account: Account,
    income_account: Account,
    amount: Decimal,
    category: Category | None = None,
) -> JournalEntry:
    _require_positive_amount(amount)
    if receiving_account.account_type not in {
        AccountType.ASSET,
        AccountType.LIABILITY,
    }:
        raise InvalidAccountError("Income must be received by a balance-sheet account.")
    if income_account.account_type != AccountType.INCOME:
        raise InvalidAccountError("The income account must have type income.")
    return create_entry(
        workspace_id=workspace_id,
        functional_currency_id=functional_currency_id,
        effective_date=effective_date,
        description=description,
        lines=(
            (receiving_account, amount, None),
            (income_account, -amount, category),
        ),
    )


def record_expense(
    *,
    workspace_id: UUID,
    functional_currency_id: UUID,
    effective_date: date,
    description: str,
    expense_account: Account,
    funding_account: Account,
    amount: Decimal,
    category: Category | None = None,
) -> JournalEntry:
    _require_positive_amount(amount)
    if expense_account.account_type != AccountType.EXPENSE:
        raise InvalidAccountError("The expense account must have type expense.")
    if funding_account.account_type not in {
        AccountType.ASSET,
        AccountType.LIABILITY,
    }:
        raise InvalidAccountError("Expenses must be funded by a balance-sheet account.")
    return create_entry(
        workspace_id=workspace_id,
        functional_currency_id=functional_currency_id,
        effective_date=effective_date,
        description=description,
        lines=(
            (expense_account, amount, category),
            (funding_account, -amount, None),
        ),
    )


def transfer(
    *,
    workspace_id: UUID,
    functional_currency_id: UUID,
    effective_date: date,
    description: str,
    source_account: Account,
    destination_account: Account,
    amount: Decimal,
) -> JournalEntry:
    _require_positive_amount(amount)
    if source_account.id == destination_account.id:
        raise InvalidAccountError("A transfer requires two different accounts.")
    balance_sheet_types = {AccountType.ASSET, AccountType.LIABILITY}
    if (
        source_account.account_type not in balance_sheet_types
        or destination_account.account_type not in balance_sheet_types
    ):
        raise InvalidAccountError("Transfers require balance-sheet accounts.")
    return create_entry(
        workspace_id=workspace_id,
        functional_currency_id=functional_currency_id,
        effective_date=effective_date,
        description=description,
        lines=((source_account, -amount, None), (destination_account, amount, None)),
    )


def record_opening_balance(
    *,
    workspace_id: UUID,
    functional_currency_id: UUID,
    effective_date: date,
    account: Account,
    opening_equity_account: Account,
    amount: Decimal,
) -> JournalEntry:
    _require_positive_amount(amount)
    if account.account_type == AccountType.ASSET:
        account_amount = amount
    elif account.account_type == AccountType.LIABILITY:
        account_amount = -amount
    else:
        raise InvalidAccountError(
            "Opening balances are supported for asset and liability accounts."
        )
    if (
        opening_equity_account.account_type != AccountType.EQUITY
        or opening_equity_account.account_subtype != AccountSubtype.OPENING_BALANCE
    ):
        raise InvalidAccountError(
            "The offset must use the workspace opening-balance equity account."
        )
    return create_entry(
        workspace_id=workspace_id,
        functional_currency_id=functional_currency_id,
        effective_date=effective_date,
        description="Opening balance",
        lines=(
            (account, account_amount, None),
            (opening_equity_account, -account_amount, None),
        ),
        opening_account_id=account.id,
        allow_opening_balance_account=True,
    )


def record_expense_refund(
    *,
    original: JournalEntry,
    expense_account: Account,
    original_funding_account: Account,
    receiving_account: Account,
    amount: Decimal,
    effective_date: date,
    description: str,
) -> JournalEntry:
    _require_positive_amount(amount)
    if original.reversal_of_id is not None or original.refund_of_id is not None:
        raise InvalidReversalError("A refund must reference an original expense.")
    if original.opening_account_id is not None:
        raise InvalidReversalError("An opening balance cannot be refunded.")
    if effective_date < original.effective_date:
        raise InvalidReversalError("A refund cannot precede its original expense.")
    if expense_account.account_type != AccountType.EXPENSE:
        raise InvalidAccountError("The original account must be an expense account.")
    if receiving_account.account_type not in {
        AccountType.ASSET,
        AccountType.LIABILITY,
    }:
        raise InvalidAccountError(
            "A refund must be received by a balance-sheet account."
        )
    if (
        expense_account.workspace_id != original.workspace_id
        or original_funding_account.workspace_id != original.workspace_id
        or receiving_account.workspace_id != original.workspace_id
    ):
        raise InvalidAccountError("Refund accounts must belong to the same workspace.")
    if (
        expense_account.currency_id != receiving_account.currency_id
        or original_funding_account.currency_id != expense_account.currency_id
        or expense_account.is_archived
        or receiving_account.is_archived
    ):
        raise InvalidAccountError(
            "Refund accounts must be active and use one currency."
        )
    original_expense_lines = [
        posting
        for posting in original.postings
        if posting.account_id == expense_account.id and posting.amount > 0
    ]
    if len(original_expense_lines) != 1:
        raise InvalidReversalError("The referenced entry is not a single expense.")
    original_expense_line = original_expense_lines[0]
    if len(original.postings) != 2:
        raise InvalidReversalError("The referenced entry is not a single expense.")
    counter_lines = [
        posting
        for posting in original.postings
        if posting.account_id != expense_account.id
    ]
    if (
        len(counter_lines) != 1
        or counter_lines[0].account_id != original_funding_account.id
        or original_funding_account.account_type
        not in {AccountType.ASSET, AccountType.LIABILITY}
        or counter_lines[0].amount != -original_expense_line.amount
        or counter_lines[0].category_id is not None
    ):
        raise InvalidReversalError("The referenced entry is not a single expense.")
    if amount > original_expense_line.amount:
        raise AmountError("Refund amount exceeds the original expense.")

    entry_id = uuid4()
    postings = (
        Posting(
            id=uuid4(),
            workspace_id=original.workspace_id,
            journal_entry_id=entry_id,
            account_id=expense_account.id,
            currency_id=expense_account.currency_id,
            amount=-amount,
            category_id=original_expense_line.category_id,
        ),
        Posting(
            id=uuid4(),
            workspace_id=original.workspace_id,
            journal_entry_id=entry_id,
            account_id=receiving_account.id,
            currency_id=receiving_account.currency_id,
            amount=amount,
        ),
    )
    return JournalEntry(
        id=entry_id,
        workspace_id=original.workspace_id,
        effective_date=effective_date,
        description=description,
        postings=postings,
        refund_of_id=original.id,
    )


def reverse_entry(
    *,
    original: JournalEntry,
    accounts: dict[UUID, Account],
    effective_date: date,
    description: str,
) -> JournalEntry:
    if original.reversal_of_id is not None:
        raise InvalidReversalError("A reversal cannot itself be reversed.")
    if effective_date < original.effective_date:
        raise InvalidReversalError(
            "A reversal cannot be effective before its original entry."
        )
    entry_id = uuid4()
    postings: list[Posting] = []
    for posting in original.postings:
        account = accounts.get(posting.account_id)
        if account is None:
            raise InvalidAccountError("Every original account must be available.")
        if account.workspace_id != original.workspace_id:
            raise InvalidAccountError("Reversal accounts must belong to the workspace.")
        if account.currency_id != posting.currency_id:
            raise InvalidAccountError(
                "Reversal accounts must retain the original posting currency."
            )
        postings.append(
            Posting(
                id=uuid4(),
                workspace_id=original.workspace_id,
                journal_entry_id=entry_id,
                account_id=posting.account_id,
                currency_id=posting.currency_id,
                amount=-posting.amount,
                category_id=posting.category_id,
            )
        )
    return JournalEntry(
        id=entry_id,
        workspace_id=original.workspace_id,
        effective_date=effective_date,
        description=description,
        postings=tuple(postings),
        reversal_of_id=original.id,
    )


def _require_positive_amount(amount: Decimal) -> None:
    if not isinstance(amount, Decimal) or not amount.is_finite() or amount <= 0:
        raise AmountError("Operation amount must be a positive finite Decimal.")
