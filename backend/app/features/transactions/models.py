from datetime import date as DateType
from datetime import datetime
from decimal import Decimal
from enum import Enum
from uuid import UUID

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    Enum as SqlEnum,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Numeric,
    Text,
    Uuid,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class TransactionType(str, Enum):
    INCOME = "INCOME"
    EXPENSE = "EXPENSE"
    TRANSFER = "TRANSFER"


class Transaction(Base):
    __tablename__ = "transactions"

    id: Mapped[UUID] = mapped_column(
        Uuid,
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )

    user_id: Mapped[UUID] = mapped_column(
        Uuid,
        ForeignKey("users.id"),
        nullable=False,
    )

    type: Mapped[TransactionType] = mapped_column(
        SqlEnum(TransactionType, name="transaction_type"),
        nullable=False,
    )

    amount: Mapped[Decimal] = mapped_column(
        Numeric(24, 8),
        nullable=False,
    )

    source_account_id: Mapped[UUID | None] = mapped_column(Uuid)

    target_account_id: Mapped[UUID | None] = mapped_column(Uuid)

    category_id: Mapped[UUID | None] = mapped_column(Uuid)

    description: Mapped[str | None] = mapped_column(Text)

    date: Mapped[DateType] = mapped_column(
        Date,
        nullable=False,
        server_default=func.current_date(),
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
    )

    __table_args__ = (
        ForeignKeyConstraint(
            ["user_id", "source_account_id"],
            ["accounts.user_id", "accounts.id"],
        ),
        ForeignKeyConstraint(
            ["user_id", "target_account_id"],
            ["accounts.user_id", "accounts.id"],
        ),
        ForeignKeyConstraint(
            ["user_id", "category_id"],
            ["categories.user_id", "categories.id"],
        ),
        CheckConstraint(
            "amount > 0 AND amount <> 'NaN'::numeric"
        ),
        CheckConstraint(
            """
            (
                type = 'INCOME'
                AND source_account_id IS NULL
                AND target_account_id IS NOT NULL
            )
            OR
            (
                type = 'EXPENSE'
                AND source_account_id IS NOT NULL
                AND target_account_id IS NULL
            )
            OR
            (
                type = 'TRANSFER'
                AND source_account_id IS NOT NULL
                AND target_account_id IS NOT NULL
                AND source_account_id <> target_account_id
                AND category_id IS NULL
            )
            """,
            name="valid_transaction",
        ),
        Index(
            "idx_transactions_user_date",
            user_id,
            date.desc(),
        ),
        Index(
            "idx_transactions_source",
            "user_id",
            "source_account_id",
        ),
        Index(
            "idx_transactions_target",
            "user_id",
            "target_account_id",
        ),
        Index(
            "idx_transactions_category",
            "user_id",
            "category_id",
        ),
    )
