import unicodedata
from dataclasses import dataclass, field
from datetime import UTC, date, datetime
from decimal import Decimal
from enum import StrEnum
from typing import Any
from uuid import UUID, uuid4

from app.modules.personal_finance.domain.enums import AccountType
from app.modules.personal_finance.domain.exceptions import ValidationError

MAX_IMPORT_FILE_BYTES = 10_000_000
MAX_IMPORT_ROWS = 10_000
MAX_CONFIRM_ROWS = 1_000
IMPORT_BATCH_TTL_DAYS = 30
TRANSFER_MATCH_WINDOW_DAYS = 3


class ImportBatchStatus(StrEnum):
    PREVIEW = "preview"
    PARTIALLY_CONFIRMED = "partially_confirmed"
    CONFIRMED = "confirmed"
    CANCELLED = "cancelled"
    EXPIRED = "expired"


class ImportRowStatus(StrEnum):
    INVALID = "invalid"
    NEEDS_REVIEW = "needs_review"
    EXCLUDED = "excluded"
    POSTED = "posted"
    RECONCILED = "reconciled"


class ImportOperation(StrEnum):
    INCOME = "income"
    EXPENSE = "expense"
    TRANSFER = "transfer"
    REFUND = "refund"


class ImportResolution(StrEnum):
    PENDING = "pending"
    CREATE = "create"
    LINK_EXISTING = "link_existing"
    EXCLUDE = "exclude"


class ImportMatchKind(StrEnum):
    DUPLICATE_ROW = "duplicate_row"
    EXISTING_ENTRY = "existing_entry"
    TRANSFER_ROW = "transfer_row"
    REFUND_ENTRY = "refund_entry"


@dataclass(frozen=True, slots=True)
class BankImportProfile:
    workspace_id: UUID
    name: str
    date_column: str
    description_column: str
    amount_column: str | None = None
    debit_column: str | None = None
    credit_column: str | None = None
    external_id_column: str | None = None
    currency_column: str | None = None
    date_format: str = "%Y-%m-%d"
    delimiter: str = ","
    encoding: str = "utf-8-sig"
    decimal_separator: str = "."
    group_separator: str | None = None
    amount_multiplier: int = 1
    amount_is_balance_change: bool = False
    id: UUID = field(default_factory=uuid4)
    created_at: datetime = field(default_factory=lambda: datetime.now(UTC))

    def __post_init__(self) -> None:
        if not self.name.strip():
            raise ValidationError("Import profile name cannot be empty.")
        if not self.date_column.strip() or not self.description_column.strip():
            raise ValidationError("Date and description columns are required.")
        has_signed_amount = self.amount_column is not None
        has_debit_credit = (
            self.debit_column is not None and self.credit_column is not None
        )
        if has_signed_amount == has_debit_credit:
            raise ValidationError(
                "Configure either a signed amount column or debit and credit columns."
            )
        if (self.debit_column is None) != (self.credit_column is None):
            raise ValidationError(
                "Debit and credit columns must be configured together."
            )
        configured_columns = [
            self.date_column,
            self.description_column,
            self.amount_column,
            self.debit_column,
            self.credit_column,
            self.external_id_column,
            self.currency_column,
        ]
        used_columns = [column for column in configured_columns if column is not None]
        if any(not column.strip() for column in used_columns):
            raise ValidationError("Mapped column names cannot be empty.")
        if len(used_columns) != len(set(used_columns)):
            raise ValidationError("Each CSV column can be mapped only once.")
        if len(self.delimiter) != 1 or self.delimiter in {'"', "\r", "\n"}:
            raise ValidationError("CSV delimiter must be one non-quote character.")
        if (
            len(self.decimal_separator) != 1
            or self.decimal_separator.isdigit()
            or self.decimal_separator in "+- \t\r\n"
        ):
            raise ValidationError("Decimal separator must be one character.")
        if self.group_separator is not None and (
            len(self.group_separator) != 1
            or self.group_separator.isdigit()
            or self.group_separator in "+- \t\r\n"
        ):
            raise ValidationError("Grouping separator must be one character.")
        if self.group_separator == self.decimal_separator:
            raise ValidationError("Decimal and grouping separators must be different.")
        if self.amount_multiplier not in {-1, 1}:
            raise ValidationError("Amount multiplier must be 1 or -1.")
        if not self.date_format:
            raise ValidationError("Date format cannot be empty.")


@dataclass(frozen=True, slots=True)
class BankImportCandidate:
    source_row_number: int
    raw_values: dict[str, Any]
    effective_date: date | None
    description: str | None
    amount: Decimal | None
    external_transaction_id: str | None
    currency_code: str
    fingerprint: str
    issues: tuple[str, ...] = ()
    suggested_operation: ImportOperation | None = None


@dataclass(frozen=True, slots=True)
class BankImportBatch:
    id: UUID
    workspace_id: UUID
    account_id: UUID
    profile_id: UUID
    profile_snapshot: dict[str, Any]
    file_id: UUID
    status: ImportBatchStatus
    file_sha256: str
    idempotency_key: UUID
    request_fingerprint: str
    created_at: datetime
    expires_at: datetime
    confirmed_at: datetime | None = None


@dataclass(frozen=True, slots=True)
class BankImportRow:
    id: UUID
    workspace_id: UUID
    batch_id: UUID
    source_row_number: int
    raw_values: dict[str, Any]
    effective_date: date | None
    description: str | None
    amount: Decimal | None
    external_transaction_id: str | None
    currency_code: str
    fingerprint: str
    status: ImportRowStatus
    issues: tuple[str, ...] = ()
    operation: ImportOperation | None = None
    resolution: ImportResolution = ImportResolution.PENDING
    category_id: UUID | None = None
    counter_account_id: UUID | None = None
    paired_row_id: UUID | None = None
    matched_entry_id: UUID | None = None
    refund_of_id: UUID | None = None
    category_rule_id: UUID | None = None
    categorization_source: str | None = None
    ledger_idempotency_key: UUID = field(default_factory=uuid4)
    created_at: datetime = field(default_factory=lambda: datetime.now(UTC))
    reviewed_at: datetime | None = None


@dataclass(frozen=True, slots=True)
class BankImportMatch:
    id: UUID
    workspace_id: UUID
    row_id: UUID
    kind: ImportMatchKind
    candidate_row_id: UUID | None = None
    candidate_entry_id: UUID | None = None
    evidence: dict[str, Any] = field(default_factory=dict)
    resolved: bool = False
    created_at: datetime = field(default_factory=lambda: datetime.now(UTC))


@dataclass(frozen=True, slots=True)
class BankImportEntryLink:
    id: UUID
    workspace_id: UUID
    row_id: UUID
    journal_entry_id: UUID
    account_id: UUID
    link_kind: str
    created_at: datetime = field(default_factory=lambda: datetime.now(UTC))


@dataclass(frozen=True, slots=True)
class BankImportConfirmation:
    id: UUID
    workspace_id: UUID
    batch_id: UUID
    idempotency_key: UUID
    request_fingerprint: str
    journal_entry_ids: tuple[UUID, ...]
    created_at: datetime = field(default_factory=lambda: datetime.now(UTC))


@dataclass(frozen=True, slots=True)
class BankImportRule:
    workspace_id: UUID
    name: str
    match_value: str
    match_mode: str
    category_id: UUID
    operation: ImportOperation
    priority: int = 100
    id: UUID = field(default_factory=uuid4)
    enabled: bool = True

    def __post_init__(self) -> None:
        if not self.name.strip() or not self.match_value.strip():
            raise ValidationError("Import rule name and match value are required.")
        if self.match_mode not in {"exact", "prefix", "contains"}:
            raise ValidationError("Unsupported deterministic import rule mode.")
        if self.operation not in {ImportOperation.INCOME, ImportOperation.EXPENSE}:
            raise ValidationError("Rules can categorize only income or expense rows.")


def normalize_description(value: str) -> str:
    return " ".join(unicodedata.normalize("NFKC", value).split())


def infer_operation(
    amount: Decimal, account_type: AccountType
) -> ImportOperation | None:
    if account_type == AccountType.ASSET:
        return ImportOperation.INCOME if amount > 0 else ImportOperation.EXPENSE
    if account_type == AccountType.LIABILITY and amount < 0:
        return ImportOperation.EXPENSE
    return None


def rule_matches(rule: BankImportRule, description: str) -> bool:
    actual = normalize_description(description).casefold()
    expected = normalize_description(rule.match_value).casefold()
    if rule.match_mode == "exact":
        return actual == expected
    if rule.match_mode == "prefix":
        return actual.startswith(expected)
    return expected in actual
