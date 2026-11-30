"""Create the Personal Finance double-entry ledger.

Revision ID: 20261130_0001
Revises:
Create Date: 2026-11-30
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20261130_0001"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "pf_currencies",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("code", sa.String(3), nullable=False, unique=True),
        sa.Column("name", sa.String(80), nullable=False),
        sa.Column("minor_unit", sa.SmallInteger(), nullable=False),
        sa.Column("enabled", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.CheckConstraint(
            "minor_unit BETWEEN 0 AND 8", name="ck_pf_currency_minor_unit"
        ),
        sa.CheckConstraint("code ~ '^[A-Z]{3}$'", name="ck_pf_currency_iso_code"),
    )
    op.create_table(
        "pf_workspaces",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("functional_currency_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("timezone", sa.String(64), nullable=False, server_default="UTC"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.ForeignKeyConstraint(
            ["functional_currency_id"],
            ["pf_currencies.id"],
            name="fk_pf_workspace_functional_currency",
            ondelete="RESTRICT",
        ),
        sa.UniqueConstraint(
            "id", "functional_currency_id", name="uq_pf_workspace_currency"
        ),
    )
    op.create_table(
        "pf_accounts",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("workspace_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("account_type", sa.String(16), nullable=False),
        sa.Column("account_subtype", sa.String(24)),
        sa.Column("institution", sa.String(160)),
        sa.Column("currency_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True)),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id"],
            ["pf_workspaces.id"],
            name="fk_pf_account_workspace",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["currency_id"],
            ["pf_currencies.id"],
            name="fk_pf_account_currency",
            ondelete="RESTRICT",
        ),
        sa.UniqueConstraint("workspace_id", "id", name="uq_pf_account_workspace_id"),
        sa.UniqueConstraint(
            "workspace_id",
            "id",
            "currency_id",
            name="uq_pf_account_workspace_currency",
        ),
        sa.CheckConstraint(
            "account_type IN ('asset', 'liability', 'equity', 'income', 'expense')",
            name="ck_pf_account_type",
        ),
        sa.CheckConstraint(
            "account_subtype IS NULL OR account_subtype IN "
            "('cash', 'checking', 'savings', 'brokerage', 'credit_card', "
            "'loan', 'opening_balance', 'other')",
            name="ck_pf_account_subtype",
        ),
        sa.CheckConstraint(
            "account_subtype IS NULL OR account_subtype = 'other' OR "
            "(account_type = 'asset' AND account_subtype IN "
            "('cash', 'checking', 'savings', 'brokerage')) OR "
            "(account_type = 'liability' AND account_subtype IN "
            "('credit_card', 'loan')) OR "
            "(account_type = 'equity' AND account_subtype = 'opening_balance')",
            name="ck_pf_account_subtype_type",
        ),
    )
    op.create_index(
        "ix_pf_accounts_workspace_archived",
        "pf_accounts",
        ["workspace_id", "archived_at"],
    )
    op.create_index(
        "uq_pf_accounts_opening_equity",
        "pf_accounts",
        ["workspace_id"],
        unique=True,
        postgresql_where=sa.text("account_subtype = 'opening_balance'"),
    )
    op.create_table(
        "pf_categories",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("workspace_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("kind", sa.String(16), nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True)),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id"],
            ["pf_workspaces.id"],
            name="fk_pf_category_workspace",
            ondelete="RESTRICT",
        ),
        sa.UniqueConstraint("workspace_id", "id", name="uq_pf_category_workspace_id"),
        sa.CheckConstraint("kind IN ('income', 'expense')", name="ck_pf_category_kind"),
    )
    op.create_index(
        "ix_pf_categories_workspace_archived",
        "pf_categories",
        ["workspace_id", "archived_at"],
    )
    op.create_table(
        "pf_journal_entries",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("workspace_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("reversal_of_id", sa.Uuid(as_uuid=True)),
        sa.Column("effective_date", sa.Date(), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column(
            "created_txid",
            sa.BigInteger(),
            nullable=False,
            server_default=sa.text("txid_current()"),
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id"],
            ["pf_workspaces.id"],
            name="fk_pf_entry_workspace",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id", "reversal_of_id"],
            ["pf_journal_entries.workspace_id", "pf_journal_entries.id"],
            name="fk_pf_entry_reversal_same_workspace",
            ondelete="RESTRICT",
        ),
        sa.UniqueConstraint("workspace_id", "id", name="uq_pf_entry_workspace_id"),
        sa.CheckConstraint(
            "reversal_of_id IS NULL OR reversal_of_id <> id",
            name="ck_pf_entry_not_self_reversal",
        ),
    )
    op.create_index(
        "ix_pf_entries_workspace_effective_date",
        "pf_journal_entries",
        ["workspace_id", sa.text("effective_date DESC"), sa.text("id DESC")],
    )
    op.create_index(
        "uq_pf_entries_single_reversal",
        "pf_journal_entries",
        ["workspace_id", "reversal_of_id"],
        unique=True,
        postgresql_where=sa.text("reversal_of_id IS NOT NULL"),
    )
    op.create_table(
        "pf_postings",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("workspace_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("journal_entry_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("account_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("category_id", sa.Uuid(as_uuid=True)),
        sa.Column("currency_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("amount", sa.Numeric(24, 8), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id"],
            ["pf_workspaces.id"],
            name="fk_pf_posting_workspace",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id", "journal_entry_id"],
            ["pf_journal_entries.workspace_id", "pf_journal_entries.id"],
            name="fk_pf_posting_entry_same_workspace",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id", "account_id", "currency_id"],
            [
                "pf_accounts.workspace_id",
                "pf_accounts.id",
                "pf_accounts.currency_id",
            ],
            name="fk_pf_posting_account_workspace_currency",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id", "category_id"],
            ["pf_categories.workspace_id", "pf_categories.id"],
            name="fk_pf_posting_category_same_workspace",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["currency_id"],
            ["pf_currencies.id"],
            name="fk_pf_posting_currency",
            ondelete="RESTRICT",
        ),
        sa.UniqueConstraint("workspace_id", "id", name="uq_pf_posting_workspace_id"),
        sa.CheckConstraint("amount <> 0", name="ck_pf_posting_nonzero_amount"),
    )
    op.create_index(
        "ix_pf_postings_workspace_account_entry",
        "pf_postings",
        ["workspace_id", "account_id", "journal_entry_id"],
    )
    op.create_index(
        "ix_pf_postings_workspace_entry",
        "pf_postings",
        ["workspace_id", "journal_entry_id"],
    )

    op.execute(
        """
        INSERT INTO pf_currencies (id, code, name, minor_unit, enabled)
        VALUES (
            '00000000-0000-0000-0000-000000000001',
            'EUR',
            'Euro',
            2,
            TRUE
        )
        ON CONFLICT (code) DO UPDATE
        SET name = EXCLUDED.name,
            minor_unit = EXCLUDED.minor_unit,
            enabled = EXCLUDED.enabled
        """
    )
    op.execute(
        """
        CREATE FUNCTION pf_assert_journal_entry_balanced()
        RETURNS trigger
        LANGUAGE plpgsql
        AS $$
        DECLARE
            target_workspace_id UUID;
            target_entry_id UUID;
            posting_count BIGINT;
            entry_txid BIGINT;
        BEGIN
            IF TG_TABLE_NAME = 'pf_journal_entries' THEN
                target_workspace_id := NEW.workspace_id;
                target_entry_id := NEW.id;
            ELSE
                target_workspace_id := NEW.workspace_id;
                target_entry_id := NEW.journal_entry_id;
            END IF;

            SELECT created_txid
            INTO entry_txid
            FROM pf_journal_entries
            WHERE workspace_id = target_workspace_id
              AND id = target_entry_id;

            IF entry_txid IS DISTINCT FROM txid_current() THEN
                RAISE EXCEPTION 'Postings must be inserted with their journal entry'
                    USING ERRCODE = '23514',
                          CONSTRAINT = 'ck_pf_journal_entry_atomic';
            END IF;

            SELECT COUNT(*)
            INTO posting_count
            FROM pf_postings
            WHERE workspace_id = target_workspace_id
              AND journal_entry_id = target_entry_id;

            IF posting_count < 2 THEN
                RAISE EXCEPTION 'Journal entry requires at least two postings'
                    USING ERRCODE = '23514',
                          CONSTRAINT = 'ck_pf_journal_entry_balanced';
            END IF;

            IF EXISTS (
                SELECT currency_id
                FROM pf_postings
                WHERE workspace_id = target_workspace_id
                  AND journal_entry_id = target_entry_id
                GROUP BY currency_id
                HAVING SUM(amount) <> 0
            ) THEN
                RAISE EXCEPTION 'Journal entry postings must balance per currency'
                    USING ERRCODE = '23514',
                          CONSTRAINT = 'ck_pf_journal_entry_balanced';
            END IF;

            IF EXISTS (
                SELECT 1
                FROM pf_postings p
                JOIN pf_accounts a
                  ON a.workspace_id = p.workspace_id
                 AND a.id = p.account_id
                 AND a.currency_id = p.currency_id
                JOIN pf_journal_entries e
                  ON e.workspace_id = p.workspace_id
                 AND e.id = p.journal_entry_id
                LEFT JOIN pf_categories c
                  ON c.workspace_id = p.workspace_id
                 AND c.id = p.category_id
                WHERE p.workspace_id = target_workspace_id
                  AND p.journal_entry_id = target_entry_id
                  AND (
                    (a.archived_at IS NOT NULL AND e.reversal_of_id IS NULL)
                    OR (
                        p.category_id IS NOT NULL
                        AND (
                            a.account_type NOT IN ('income', 'expense')
                            OR c.kind <> a.account_type
                            OR (c.archived_at IS NOT NULL AND e.reversal_of_id IS NULL)
                        )
                    )
                  )
            ) THEN
                RAISE EXCEPTION 'Posting violates account or category state'
                    USING ERRCODE = '23514',
                          CONSTRAINT = 'ck_pf_posting_account_category';
            END IF;

            RETURN NULL;
        END;
        $$;
        """
    )
    op.execute(
        """
        CREATE CONSTRAINT TRIGGER pf_entry_balance_on_entry_insert
        AFTER INSERT ON pf_journal_entries
        DEFERRABLE INITIALLY DEFERRED
        FOR EACH ROW EXECUTE FUNCTION pf_assert_journal_entry_balanced()
        """
    )
    op.execute(
        """
        CREATE CONSTRAINT TRIGGER pf_entry_balance_on_posting_insert
        AFTER INSERT ON pf_postings
        DEFERRABLE INITIALLY DEFERRED
        FOR EACH ROW EXECUTE FUNCTION pf_assert_journal_entry_balanced()
        """
    )
    op.execute(
        """
        CREATE FUNCTION pf_reject_ledger_mutation()
        RETURNS trigger
        LANGUAGE plpgsql
        AS $$
        BEGIN
            RAISE EXCEPTION 'Posted journal entries and postings are immutable'
                USING ERRCODE = '55000';
        END;
        $$;
        """
    )
    op.execute(
        """
        CREATE TRIGGER pf_journal_entries_immutable
        BEFORE UPDATE OR DELETE ON pf_journal_entries
        FOR EACH ROW EXECUTE FUNCTION pf_reject_ledger_mutation()
        """
    )
    op.execute(
        """
        CREATE TRIGGER pf_postings_immutable
        BEFORE UPDATE OR DELETE ON pf_postings
        FOR EACH ROW EXECUTE FUNCTION pf_reject_ledger_mutation()
        """
    )


def downgrade() -> None:
    op.execute("DROP TRIGGER IF EXISTS pf_postings_immutable ON pf_postings")
    op.execute(
        "DROP TRIGGER IF EXISTS pf_journal_entries_immutable ON pf_journal_entries"
    )
    op.execute(
        "DROP TRIGGER IF EXISTS pf_entry_balance_on_posting_insert ON pf_postings"
    )
    op.execute(
        "DROP TRIGGER IF EXISTS pf_entry_balance_on_entry_insert ON pf_journal_entries"
    )
    op.execute("DROP FUNCTION IF EXISTS pf_reject_ledger_mutation()")
    op.execute("DROP FUNCTION IF EXISTS pf_assert_journal_entry_balanced()")
    op.drop_table("pf_postings")
    op.drop_index("uq_pf_entries_single_reversal", table_name="pf_journal_entries")
    op.drop_index(
        "ix_pf_entries_workspace_effective_date", table_name="pf_journal_entries"
    )
    op.drop_table("pf_journal_entries")
    op.drop_index("ix_pf_categories_workspace_archived", table_name="pf_categories")
    op.drop_table("pf_categories")
    op.drop_index("uq_pf_accounts_opening_equity", table_name="pf_accounts")
    op.drop_index("ix_pf_accounts_workspace_archived", table_name="pf_accounts")
    op.drop_table("pf_accounts")
    op.drop_table("pf_workspaces")
    op.drop_table("pf_currencies")
