"""Add staged bank imports and linked expense refunds.

Revision ID: 20261201_0005
Revises: 20261201_0004
Create Date: 2026-12-01
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "20261201_0005"
down_revision: str | None = "20261201_0004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "pf_journal_entries",
        sa.Column("refund_of_id", sa.Uuid(as_uuid=True), nullable=True),
    )
    op.create_foreign_key(
        "fk_pf_entry_refund_same_workspace",
        "pf_journal_entries",
        "pf_journal_entries",
        ["workspace_id", "refund_of_id"],
        ["workspace_id", "id"],
        ondelete="RESTRICT",
    )
    op.create_check_constraint(
        "ck_pf_entry_not_self_refund",
        "pf_journal_entries",
        "refund_of_id IS NULL OR (refund_of_id <> id AND reversal_of_id IS NULL)",
    )
    op.create_index(
        "ix_pf_entries_workspace_refund",
        "pf_journal_entries",
        ["workspace_id", "refund_of_id"],
        postgresql_where=sa.text("refund_of_id IS NOT NULL"),
    )

    op.create_table(
        "pf_bank_import_profiles",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("workspace_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("configuration", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id"],
            ["identity_workspaces.id"],
            name="fk_pf_import_profile_workspace",
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "workspace_id", "id", name="uq_pf_import_profile_workspace"
        ),
        sa.UniqueConstraint(
            "workspace_id", "name", name="uq_pf_import_profile_name"
        ),
    )
    op.create_table(
        "pf_bank_import_files",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("workspace_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("filename", sa.String(length=255), nullable=False),
        sa.Column("content", sa.LargeBinary(), nullable=False),
        sa.Column("sha256", sa.String(length=64), nullable=False),
        sa.Column("byte_length", sa.BigInteger(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.CheckConstraint(
            "byte_length = octet_length(content) AND octet_length(content) <= 10000000",
            name="ck_pf_import_file_max_size",
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id"],
            ["identity_workspaces.id"],
            name="fk_pf_import_file_workspace",
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("workspace_id", "id", name="uq_pf_import_file_workspace"),
    )
    op.create_table(
        "pf_bank_import_rules",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("workspace_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("match_value", sa.String(length=255), nullable=False),
        sa.Column("match_mode", sa.String(length=16), nullable=False),
        sa.Column("category_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("operation", sa.String(length=16), nullable=False),
        sa.Column("priority", sa.SmallInteger(), nullable=False),
        sa.Column(
            "enabled",
            sa.Boolean(),
            server_default=sa.true(),
            nullable=False,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.CheckConstraint(
            "match_mode IN ('exact', 'prefix', 'contains')",
            name="ck_pf_import_rule_mode",
        ),
        sa.CheckConstraint(
            "operation IN ('income', 'expense')",
            name="ck_pf_import_rule_operation",
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id", "category_id"],
            ["pf_categories.workspace_id", "pf_categories.id"],
            name="fk_pf_import_rule_category",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id"],
            ["identity_workspaces.id"],
            name="fk_pf_import_rule_workspace",
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("workspace_id", "id", name="uq_pf_import_rule_workspace"),
    )
    op.create_index(
        "ix_pf_import_rules_workspace_priority",
        "pf_bank_import_rules",
        ["workspace_id", "enabled", "priority"],
    )
    op.create_table(
        "pf_bank_import_batches",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("workspace_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("account_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("profile_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column(
            "profile_snapshot",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
        ),
        sa.Column("file_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("file_sha256", sa.String(length=64), nullable=False),
        sa.Column(
            "status",
            sa.String(length=24),
            server_default=sa.text("'preview'"),
            nullable=False,
        ),
        sa.Column("idempotency_key", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("request_fingerprint", sa.String(length=64), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("confirmed_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "status IN ('preview', 'partially_confirmed', 'confirmed', "
            "'cancelled', 'expired')",
            name="ck_pf_import_batch_status",
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id", "account_id"],
            ["pf_accounts.workspace_id", "pf_accounts.id"],
            name="fk_pf_import_batch_account",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id", "file_id"],
            ["pf_bank_import_files.workspace_id", "pf_bank_import_files.id"],
            name="fk_pf_import_batch_file",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id", "profile_id"],
            ["pf_bank_import_profiles.workspace_id", "pf_bank_import_profiles.id"],
            name="fk_pf_import_batch_profile",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id"],
            ["identity_workspaces.id"],
            name="fk_pf_import_batch_workspace",
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "workspace_id", "id", name="uq_pf_import_batch_workspace"
        ),
        sa.UniqueConstraint(
            "workspace_id", "idempotency_key", name="uq_pf_import_batch_idempotency"
        ),
    )
    op.create_index(
        "ix_pf_import_batches_workspace_expiry",
        "pf_bank_import_batches",
        ["workspace_id", "status", "expires_at"],
    )
    op.create_index(
        "ix_pf_import_batches_file_account",
        "pf_bank_import_batches",
        ["workspace_id", "account_id", "file_sha256"],
    )
    op.create_table(
        "pf_bank_import_confirmations",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("workspace_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("batch_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("idempotency_key", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("request_fingerprint", sa.String(length=64), nullable=False),
        sa.Column(
            "journal_entry_ids",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id", "batch_id"],
            ["pf_bank_import_batches.workspace_id", "pf_bank_import_batches.id"],
            name="fk_pf_import_confirmation_batch",
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "workspace_id", "id", name="uq_pf_import_confirmation_workspace"
        ),
        sa.UniqueConstraint(
            "workspace_id",
            "idempotency_key",
            name="uq_pf_import_confirmation_idempotency",
        ),
    )
    op.create_table(
        "pf_bank_import_rows",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("workspace_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("batch_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("source_row_number", sa.BigInteger(), nullable=False),
        sa.Column("raw_values", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("effective_date", sa.Date(), nullable=True),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("amount", sa.Numeric(precision=24, scale=8), nullable=True),
        sa.Column("external_transaction_id", sa.String(length=255), nullable=True),
        sa.Column("currency_code", sa.String(length=3), nullable=False),
        sa.Column("fingerprint", sa.String(length=64), nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False),
        sa.Column("issues", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("operation", sa.String(length=16), nullable=True),
        sa.Column(
            "resolution",
            sa.String(length=24),
            server_default=sa.text("'pending'"),
            nullable=False,
        ),
        sa.Column("category_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("counter_account_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("paired_row_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("matched_entry_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("refund_of_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("category_rule_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("categorization_source", sa.String(length=16), nullable=True),
        sa.Column("ledger_idempotency_key", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "status IN ('invalid', 'needs_review', 'excluded', 'posted', 'reconciled')",
            name="ck_pf_import_row_status",
        ),
        sa.CheckConstraint(
            "resolution IN ('pending', 'create', 'link_existing', 'exclude')",
            name="ck_pf_import_row_resolution",
        ),
        sa.CheckConstraint(
            "operation IS NULL OR operation IN ('income', 'expense', 'transfer', 'refund')",
            name="ck_pf_import_row_operation",
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id", "batch_id"],
            ["pf_bank_import_batches.workspace_id", "pf_bank_import_batches.id"],
            name="fk_pf_import_row_batch",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id", "category_id"],
            ["pf_categories.workspace_id", "pf_categories.id"],
            name="fk_pf_import_row_category",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id", "counter_account_id"],
            ["pf_accounts.workspace_id", "pf_accounts.id"],
            name="fk_pf_import_row_counter_account",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id", "paired_row_id"],
            ["pf_bank_import_rows.workspace_id", "pf_bank_import_rows.id"],
            name="fk_pf_import_row_pair",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id", "matched_entry_id"],
            ["pf_journal_entries.workspace_id", "pf_journal_entries.id"],
            name="fk_pf_import_row_matched_entry",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id", "refund_of_id"],
            ["pf_journal_entries.workspace_id", "pf_journal_entries.id"],
            name="fk_pf_import_row_refund_entry",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id", "category_rule_id"],
            ["pf_bank_import_rules.workspace_id", "pf_bank_import_rules.id"],
            name="fk_pf_import_row_category_rule",
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("workspace_id", "id", name="uq_pf_import_row_workspace"),
        sa.UniqueConstraint(
            "workspace_id",
            "batch_id",
            "source_row_number",
            name="uq_pf_import_row_source",
        ),
    )
    op.create_index(
        "ix_pf_import_rows_workspace_fingerprint",
        "pf_bank_import_rows",
        ["workspace_id", "fingerprint"],
    )
    op.create_index(
        "ix_pf_import_rows_workspace_transaction_id",
        "pf_bank_import_rows",
        ["workspace_id", "external_transaction_id"],
    )
    op.create_index(
        "ix_pf_import_rows_workspace_review",
        "pf_bank_import_rows",
        ["workspace_id", "batch_id", "status"],
    )
    op.create_table(
        "pf_bank_import_matches",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("workspace_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("row_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("candidate_row_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("candidate_entry_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("kind", sa.String(length=24), nullable=False),
        sa.Column("match_key", sa.String(length=100), nullable=False),
        sa.Column("evidence", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column(
            "resolved",
            sa.Boolean(),
            server_default=sa.false(),
            nullable=False,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.CheckConstraint(
            "kind IN ('duplicate_row', 'existing_entry', 'transfer_row', 'refund_entry')",
            name="ck_pf_import_match_kind",
        ),
        sa.CheckConstraint(
            "(candidate_row_id IS NOT NULL AND candidate_entry_id IS NULL) OR "
            "(candidate_row_id IS NULL AND candidate_entry_id IS NOT NULL)",
            name="ck_pf_import_match_target",
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id", "candidate_entry_id"],
            ["pf_journal_entries.workspace_id", "pf_journal_entries.id"],
            name="fk_pf_import_match_candidate_entry",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id", "candidate_row_id"],
            ["pf_bank_import_rows.workspace_id", "pf_bank_import_rows.id"],
            name="fk_pf_import_match_candidate_row",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id", "row_id"],
            ["pf_bank_import_rows.workspace_id", "pf_bank_import_rows.id"],
            name="fk_pf_import_match_row",
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "workspace_id", "id", name="uq_pf_import_match_workspace"
        ),
        sa.UniqueConstraint(
            "workspace_id", "row_id", "match_key", name="uq_pf_import_match_key"
        ),
    )
    op.create_index(
        "ix_pf_import_matches_workspace_row",
        "pf_bank_import_matches",
        ["workspace_id", "row_id", "resolved"],
    )
    op.create_table(
        "pf_bank_import_entry_links",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("workspace_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("row_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("journal_entry_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("account_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("link_kind", sa.String(length=24), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.CheckConstraint(
            "link_kind IN ('created', 'reconciled_existing', 'transfer_counterpart')",
            name="ck_pf_import_link_kind",
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id", "account_id"],
            ["pf_accounts.workspace_id", "pf_accounts.id"],
            name="fk_pf_import_link_account",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id", "journal_entry_id"],
            ["pf_journal_entries.workspace_id", "pf_journal_entries.id"],
            name="fk_pf_import_link_entry",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id", "row_id"],
            ["pf_bank_import_rows.workspace_id", "pf_bank_import_rows.id"],
            name="fk_pf_import_link_row",
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "workspace_id", "id", name="uq_pf_import_link_workspace"
        ),
        sa.UniqueConstraint(
            "workspace_id", "row_id", name="uq_pf_import_link_source_row"
        ),
        sa.UniqueConstraint(
            "workspace_id",
            "journal_entry_id",
            "account_id",
            name="uq_pf_import_link_ledger_side",
        ),
    )

    op.execute(
        """
        CREATE FUNCTION pf_assert_refund_invariants()
        RETURNS trigger
        LANGUAGE plpgsql
        AS $$
        DECLARE
            target_workspace_id UUID;
            target_entry_id UUID;
            target_refund_id UUID;
            target_reversal_id UUID;
            original_expense_account UUID;
            original_category UUID;
            original_amount NUMERIC(24, 8);
            original_count BIGINT;
            refund_count BIGINT;
            original_entry_count BIGINT;
            original_balance_count BIGINT;
            refund_amount NUMERIC(24, 8);
            receiving_count BIGINT;
            original_effective_date DATE;
        BEGIN
            IF TG_TABLE_NAME = 'pf_journal_entries' THEN
                target_workspace_id := NEW.workspace_id;
                target_entry_id := NEW.id;
            ELSE
                target_workspace_id := NEW.workspace_id;
                target_entry_id := NEW.journal_entry_id;
            END IF;

            SELECT refund_of_id, reversal_of_id
              INTO target_refund_id, target_reversal_id
              FROM pf_journal_entries
             WHERE workspace_id = target_workspace_id
               AND id = target_entry_id;

            IF target_reversal_id IS NOT NULL AND EXISTS (
                SELECT 1
                  FROM pf_journal_entries refund
                 WHERE refund.workspace_id = target_workspace_id
                   AND refund.refund_of_id = target_reversal_id
                   AND NOT EXISTS (
                       SELECT 1
                         FROM pf_journal_entries reversal
                        WHERE reversal.workspace_id = target_workspace_id
                          AND reversal.reversal_of_id = refund.id
                   )
            ) THEN
                RAISE EXCEPTION 'An expense with refunds cannot be reversed'
                    USING ERRCODE = '23514',
                          CONSTRAINT = 'ck_pf_entry_refund_not_reversed';
            END IF;

            IF target_refund_id IS NULL THEN
                RETURN NULL;
            END IF;

            PERFORM 1
              FROM pf_journal_entries
             WHERE workspace_id = target_workspace_id
               AND id = target_refund_id
             FOR UPDATE;
            IF NOT FOUND THEN
                RAISE EXCEPTION 'Refund source entry was not found'
                    USING ERRCODE = '23503',
                          CONSTRAINT = 'fk_pf_entry_refund_same_workspace';
            END IF;
            IF EXISTS (
                SELECT 1
                  FROM pf_journal_entries
                 WHERE workspace_id = target_workspace_id
                   AND id = target_refund_id
                   AND (reversal_of_id IS NOT NULL
                        OR refund_of_id IS NOT NULL
                        OR opening_account_id IS NOT NULL)
            ) OR EXISTS (
                SELECT 1
                  FROM pf_journal_entries
                 WHERE workspace_id = target_workspace_id
                   AND reversal_of_id = target_refund_id
            ) THEN
                RAISE EXCEPTION 'Refund source must be an unreversed expense'
                    USING ERRCODE = '23514',
                          CONSTRAINT = 'ck_pf_entry_refund_source';
            END IF;

            SELECT COUNT(*),
                   (array_agg(p.account_id))[1],
                   (array_agg(p.category_id))[1],
                   (array_agg(p.amount))[1]
              INTO original_count, original_expense_account,
                   original_category, original_amount
              FROM pf_postings p
              JOIN pf_accounts a
                ON a.workspace_id = p.workspace_id
               AND a.id = p.account_id
             WHERE p.workspace_id = target_workspace_id
               AND p.journal_entry_id = target_refund_id
               AND a.account_type = 'expense'
               AND p.amount > 0
            ;
            IF original_count IS DISTINCT FROM 1 THEN
                RAISE EXCEPTION 'Refund source must contain one expense posting'
                    USING ERRCODE = '23514',
                          CONSTRAINT = 'ck_pf_entry_refund_source';
            END IF;
            SELECT COUNT(*),
                   COUNT(*) FILTER (
                       WHERE a.account_type IN ('asset', 'liability')
                         AND p.amount < 0
                         AND p.category_id IS NULL
                   )
              INTO original_entry_count, original_balance_count
              FROM pf_postings p
              JOIN pf_accounts a
                ON a.workspace_id = p.workspace_id
               AND a.id = p.account_id
             WHERE p.workspace_id = target_workspace_id
               AND p.journal_entry_id = target_refund_id;
            SELECT effective_date
              INTO original_effective_date
              FROM pf_journal_entries
             WHERE workspace_id = target_workspace_id
               AND id = target_refund_id;
            IF original_entry_count <> 2
               OR original_balance_count <> 1
               OR EXISTS (
                   SELECT 1
                     FROM pf_journal_entries
                    WHERE workspace_id = target_workspace_id
                      AND id = target_entry_id
                      AND effective_date < original_effective_date
               ) THEN
                RAISE EXCEPTION 'Refund source is not an eligible expense'
                    USING ERRCODE = '23514',
                          CONSTRAINT = 'ck_pf_entry_refund_source';
            END IF;

            SELECT COUNT(*),
                   COUNT(*) FILTER (
                       WHERE p.account_id = original_expense_account
                         AND p.amount < 0
                         AND p.category_id IS NOT DISTINCT FROM original_category
                   ),
                   COALESCE(SUM(-p.amount) FILTER (
                       WHERE p.account_id = original_expense_account
                         AND p.amount < 0
                   ), 0),
                   COUNT(*) FILTER (
                       WHERE a.account_type IN ('asset', 'liability')
                         AND p.amount > 0
                         AND p.category_id IS NULL
                   )
              INTO refund_count, original_count, refund_amount, receiving_count
              FROM pf_postings p
              JOIN pf_accounts a
                ON a.workspace_id = p.workspace_id
               AND a.id = p.account_id
             WHERE p.workspace_id = target_workspace_id
               AND p.journal_entry_id = target_entry_id;
            IF refund_count <> 2
               OR original_count <> 1
               OR receiving_count <> 1
               OR refund_amount <= 0 THEN
                RAISE EXCEPTION 'Refund postings do not match the expense source'
                    USING ERRCODE = '23514',
                          CONSTRAINT = 'ck_pf_entry_refund_postings';
            END IF;

            SELECT COALESCE(SUM(-p.amount), 0)
              INTO refund_amount
              FROM pf_journal_entries e
              JOIN pf_postings p
                ON p.workspace_id = e.workspace_id
               AND p.journal_entry_id = e.id
             WHERE e.workspace_id = target_workspace_id
               AND p.account_id = original_expense_account
               AND (
                   e.refund_of_id = target_refund_id
                   OR e.reversal_of_id IN (
                       SELECT refund.id
                         FROM pf_journal_entries refund
                        WHERE refund.workspace_id = target_workspace_id
                          AND refund.refund_of_id = target_refund_id
                   )
               );
            IF refund_amount > original_amount THEN
                RAISE EXCEPTION 'Refunds exceed the original expense amount'
                    USING ERRCODE = '23514',
                          CONSTRAINT = 'ck_pf_entry_refund_limit';
            END IF;
            RETURN NULL;
        END;
        $$
        """
    )
    op.execute(
        """
        CREATE CONSTRAINT TRIGGER pf_refund_entry_invariants
        AFTER INSERT OR UPDATE ON pf_journal_entries
        DEFERRABLE INITIALLY DEFERRED
        FOR EACH ROW EXECUTE FUNCTION pf_assert_refund_invariants()
        """
    )
    op.execute(
        """
        CREATE CONSTRAINT TRIGGER pf_refund_posting_invariants
        AFTER INSERT ON pf_postings
        DEFERRABLE INITIALLY DEFERRED
        FOR EACH ROW EXECUTE FUNCTION pf_assert_refund_invariants()
        """
    )


def downgrade() -> None:
    op.execute(
        "DROP TRIGGER IF EXISTS pf_refund_posting_invariants ON pf_postings"
    )
    op.execute(
        "DROP TRIGGER IF EXISTS pf_refund_entry_invariants ON pf_journal_entries"
    )
    op.execute("DROP FUNCTION IF EXISTS pf_assert_refund_invariants()")
    op.drop_table("pf_bank_import_entry_links")
    op.drop_index(
        "ix_pf_import_matches_workspace_row", table_name="pf_bank_import_matches"
    )
    op.drop_table("pf_bank_import_matches")
    op.drop_index(
        "ix_pf_import_rows_workspace_review", table_name="pf_bank_import_rows"
    )
    op.drop_index(
        "ix_pf_import_rows_workspace_transaction_id",
        table_name="pf_bank_import_rows",
    )
    op.drop_index(
        "ix_pf_import_rows_workspace_fingerprint",
        table_name="pf_bank_import_rows",
    )
    op.drop_table("pf_bank_import_rows")
    op.drop_index(
        "ix_pf_import_batches_file_account", table_name="pf_bank_import_batches"
    )
    op.drop_index(
        "ix_pf_import_batches_workspace_expiry", table_name="pf_bank_import_batches"
    )
    op.drop_table("pf_bank_import_confirmations")
    op.drop_table("pf_bank_import_batches")
    op.drop_index(
        "ix_pf_import_rules_workspace_priority", table_name="pf_bank_import_rules"
    )
    op.drop_table("pf_bank_import_rules")
    op.drop_table("pf_bank_import_files")
    op.drop_table("pf_bank_import_profiles")
    op.drop_index(
        "ix_pf_entries_workspace_refund", table_name="pf_journal_entries"
    )
    op.drop_constraint(
        "ck_pf_entry_not_self_refund", "pf_journal_entries", type_="check"
    )
    op.drop_constraint(
        "fk_pf_entry_refund_same_workspace",
        "pf_journal_entries",
        type_="foreignkey",
    )
    op.drop_column("pf_journal_entries", "refund_of_id")
