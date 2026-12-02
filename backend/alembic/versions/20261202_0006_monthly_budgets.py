"""Add persistent monthly category budgets.

Revision ID: 20261202_0006
Revises: 20261201_0005
Create Date: 2026-12-02
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20261202_0006"
down_revision: str | None = "20261201_0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "pf_monthly_budgets",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("workspace_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("category_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("month", sa.Date(), nullable=False),
        sa.Column("amount", sa.Numeric(precision=20, scale=8), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.CheckConstraint("amount > 0", name="ck_pf_monthly_budget_positive_amount"),
        sa.ForeignKeyConstraint(
            ["workspace_id"],
            ["identity_workspaces.id"],
            name="fk_pf_monthly_budget_workspace",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id", "category_id"],
            ["pf_categories.workspace_id", "pf_categories.id"],
            name="fk_pf_monthly_budget_category_same_workspace",
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "workspace_id",
            "category_id",
            "month",
            name="uq_pf_monthly_budget_workspace_category_month",
        ),
    )
    op.create_index(
        "ix_pf_monthly_budgets_workspace_month",
        "pf_monthly_budgets",
        ["workspace_id", "month"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_pf_monthly_budgets_workspace_month",
        table_name="pf_monthly_budgets",
    )
    op.drop_table("pf_monthly_budgets")
