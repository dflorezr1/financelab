from datetime import date, datetime
from decimal import Decimal
from uuid import UUID
from sqlalchemy import case, or_, select
from sqlalchemy.orm import column_property

from app.features.transactions.models import Transaction

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Numeric,
    String,
    UniqueConstraint,
    Uuid,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class Account(Base):
    __tablename__ = "accounts"

    __table_args__ = (
        UniqueConstraint("user_id", "id"),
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

    name: Mapped[str] = mapped_column(String(100), nullable=False)

    type: Mapped[str] = mapped_column(String(30), nullable=False)

    currency: Mapped[str] = mapped_column(
        String(3),
        nullable=False,
        server_default=text("'EUR'"),
    )

    icon: Mapped[str | None] = mapped_column(String(100))

    initial_balance: Mapped[Decimal] = mapped_column(
        Numeric(24, 8),
        nullable=False,
        server_default=text("0"),
    )

    initial_balance_date: Mapped[date] = mapped_column(
        Date,
        nullable=False,
        server_default=func.current_date(),
    )

    is_archived: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        server_default=text("false"),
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

    balance: Mapped[Decimal] = column_property(
        initial_balance
        + select(
            func.coalesce(
                func.sum(
                    case(
                        (
                            Transaction.target_account_id == id,
                            Transaction.amount,
                        ),
                        else_=-Transaction.amount,
                    )
                ),
                0,
            )
        )
        .where(
            Transaction.user_id == user_id,
            or_(
                Transaction.source_account_id == id,
                Transaction.target_account_id == id,
            ),
            Transaction.date >= initial_balance_date,
            Transaction.date <= func.current_date(),
        )
        .correlate_except(Transaction)
        .scalar_subquery()
    )
