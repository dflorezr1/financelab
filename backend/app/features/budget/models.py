from datetime import date
from decimal import Decimal
from uuid import UUID

from sqlalchemy import (
    CheckConstraint,
    Date,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Numeric,
    UniqueConstraint,
    Uuid,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class Budget(Base):
    __tablename__ = "budgets"

    __table_args__ = (
        ForeignKeyConstraint(
            ["user_id", "category_id"],
            ["categories.user_id", "categories.id"],
        ),
        UniqueConstraint("user_id", "category_id", "month"),
        CheckConstraint(
            "limit_amount >= 0 AND limit_amount <> 'NaN'::numeric"
        ),
        CheckConstraint("EXTRACT(DAY FROM month) = 1"),
        Index("idx_budgets_user_month", "user_id", "month"),
    )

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

    category_id: Mapped[UUID] = mapped_column(
        Uuid,
        nullable=False,
    )

    month: Mapped[date] = mapped_column(
        Date,
        nullable=False,
    )

    limit_amount: Mapped[Decimal] = mapped_column(
        Numeric(24, 8),
        nullable=False,
    )
