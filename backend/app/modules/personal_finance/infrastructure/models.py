from datetime import date, datetime
from decimal import Decimal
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
    Numeric,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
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
        CheckConstraint(
            "reversal_of_id IS NULL OR reversal_of_id <> id",
            name="ck_pf_entry_not_self_reversal",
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
