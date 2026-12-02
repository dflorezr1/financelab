from datetime import date, datetime
from decimal import Decimal
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    LargeBinary,
    Numeric,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.types import Uuid

from app.db.base import Base


class CurrencyModel(Base):
    __tablename__ = "pf_currencies"
    __table_args__ = (
        CheckConstraint("minor_unit BETWEEN 0 AND 8", name="ck_pf_currency_minor_unit"),
        CheckConstraint("code ~ '^[A-Z]{3}$'", name="ck_pf_currency_iso_code"),
    )

    id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid4
    )
    code: Mapped[str] = mapped_column(String(3), nullable=False, unique=True)
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    minor_unit: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    enabled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )


class WorkspaceModel(Base):
    __tablename__ = "pf_workspaces"
    __table_args__ = (
        UniqueConstraint(
            "id", "functional_currency_id", name="uq_pf_workspace_currency"
        ),
    )

    id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey(
            "identity_workspaces.id",
            name="fk_pf_workspace_identity",
            ondelete="RESTRICT",
        ),
        primary_key=True,
        default=uuid4,
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    functional_currency_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey(
            "pf_currencies.id",
            name="fk_pf_workspace_functional_currency",
            ondelete="RESTRICT",
        ),
        nullable=False,
    )
    timezone: Mapped[str] = mapped_column(
        String(64), nullable=False, default="UTC", server_default="UTC"
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )


class AccountModel(Base):
    __tablename__ = "pf_accounts"
    __table_args__ = (
        UniqueConstraint("workspace_id", "id", name="uq_pf_account_workspace_id"),
        UniqueConstraint(
            "workspace_id", "id", "currency_id", name="uq_pf_account_workspace_currency"
        ),
        CheckConstraint(
            "account_type IN ('asset', 'liability', 'equity', 'income', 'expense')",
            name="ck_pf_account_type",
        ),
        CheckConstraint(
            "account_subtype IS NULL OR account_subtype IN "
            "('cash', 'checking', 'savings', 'brokerage', 'credit_card', "
            "'loan', 'mortgage', 'opening_balance', 'other')",
            name="ck_pf_account_subtype",
        ),
        CheckConstraint(
            "account_subtype IS NULL OR account_subtype = 'other' OR "
            "(account_type = 'asset' AND account_subtype IN "
            "('cash', 'checking', 'savings', 'brokerage')) OR "
            "(account_type = 'liability' AND account_subtype IN "
            "('credit_card', 'loan', 'mortgage')) OR "
            "(account_type = 'equity' AND account_subtype = 'opening_balance')",
            name="ck_pf_account_subtype_type",
        ),
        Index("ix_pf_accounts_workspace_archived", "workspace_id", "archived_at"),
        Index(
            "uq_pf_accounts_opening_equity",
            "workspace_id",
            unique=True,
            postgresql_where=text("account_subtype = 'opening_balance'"),
            sqlite_where=text("account_subtype = 'opening_balance'"),
        ),
        Index(
            "uq_pf_accounts_internal_type",
            "workspace_id",
            "account_type",
            unique=True,
            postgresql_where=text("is_internal IS TRUE"),
            sqlite_where=text("is_internal IS TRUE"),
        ),
        CheckConstraint(
            "is_internal IS FALSE OR account_type IN ('income', 'expense') OR "
            "(account_type = 'equity' AND account_subtype = 'opening_balance')",
            name="ck_pf_internal_account_type",
        ),
    )

    id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid4
    )
    workspace_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey(
            "identity_workspaces.id",
            name="fk_pf_account_workspace",
            ondelete="RESTRICT",
        ),
        nullable=False,
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    account_type: Mapped[str] = mapped_column(String(16), nullable=False)
    account_subtype: Mapped[str | None] = mapped_column(String(24))
    institution: Mapped[str | None] = mapped_column(String(160))
    is_internal: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    currency_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey(
            "pf_currencies.id", name="fk_pf_account_currency", ondelete="RESTRICT"
        ),
        nullable=False,
    )
    archived_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )


class CategoryModel(Base):
    __tablename__ = "pf_categories"
    __table_args__ = (
        UniqueConstraint("workspace_id", "id", name="uq_pf_category_workspace_id"),
        CheckConstraint("kind IN ('income', 'expense')", name="ck_pf_category_kind"),
        Index("ix_pf_categories_workspace_archived", "workspace_id", "archived_at"),
    )

    id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid4
    )
    workspace_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey(
            "identity_workspaces.id",
            name="fk_pf_category_workspace",
            ondelete="RESTRICT",
        ),
        nullable=False,
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    kind: Mapped[str] = mapped_column(String(16), nullable=False)
    archived_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )


class MonthlyBudgetModel(Base):
    __tablename__ = "pf_monthly_budgets"
    __table_args__ = (
        UniqueConstraint(
            "workspace_id",
            "category_id",
            "month",
            name="uq_pf_monthly_budget_workspace_category_month",
        ),
        ForeignKeyConstraint(
            ["workspace_id", "category_id"],
            ["pf_categories.workspace_id", "pf_categories.id"],
            name="fk_pf_monthly_budget_category_same_workspace",
            ondelete="RESTRICT",
        ),
        CheckConstraint("amount > 0", name="ck_pf_monthly_budget_positive_amount"),
        Index("ix_pf_monthly_budgets_workspace_month", "workspace_id", "month"),
    )

    id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid4
    )
    workspace_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey(
            "identity_workspaces.id",
            name="fk_pf_monthly_budget_workspace",
            ondelete="RESTRICT",
        ),
        nullable=False,
    )
    category_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), nullable=False)
    month: Mapped[date] = mapped_column(Date, nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(20, 8), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )


class JournalEntryModel(Base):
    __tablename__ = "pf_journal_entries"
    __table_args__ = (
        UniqueConstraint("workspace_id", "id", name="uq_pf_entry_workspace_id"),
        UniqueConstraint(
            "workspace_id", "idempotency_key", name="uq_pf_entry_idempotency_key"
        ),
        ForeignKeyConstraint(
            ["workspace_id", "reversal_of_id"],
            ["pf_journal_entries.workspace_id", "pf_journal_entries.id"],
            name="fk_pf_entry_reversal_same_workspace",
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["workspace_id", "opening_account_id"],
            ["pf_accounts.workspace_id", "pf_accounts.id"],
            name="fk_pf_entry_opening_account_same_workspace",
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["workspace_id", "refund_of_id"],
            ["pf_journal_entries.workspace_id", "pf_journal_entries.id"],
            name="fk_pf_entry_refund_same_workspace",
            ondelete="RESTRICT",
        ),
        CheckConstraint(
            "reversal_of_id IS NULL OR reversal_of_id <> id",
            name="ck_pf_entry_not_self_reversal",
        ),
        CheckConstraint(
            "refund_of_id IS NULL OR (refund_of_id <> id AND reversal_of_id IS NULL)",
            name="ck_pf_entry_not_self_refund",
        ),
        Index(
            "ix_pf_entries_workspace_effective_date",
            "workspace_id",
            text("effective_date DESC"),
            text("id DESC"),
        ),
        Index(
            "uq_pf_entries_single_reversal",
            "workspace_id",
            "reversal_of_id",
            unique=True,
            postgresql_where=text("reversal_of_id IS NOT NULL"),
            sqlite_where=text("reversal_of_id IS NOT NULL"),
        ),
        Index(
            "ix_pf_entries_workspace_opening_account",
            "workspace_id",
            "opening_account_id",
            postgresql_where=text("opening_account_id IS NOT NULL"),
        ),
        Index(
            "ix_pf_entries_workspace_refund",
            "workspace_id",
            "refund_of_id",
            postgresql_where=text("refund_of_id IS NOT NULL"),
            sqlite_where=text("opening_account_id IS NOT NULL"),
        ),
    )

    id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid4
    )
    workspace_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey(
            "identity_workspaces.id",
            name="fk_pf_entry_workspace",
            ondelete="RESTRICT",
        ),
        nullable=False,
    )
    reversal_of_id: Mapped[UUID | None] = mapped_column(Uuid(as_uuid=True))
    opening_account_id: Mapped[UUID | None] = mapped_column(Uuid(as_uuid=True))
    refund_of_id: Mapped[UUID | None] = mapped_column(Uuid(as_uuid=True))
    effective_date: Mapped[date] = mapped_column(Date, nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    created_txid: Mapped[int] = mapped_column(
        BigInteger, nullable=False, server_default=text("txid_current()")
    )
    idempotency_key: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        nullable=False,
        default=uuid4,
        server_default=text("gen_random_uuid()"),
    )
    request_fingerprint: Mapped[str | None] = mapped_column(String(64))


class PostingModel(Base):
    __tablename__ = "pf_postings"
    __table_args__ = (
        UniqueConstraint("workspace_id", "id", name="uq_pf_posting_workspace_id"),
        ForeignKeyConstraint(
            ["workspace_id"],
            ["identity_workspaces.id"],
            name="fk_pf_posting_workspace",
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["workspace_id", "journal_entry_id"],
            ["pf_journal_entries.workspace_id", "pf_journal_entries.id"],
            name="fk_pf_posting_entry_same_workspace",
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["workspace_id", "account_id", "currency_id"],
            ["pf_accounts.workspace_id", "pf_accounts.id", "pf_accounts.currency_id"],
            name="fk_pf_posting_account_workspace_currency",
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["workspace_id", "category_id"],
            ["pf_categories.workspace_id", "pf_categories.id"],
            name="fk_pf_posting_category_same_workspace",
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["currency_id"],
            ["pf_currencies.id"],
            name="fk_pf_posting_currency",
            ondelete="RESTRICT",
        ),
        CheckConstraint("amount <> 0", name="ck_pf_posting_nonzero_amount"),
        Index(
            "ix_pf_postings_workspace_account_entry",
            "workspace_id",
            "account_id",
            "journal_entry_id",
        ),
        Index(
            "ix_pf_postings_workspace_entry",
            "workspace_id",
            "journal_entry_id",
        ),
    )

    id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid4
    )
    workspace_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), nullable=False)
    journal_entry_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), nullable=False)
    account_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), nullable=False)
    category_id: Mapped[UUID | None] = mapped_column(Uuid(as_uuid=True))
    currency_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), nullable=False)
    amount: Mapped[Decimal] = mapped_column(
        Numeric(24, 8, asdecimal=True), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class BankImportProfileModel(Base):
    __tablename__ = "pf_bank_import_profiles"
    __table_args__ = (
        UniqueConstraint("workspace_id", "id", name="uq_pf_import_profile_workspace"),
        UniqueConstraint("workspace_id", "name", name="uq_pf_import_profile_name"),
        ForeignKeyConstraint(
            ["workspace_id"],
            ["identity_workspaces.id"],
            name="fk_pf_import_profile_workspace",
            ondelete="RESTRICT",
        ),
    )

    id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid4
    )
    workspace_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    configuration: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class BankImportFileModel(Base):
    __tablename__ = "pf_bank_import_files"
    __table_args__ = (
        UniqueConstraint("workspace_id", "id", name="uq_pf_import_file_workspace"),
        ForeignKeyConstraint(
            ["workspace_id"],
            ["identity_workspaces.id"],
            name="fk_pf_import_file_workspace",
            ondelete="RESTRICT",
        ),
        CheckConstraint(
            "byte_length = octet_length(content) AND octet_length(content) <= 10000000",
            name="ck_pf_import_file_max_size",
        ),
    )

    id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid4
    )
    workspace_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), nullable=False)
    filename: Mapped[str] = mapped_column(String(255), nullable=False)
    content: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
    sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    byte_length: Mapped[int] = mapped_column(BigInteger, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class BankImportBatchModel(Base):
    __tablename__ = "pf_bank_import_batches"
    __table_args__ = (
        UniqueConstraint("workspace_id", "id", name="uq_pf_import_batch_workspace"),
        UniqueConstraint(
            "workspace_id", "idempotency_key", name="uq_pf_import_batch_idempotency"
        ),
        ForeignKeyConstraint(
            ["workspace_id"],
            ["identity_workspaces.id"],
            name="fk_pf_import_batch_workspace",
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["workspace_id", "account_id"],
            ["pf_accounts.workspace_id", "pf_accounts.id"],
            name="fk_pf_import_batch_account",
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["workspace_id", "profile_id"],
            ["pf_bank_import_profiles.workspace_id", "pf_bank_import_profiles.id"],
            name="fk_pf_import_batch_profile",
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["workspace_id", "file_id"],
            ["pf_bank_import_files.workspace_id", "pf_bank_import_files.id"],
            name="fk_pf_import_batch_file",
            ondelete="RESTRICT",
        ),
        CheckConstraint(
            "status IN ('preview', 'partially_confirmed', 'confirmed', "
            "'cancelled', 'expired')",
            name="ck_pf_import_batch_status",
        ),
        Index(
            "ix_pf_import_batches_workspace_expiry",
            "workspace_id",
            "status",
            "expires_at",
        ),
        Index(
            "ix_pf_import_batches_file_account",
            "workspace_id",
            "account_id",
            "file_sha256",
        ),
    )

    id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid4
    )
    workspace_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), nullable=False)
    account_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), nullable=False)
    profile_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), nullable=False)
    profile_snapshot: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    file_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), nullable=False)
    file_sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, server_default=text("'preview'")
    )
    idempotency_key: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), nullable=False, default=uuid4
    )
    request_fingerprint: Mapped[str] = mapped_column(String(64), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class BankImportConfirmationModel(Base):
    __tablename__ = "pf_bank_import_confirmations"
    __table_args__ = (
        UniqueConstraint(
            "workspace_id", "id", name="uq_pf_import_confirmation_workspace"
        ),
        UniqueConstraint(
            "workspace_id",
            "idempotency_key",
            name="uq_pf_import_confirmation_idempotency",
        ),
        ForeignKeyConstraint(
            ["workspace_id", "batch_id"],
            ["pf_bank_import_batches.workspace_id", "pf_bank_import_batches.id"],
            name="fk_pf_import_confirmation_batch",
            ondelete="RESTRICT",
        ),
    )

    id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid4
    )
    workspace_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), nullable=False)
    batch_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), nullable=False)
    idempotency_key: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), nullable=False)
    request_fingerprint: Mapped[str] = mapped_column(String(64), nullable=False)
    journal_entry_ids: Mapped[list[str]] = mapped_column(JSONB, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class BankImportRuleModel(Base):
    __tablename__ = "pf_bank_import_rules"
    __table_args__ = (
        UniqueConstraint("workspace_id", "id", name="uq_pf_import_rule_workspace"),
        ForeignKeyConstraint(
            ["workspace_id"],
            ["identity_workspaces.id"],
            name="fk_pf_import_rule_workspace",
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["workspace_id", "category_id"],
            ["pf_categories.workspace_id", "pf_categories.id"],
            name="fk_pf_import_rule_category",
            ondelete="RESTRICT",
        ),
        CheckConstraint(
            "match_mode IN ('exact', 'prefix', 'contains')",
            name="ck_pf_import_rule_mode",
        ),
        CheckConstraint(
            "operation IN ('income', 'expense')",
            name="ck_pf_import_rule_operation",
        ),
        Index(
            "ix_pf_import_rules_workspace_priority",
            "workspace_id",
            "enabled",
            "priority",
        ),
    )

    id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid4
    )
    workspace_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    match_value: Mapped[str] = mapped_column(String(255), nullable=False)
    match_mode: Mapped[str] = mapped_column(String(16), nullable=False)
    category_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), nullable=False)
    operation: Mapped[str] = mapped_column(String(16), nullable=False)
    priority: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=100)
    enabled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=text("true")
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class BankImportRowModel(Base):
    __tablename__ = "pf_bank_import_rows"
    __table_args__ = (
        UniqueConstraint("workspace_id", "id", name="uq_pf_import_row_workspace"),
        UniqueConstraint(
            "workspace_id",
            "batch_id",
            "source_row_number",
            name="uq_pf_import_row_source",
        ),
        ForeignKeyConstraint(
            ["workspace_id", "batch_id"],
            ["pf_bank_import_batches.workspace_id", "pf_bank_import_batches.id"],
            name="fk_pf_import_row_batch",
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["workspace_id", "category_id"],
            ["pf_categories.workspace_id", "pf_categories.id"],
            name="fk_pf_import_row_category",
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["workspace_id", "counter_account_id"],
            ["pf_accounts.workspace_id", "pf_accounts.id"],
            name="fk_pf_import_row_counter_account",
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["workspace_id", "paired_row_id"],
            ["pf_bank_import_rows.workspace_id", "pf_bank_import_rows.id"],
            name="fk_pf_import_row_pair",
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["workspace_id", "matched_entry_id"],
            ["pf_journal_entries.workspace_id", "pf_journal_entries.id"],
            name="fk_pf_import_row_matched_entry",
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["workspace_id", "refund_of_id"],
            ["pf_journal_entries.workspace_id", "pf_journal_entries.id"],
            name="fk_pf_import_row_refund_entry",
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["workspace_id", "category_rule_id"],
            ["pf_bank_import_rules.workspace_id", "pf_bank_import_rules.id"],
            name="fk_pf_import_row_category_rule",
            ondelete="RESTRICT",
        ),
        CheckConstraint(
            "status IN ('invalid', 'needs_review', 'excluded', 'posted', 'reconciled')",
            name="ck_pf_import_row_status",
        ),
        CheckConstraint(
            "resolution IN ('pending', 'create', 'link_existing', 'exclude')",
            name="ck_pf_import_row_resolution",
        ),
        CheckConstraint(
            "operation IS NULL OR operation IN "
            "('income', 'expense', 'transfer', 'refund')",
            name="ck_pf_import_row_operation",
        ),
        Index(
            "ix_pf_import_rows_workspace_fingerprint",
            "workspace_id",
            "fingerprint",
        ),
        Index(
            "ix_pf_import_rows_workspace_transaction_id",
            "workspace_id",
            "external_transaction_id",
        ),
        Index(
            "ix_pf_import_rows_workspace_review",
            "workspace_id",
            "batch_id",
            "status",
        ),
    )

    id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid4
    )
    workspace_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), nullable=False)
    batch_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), nullable=False)
    source_row_number: Mapped[int] = mapped_column(BigInteger, nullable=False)
    raw_values: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    effective_date: Mapped[date | None] = mapped_column(Date)
    description: Mapped[str | None] = mapped_column(Text)
    amount: Mapped[Decimal | None] = mapped_column(Numeric(24, 8, asdecimal=True))
    external_transaction_id: Mapped[str | None] = mapped_column(String(255))
    currency_code: Mapped[str] = mapped_column(String(3), nullable=False)
    fingerprint: Mapped[str] = mapped_column(String(64), nullable=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False)
    issues: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    operation: Mapped[str | None] = mapped_column(String(16))
    resolution: Mapped[str] = mapped_column(
        String(24), nullable=False, server_default=text("'pending'")
    )
    category_id: Mapped[UUID | None] = mapped_column(Uuid(as_uuid=True))
    counter_account_id: Mapped[UUID | None] = mapped_column(Uuid(as_uuid=True))
    paired_row_id: Mapped[UUID | None] = mapped_column(Uuid(as_uuid=True))
    matched_entry_id: Mapped[UUID | None] = mapped_column(Uuid(as_uuid=True))
    refund_of_id: Mapped[UUID | None] = mapped_column(Uuid(as_uuid=True))
    category_rule_id: Mapped[UUID | None] = mapped_column(Uuid(as_uuid=True))
    categorization_source: Mapped[str | None] = mapped_column(String(16))
    ledger_idempotency_key: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), nullable=False, default=uuid4
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class BankImportMatchModel(Base):
    __tablename__ = "pf_bank_import_matches"
    __table_args__ = (
        UniqueConstraint("workspace_id", "id", name="uq_pf_import_match_workspace"),
        UniqueConstraint(
            "workspace_id", "row_id", "match_key", name="uq_pf_import_match_key"
        ),
        ForeignKeyConstraint(
            ["workspace_id", "row_id"],
            ["pf_bank_import_rows.workspace_id", "pf_bank_import_rows.id"],
            name="fk_pf_import_match_row",
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["workspace_id", "candidate_row_id"],
            ["pf_bank_import_rows.workspace_id", "pf_bank_import_rows.id"],
            name="fk_pf_import_match_candidate_row",
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["workspace_id", "candidate_entry_id"],
            ["pf_journal_entries.workspace_id", "pf_journal_entries.id"],
            name="fk_pf_import_match_candidate_entry",
            ondelete="RESTRICT",
        ),
        CheckConstraint(
            "kind IN "
            "('duplicate_row', 'existing_entry', 'transfer_row', 'refund_entry')",
            name="ck_pf_import_match_kind",
        ),
        CheckConstraint(
            "(candidate_row_id IS NOT NULL AND candidate_entry_id IS NULL) OR "
            "(candidate_row_id IS NULL AND candidate_entry_id IS NOT NULL)",
            name="ck_pf_import_match_target",
        ),
        Index(
            "ix_pf_import_matches_workspace_row",
            "workspace_id",
            "row_id",
            "resolved",
        ),
    )

    id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid4
    )
    workspace_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), nullable=False)
    row_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), nullable=False)
    candidate_row_id: Mapped[UUID | None] = mapped_column(Uuid(as_uuid=True))
    candidate_entry_id: Mapped[UUID | None] = mapped_column(Uuid(as_uuid=True))
    kind: Mapped[str] = mapped_column(String(24), nullable=False)
    match_key: Mapped[str] = mapped_column(String(100), nullable=False)
    evidence: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    resolved: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class BankImportEntryLinkModel(Base):
    __tablename__ = "pf_bank_import_entry_links"
    __table_args__ = (
        UniqueConstraint("workspace_id", "id", name="uq_pf_import_link_workspace"),
        UniqueConstraint("workspace_id", "row_id", name="uq_pf_import_link_source_row"),
        UniqueConstraint(
            "workspace_id",
            "journal_entry_id",
            "account_id",
            name="uq_pf_import_link_ledger_side",
        ),
        ForeignKeyConstraint(
            ["workspace_id", "row_id"],
            ["pf_bank_import_rows.workspace_id", "pf_bank_import_rows.id"],
            name="fk_pf_import_link_row",
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["workspace_id", "journal_entry_id"],
            ["pf_journal_entries.workspace_id", "pf_journal_entries.id"],
            name="fk_pf_import_link_entry",
            ondelete="RESTRICT",
        ),
        ForeignKeyConstraint(
            ["workspace_id", "account_id"],
            ["pf_accounts.workspace_id", "pf_accounts.id"],
            name="fk_pf_import_link_account",
            ondelete="RESTRICT",
        ),
        CheckConstraint(
            "link_kind IN ('created', 'reconciled_existing', 'transfer_counterpart')",
            name="ck_pf_import_link_kind",
        ),
    )

    id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid4
    )
    workspace_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), nullable=False)
    row_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), nullable=False)
    journal_entry_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), nullable=False)
    account_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), nullable=False)
    link_kind: Mapped[str] = mapped_column(String(24), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
