from dataclasses import dataclass, field
from datetime import UTC, date, datetime
from decimal import Decimal
from uuid import UUID, uuid4

from app.modules.personal_finance.domain.enums import (
    AccountSubtype,
    AccountType,
    CategoryKind,
)
from app.modules.personal_finance.domain.exceptions import (
    AmountError,
    UnbalancedEntryError,
    ValidationError,
)


def _utc_now() -> datetime:
    return datetime.now(UTC)


@dataclass(frozen=True, slots=True)
class Currency:
    id: UUID
    code: str
    name: str
    minor_unit: int
    enabled: bool = True

    def __post_init__(self) -> None:
        if (
            len(self.code) != 3
            or not self.code.isascii()
            or not self.code.isalpha()
            or not self.code.isupper()
        ):
            raise ValidationError("Currency code must be a three-letter ISO code.")
        if not 0 <= self.minor_unit <= 8:
            raise ValidationError("Currency minor unit must be between zero and eight.")


@dataclass(frozen=True, slots=True)
class Workspace:
    id: UUID
    name: str
    functional_currency_id: UUID
    timezone: str = "UTC"
    created_at: datetime = field(default_factory=_utc_now)
    updated_at: datetime = field(default_factory=_utc_now)

    def __post_init__(self) -> None:
        if not self.name.strip():
            raise ValidationError("Workspace name cannot be empty.")
        _require_aware(self.created_at, "created_at")
        _require_aware(self.updated_at, "updated_at")


@dataclass(frozen=True, slots=True)
class Account:
    id: UUID
    workspace_id: UUID
    name: str
    account_type: AccountType
    currency_id: UUID
    account_subtype: AccountSubtype | None = None
    institution: str | None = None
    archived_at: datetime | None = None
    created_at: datetime = field(default_factory=_utc_now)
    updated_at: datetime = field(default_factory=_utc_now)
    is_internal: bool = False

    def __post_init__(self) -> None:
        if not self.name.strip():
            raise ValidationError("Account name cannot be empty.")
        if self.account_subtype is not None:
            allowed_types = {
                AccountSubtype.CASH: {AccountType.ASSET},
                AccountSubtype.CHECKING: {AccountType.ASSET},
                AccountSubtype.SAVINGS: {AccountType.ASSET},
                AccountSubtype.BROKERAGE: {AccountType.ASSET},
                AccountSubtype.CREDIT_CARD: {AccountType.LIABILITY},
                AccountSubtype.LOAN: {AccountType.LIABILITY},
                AccountSubtype.MORTGAGE: {AccountType.LIABILITY},
                AccountSubtype.OPENING_BALANCE: {AccountType.EQUITY},
                AccountSubtype.OTHER: set(AccountType),
            }
            if self.account_type not in allowed_types[self.account_subtype]:
                raise ValidationError(
                    "Account subtype is not compatible with account type."
                )
        _require_aware(self.created_at, "created_at")
        _require_aware(self.updated_at, "updated_at")
        if self.archived_at is not None:
            _require_aware(self.archived_at, "archived_at")

    @property
    def is_archived(self) -> bool:
        return self.archived_at is not None


@dataclass(frozen=True, slots=True)
class Category:
    id: UUID
    workspace_id: UUID
    name: str
    kind: CategoryKind
    archived_at: datetime | None = None
    created_at: datetime = field(default_factory=_utc_now)
    updated_at: datetime = field(default_factory=_utc_now)

    def __post_init__(self) -> None:
        if not self.name.strip():
            raise ValidationError("Category name cannot be empty.")
        _require_aware(self.created_at, "created_at")
        _require_aware(self.updated_at, "updated_at")
        if self.archived_at is not None:
            _require_aware(self.archived_at, "archived_at")

    @property
    def is_archived(self) -> bool:
        return self.archived_at is not None


@dataclass(frozen=True, slots=True)
class Posting:
    id: UUID
    workspace_id: UUID
    journal_entry_id: UUID
    account_id: UUID
    currency_id: UUID
    amount: Decimal
    category_id: UUID | None = None
    created_at: datetime = field(default_factory=_utc_now)

    def __post_init__(self) -> None:
        if not isinstance(self.amount, Decimal) or not self.amount.is_finite():
            raise AmountError("Posting amount must be a finite Decimal.")
        if self.amount == 0:
            raise AmountError("Posting amount cannot be zero.")
        exponent = self.amount.as_tuple().exponent
        if not isinstance(exponent, int):
            raise AmountError("Posting amount must be finite.")
        if max(-exponent, 0) > 8:
            raise AmountError("Posting amount cannot exceed eight decimal places.")
        if self.amount.copy_abs().adjusted() >= 16:
            raise AmountError("Posting amount exceeds NUMERIC(24, 8).")
        _require_aware(self.created_at, "created_at")


@dataclass(frozen=True, slots=True)
class JournalEntry:
    id: UUID
    workspace_id: UUID
    effective_date: date
    description: str
    postings: tuple[Posting, ...]
    reversal_of_id: UUID | None = None
    opening_account_id: UUID | None = None
    idempotency_key: UUID = field(default_factory=uuid4)
    request_fingerprint: str | None = None
    created_at: datetime = field(default_factory=_utc_now)
    refund_of_id: UUID | None = None

    def __post_init__(self) -> None:
        if isinstance(self.effective_date, datetime):
            raise ValidationError("effective_date must be a calendar date.")
        if not self.description.strip():
            raise ValidationError("Journal entry description cannot be empty.")
        if len(self.postings) < 2:
            raise UnbalancedEntryError("A journal entry needs at least two postings.")
        if any(
            posting.workspace_id != self.workspace_id
            or posting.journal_entry_id != self.id
            for posting in self.postings
        ):
            raise ValidationError("Posting workspace and entry must match.")
        if self.refund_of_id == self.id:
            raise ValidationError("A journal entry cannot refund itself.")
        if self.refund_of_id is not None and self.reversal_of_id is not None:
            raise ValidationError("A journal entry cannot be both refund and reversal.")
        totals: dict[UUID, Decimal] = {}
        for posting in self.postings:
            totals[posting.currency_id] = (
                totals.get(posting.currency_id, Decimal("0")) + posting.amount
            )
        if any(total != 0 for total in totals.values()):
            raise UnbalancedEntryError(
                "Journal entry postings must sum to zero in each currency."
            )
        _require_aware(self.created_at, "created_at")


def _require_aware(value: datetime, field_name: str) -> None:
    if value.tzinfo is None or value.utcoffset() is None:
        raise ValidationError(f"{field_name} must be timezone-aware.")
