"""Create workspace-managed counter accounts.

Revision ID: 20261201_0004
Revises: 20261130_0003
Create Date: 2026-12-01
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20261201_0004"
down_revision: str | None = "20261130_0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "pf_accounts",
        sa.Column(
            "is_internal",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        ),
    )
    op.create_check_constraint(
        "ck_pf_internal_account_type",
        "pf_accounts",
        "is_internal IS FALSE OR account_type IN ('income', 'expense') OR "
        "(account_type = 'equity' AND account_subtype = 'opening_balance')",
    )
    op.create_index(
        "uq_pf_accounts_internal_type",
        "pf_accounts",
        ["workspace_id", "account_type"],
        unique=True,
        postgresql_where=sa.text("is_internal IS TRUE"),
    )

    op.execute(
        """
        UPDATE pf_accounts
        SET is_internal = TRUE
        WHERE account_type = 'equity'
          AND account_subtype = 'opening_balance'
        """
    )
    op.execute(
        """
        INSERT INTO pf_accounts (
            id, workspace_id, name, account_type, currency_id, is_internal
        )
        SELECT gen_random_uuid(), id, 'Internal income', 'income',
               functional_currency_id, TRUE
        FROM pf_workspaces
        ON CONFLICT DO NOTHING
        """
    )
    op.execute(
        """
        INSERT INTO pf_accounts (
            id, workspace_id, name, account_type, currency_id, is_internal
        )
        SELECT gen_random_uuid(), id, 'Internal expenses', 'expense',
               functional_currency_id, TRUE
        FROM pf_workspaces
        ON CONFLICT DO NOTHING
        """
    )
    op.execute(
        """
        INSERT INTO pf_accounts (
            id, workspace_id, name, account_type, account_subtype, currency_id,
            is_internal
        )
        SELECT gen_random_uuid(), w.id, 'Opening balances', 'equity',
               'opening_balance', w.functional_currency_id, TRUE
        FROM pf_workspaces w
        WHERE NOT EXISTS (
            SELECT 1
            FROM pf_accounts a
            WHERE a.workspace_id = w.id
              AND a.account_type = 'equity'
              AND a.account_subtype = 'opening_balance'
        )
        ON CONFLICT DO NOTHING
        """
    )


def downgrade() -> None:
    op.drop_index("uq_pf_accounts_internal_type", table_name="pf_accounts")
    op.drop_constraint("ck_pf_internal_account_type", "pf_accounts", type_="check")
    op.drop_column("pf_accounts", "is_internal")
