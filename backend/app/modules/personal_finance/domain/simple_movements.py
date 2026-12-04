from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal, localcontext
from typing import Literal
from uuid import UUID, uuid4

from app.modules.personal_finance.domain.enums import CategoryKind
from app.modules.personal_finance.domain.exceptions import (
    AmountError,
    InvalidAccountError,
    InvalidCategoryError,
    ValidationError,
)

TransactionKind = Literal["INCOME", "EXPENSE", "TRANSFER"]
_MAX_AMOUNT = Decimal("10000000000000000")


def _validate_amount(amount: Decimal, *, positive: bool) -> None:
    if not isinstance(amount, Decimal) or not amount.is_finite():
        raise AmountError("Amount must be a finite Decimal.")
    if positive and amount <= 0:
        raise AmountError("Amount must be positive.")
    if amount.copy_abs() >= _MAX_AMOUNT or amount.as_tuple().exponent < -8:
        raise AmountError("Amount exceeds NUMERIC(24, 8).")


def _validate_date(value: date) -> None:
    if not isinstance(value, date) or isinstance(value, datetime):
        raise ValidationError("Date must be a calendar date.")


@dataclass(frozen=True, slots=True)
class Account:
    id: UUID
    user_id: UUID
    currency: str
    initial_balance: Decimal
    initial_balance_date: date
    archived: bool = False

    def __post_init__(self) -> None:
        _validate_amount(self.initial_balance, positive=False)
        _validate_date(self.initial_balance_date)
        if len(self.currency) != 3 or not self.currency.isascii():
            raise ValidationError("Currency must be a three-character code.")


@dataclass(frozen=True, slots=True)
class Category:
    id: UUID
    user_id: UUID
    kind: CategoryKind
    archived: bool = False


@dataclass(frozen=True, slots=True)
class Transaction:
    id: UUID
    user_id: UUID
    kind: TransactionKind
    amount: Decimal
    effective_date: date
    description: str | None
    source_account_id: UUID | None = None
    target_account_id: UUID | None = None
    category_id: UUID | None = None

    def __post_init__(self) -> None:
        _validate_amount(self.amount, positive=True)
        _validate_date(self.effective_date)
        if self.kind == "INCOME":
            valid = (
                self.source_account_id is None and self.target_account_id is not None
            )
        elif self.kind == "EXPENSE":
            valid = (
                self.source_account_id is not None and self.target_account_id is None
            )
        elif self.kind == "TRANSFER":
            valid = (
                self.source_account_id is not None
                and self.target_account_id is not None
                and self.source_account_id != self.target_account_id
                and self.category_id is None
            )
        else:
            raise ValidationError("Unsupported transaction type.")
        if not valid:
            raise ValidationError("Invalid transaction accounts or category.")


def create_transaction(
    *,
    kind: TransactionKind,
    amount: Decimal,
    effective_date: date,
    description: str | None = None,
    source: Account | None = None,
    target: Account | None = None,
    category: Category | None = None,
) -> Transaction:
    _validate_date(effective_date)
    accounts = tuple(account for account in (source, target) if account is not None)
    if not accounts:
        raise InvalidAccountError("A transaction requires an account.")
    first = accounts[0]
    if any(
        account.archived or account.user_id != first.user_id for account in accounts
    ):
        raise InvalidAccountError("Accounts must be active and owned by one user.")
    if any(account.currency != first.currency for account in accounts):
        raise InvalidAccountError("Accounts must use the same currency.")
    if source is not None and target is not None and source.id == target.id:
        raise InvalidAccountError("A transfer requires different accounts.")
    if effective_date < max(account.initial_balance_date for account in accounts):
        raise ValidationError("Transaction cannot predate an account's opening date.")
    expected_category_kind = {
        "INCOME": CategoryKind.INCOME,
        "EXPENSE": CategoryKind.EXPENSE,
        "TRANSFER": None,
    }.get(kind)
    if category is not None and (
        category.archived
        or category.user_id != first.user_id
        or expected_category_kind is None
        or category.kind != expected_category_kind
    ):
        raise InvalidCategoryError("Category must be active and match the transaction.")
    return Transaction(
        id=uuid4(),
        user_id=first.user_id,
        kind=kind,
        amount=amount,
        effective_date=effective_date,
        description=description,
        source_account_id=source.id if source else None,
        target_account_id=target.id if target else None,
        category_id=category.id if category else None,
    )


def balance_at(
    account: Account, transactions: tuple[Transaction, ...], effective_date: date
) -> Decimal:
    _validate_date(effective_date)
    if any(transaction.user_id != account.user_id for transaction in transactions):
        raise InvalidAccountError("Transactions must belong to the account owner.")
    total = (
        account.initial_balance
        if account.initial_balance_date <= effective_date
        else Decimal("0")
    )
    with localcontext() as context:
        context.prec = 25 + len(str(len(transactions) + 1))
        for transaction in transactions:
            if transaction.effective_date > effective_date:
                continue
            if transaction.source_account_id == account.id:
                total -= transaction.amount
            if transaction.target_account_id == account.id:
                total += transaction.amount
        return total
