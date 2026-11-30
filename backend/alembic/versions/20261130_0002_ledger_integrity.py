"""Strengthen Personal Finance ledger invariants.

Revision ID: 20261130_0002
Revises: 20261130_0001
Create Date: 2026-11-30
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20261130_0002"
down_revision: str | None = "20261130_0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "pf_journal_entries",
        sa.Column("opening_account_id", sa.Uuid(as_uuid=True), nullable=True),
    )
    op.create_foreign_key(
        "fk_pf_entry_opening_account_same_workspace",
        "pf_journal_entries",
        "pf_accounts",
        ["workspace_id", "opening_account_id"],
        ["workspace_id", "id"],
        ondelete="RESTRICT",
    )
    op.create_index(
        "ix_pf_entries_workspace_opening_account",
        "pf_journal_entries",
        ["workspace_id", "opening_account_id"],
        postgresql_where=sa.text("opening_account_id IS NOT NULL"),
    )
    op.execute(
        """
        WITH valid_openings AS (
            SELECT e.workspace_id, e.id,
                   (array_agg(p.account_id) FILTER (
                       WHERE a.account_type IN ('asset', 'liability')
                   ))[1] AS target_account_id
            FROM pf_journal_entries e
            JOIN pf_postings p
              ON p.workspace_id = e.workspace_id
             AND p.journal_entry_id = e.id
            JOIN pf_accounts a
              ON a.workspace_id = p.workspace_id
             AND a.id = p.account_id
            WHERE e.reversal_of_id IS NULL
            GROUP BY e.workspace_id, e.id
            HAVING COUNT(*) = 2
               AND COUNT(*) FILTER (
                   WHERE a.account_subtype = 'opening_balance'
               ) = 1
               AND COUNT(*) FILTER (
                   WHERE a.account_type IN ('asset', 'liability')
                     AND (
                         (a.account_type = 'asset' AND p.amount > 0)
                         OR (a.account_type = 'liability' AND p.amount < 0)
                     )
               ) = 1
               AND COUNT(*) FILTER (WHERE p.category_id IS NOT NULL) = 0
        )
        UPDATE pf_journal_entries e
        SET opening_account_id = v.target_account_id
        FROM valid_openings v
        WHERE e.workspace_id = v.workspace_id
          AND e.id = v.id
        """
    )
    op.execute(
        """
        DO $$
        BEGIN
            IF EXISTS (
                SELECT 1
                FROM pf_journal_entries e
                JOIN pf_postings p
                  ON p.workspace_id = e.workspace_id
                 AND p.journal_entry_id = e.id
                JOIN pf_accounts a
                  ON a.workspace_id = p.workspace_id
                 AND a.id = p.account_id
                WHERE e.reversal_of_id IS NULL
                  AND a.account_subtype = 'opening_balance'
                  AND e.opening_account_id IS NULL
            ) THEN
                RAISE EXCEPTION
                    'Ambiguous opening balance history requires manual review';
            END IF;
        END;
        $$
        """
    )
    op.add_column(
        "pf_journal_entries",
        sa.Column(
            "idempotency_key",
            sa.Uuid(as_uuid=True),
            nullable=False,
            server_default=sa.text("gen_random_uuid()"),
        ),
    )
    op.add_column(
        "pf_journal_entries",
        sa.Column("request_fingerprint", sa.String(64), nullable=True),
    )
    op.create_unique_constraint(
        "uq_pf_entry_idempotency_key",
        "pf_journal_entries",
        ["workspace_id", "idempotency_key"],
    )

    op.drop_constraint("ck_pf_account_subtype", "pf_accounts", type_="check")
    op.drop_constraint("ck_pf_account_subtype_type", "pf_accounts", type_="check")
    op.create_check_constraint(
        "ck_pf_account_subtype",
        "pf_accounts",
        "account_subtype IS NULL OR account_subtype IN "
        "('cash', 'checking', 'savings', 'brokerage', 'credit_card', "
        "'loan', 'mortgage', 'opening_balance', 'other')",
    )
    op.create_check_constraint(
        "ck_pf_account_subtype_type",
        "pf_accounts",
        "account_subtype IS NULL OR account_subtype = 'other' OR "
        "(account_type = 'asset' AND account_subtype IN "
        "('cash', 'checking', 'savings', 'brokerage')) OR "
        "(account_type = 'liability' AND account_subtype IN "
        "('credit_card', 'loan', 'mortgage')) OR "
        "(account_type = 'equity' AND account_subtype = 'opening_balance')",
    )

    op.execute(
        """
        CREATE OR REPLACE FUNCTION pf_assert_journal_entry_balanced()
        RETURNS trigger
        LANGUAGE plpgsql
        AS $$
        DECLARE
            target_workspace_id UUID;
            target_entry_id UUID;
            target_effective_date DATE;
            reversal_parent_id UUID;
            original_parent_id UUID;
            original_effective_date DATE;
            target_opening_account_id UUID;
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

            SELECT created_txid, reversal_of_id, effective_date, opening_account_id
            INTO entry_txid, reversal_parent_id, target_effective_date,
                 target_opening_account_id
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
                        a.account_subtype = 'opening_balance'
                        AND e.reversal_of_id IS NULL
                        AND e.opening_account_id IS NULL
                    )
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

            IF reversal_parent_id IS NOT NULL THEN
                SELECT reversal_of_id, effective_date
                INTO original_parent_id, original_effective_date
                FROM pf_journal_entries
                WHERE workspace_id = target_workspace_id
                  AND id = reversal_parent_id;

                IF original_parent_id IS NOT NULL THEN
                    RAISE EXCEPTION 'A reversal cannot reverse another reversal'
                        USING ERRCODE = '23514',
                              CONSTRAINT = 'ck_pf_reversal_is_original';
                END IF;

                IF target_effective_date < original_effective_date THEN
                    RAISE EXCEPTION 'A reversal cannot predate its original entry'
                        USING ERRCODE = '23514',
                              CONSTRAINT = 'ck_pf_reversal_effective_date';
                END IF;

                IF EXISTS (
                    WITH original_lines AS (
                        SELECT account_id, currency_id, category_id, amount,
                               COUNT(*) AS n
                        FROM pf_postings
                        WHERE workspace_id = target_workspace_id
                          AND journal_entry_id = reversal_parent_id
                        GROUP BY account_id, currency_id, category_id, amount
                    ),
                    reversal_lines AS (
                        SELECT account_id, currency_id, category_id, -amount AS amount,
                               COUNT(*) AS n
                        FROM pf_postings
                        WHERE workspace_id = target_workspace_id
                          AND journal_entry_id = target_entry_id
                        GROUP BY account_id, currency_id, category_id, amount
                    )
                    SELECT 1
                    FROM original_lines o
                    FULL OUTER JOIN reversal_lines r
                      ON r.account_id = o.account_id
                     AND r.currency_id = o.currency_id
                     AND r.category_id IS NOT DISTINCT FROM o.category_id
                     AND r.amount = o.amount
                    WHERE o.account_id IS NULL
                       OR r.account_id IS NULL
                       OR o.n <> r.n
                ) THEN
                    RAISE EXCEPTION
                        'Reversal postings must exactly negate original lines'
                        USING ERRCODE = '23514',
                              CONSTRAINT = 'ck_pf_reversal_exact_lines';
                END IF;
            END IF;

            IF target_opening_account_id IS NOT NULL THEN
                PERFORM 1
                FROM pf_accounts
                WHERE workspace_id = target_workspace_id
                  AND id = target_opening_account_id
                FOR UPDATE;

                IF reversal_parent_id IS NOT NULL OR posting_count <> 2
                   OR NOT EXISTS (
                       SELECT 1
                       FROM pf_postings p
                       JOIN pf_accounts target_account
                         ON target_account.workspace_id = p.workspace_id
                        AND target_account.id = p.account_id
                       WHERE p.workspace_id = target_workspace_id
                         AND p.journal_entry_id = target_entry_id
                         AND p.account_id = target_opening_account_id
                         AND p.category_id IS NULL
                         AND target_account.account_type IN ('asset', 'liability')
                         AND (
                            (target_account.account_type = 'asset' AND p.amount > 0)
                            OR (
                                target_account.account_type = 'liability'
                                AND p.amount < 0
                            )
                         )
                   )
                   OR NOT EXISTS (
                       SELECT 1
                       FROM pf_postings p
                       JOIN pf_accounts equity_account
                         ON equity_account.workspace_id = p.workspace_id
                        AND equity_account.id = p.account_id
                       WHERE p.workspace_id = target_workspace_id
                         AND p.journal_entry_id = target_entry_id
                         AND equity_account.account_subtype = 'opening_balance'
                         AND p.category_id IS NULL
                   ) THEN
                    RAISE EXCEPTION 'Invalid opening balance entry structure'
                        USING ERRCODE = '23514',
                              CONSTRAINT = 'ck_pf_opening_balance_entry';
                END IF;

                IF EXISTS (
                    SELECT 1
                    FROM pf_journal_entries prior_entry
                    WHERE prior_entry.workspace_id = target_workspace_id
                      AND prior_entry.opening_account_id = target_opening_account_id
                      AND prior_entry.reversal_of_id IS NULL
                      AND prior_entry.id <> target_entry_id
                      AND NOT EXISTS (
                          SELECT 1
                          FROM pf_journal_entries prior_reversal
                          WHERE prior_reversal.workspace_id = target_workspace_id
                            AND prior_reversal.reversal_of_id = prior_entry.id
                      )
                ) THEN
                    RAISE EXCEPTION
                        'Account already has an unreversed opening balance'
                        USING ERRCODE = '23514',
                              CONSTRAINT = 'ck_pf_opening_balance_once';
                END IF;
            END IF;

            RETURN NULL;
        END;
        $$;
        """
    )
    op.execute(
        """
        CREATE FUNCTION pf_reject_account_identity_change()
        RETURNS trigger
        LANGUAGE plpgsql
        AS $$
        BEGIN
            IF (
                NEW.account_type IS DISTINCT FROM OLD.account_type
                OR NEW.account_subtype IS DISTINCT FROM OLD.account_subtype
                OR NEW.currency_id IS DISTINCT FROM OLD.currency_id
            ) AND EXISTS (
                SELECT 1
                FROM pf_postings
                WHERE workspace_id = OLD.workspace_id
                  AND account_id = OLD.id
            ) THEN
                RAISE EXCEPTION
                    'Account type, subtype, and currency are immutable after posting'
                    USING ERRCODE = '23514',
                          CONSTRAINT = 'ck_pf_account_identity_immutable';
            END IF;
            IF OLD.account_subtype = 'opening_balance'
               AND NEW.archived_at IS DISTINCT FROM OLD.archived_at THEN
                RAISE EXCEPTION 'Opening balance equity account cannot be archived'
                    USING ERRCODE = '23514',
                          CONSTRAINT = 'ck_pf_opening_equity_unarchived';
            END IF;
            RETURN NEW;
        END;
        $$;
        """
    )
    op.execute(
        """
        CREATE TRIGGER pf_account_identity_immutable
        BEFORE UPDATE OF account_type, account_subtype, currency_id, archived_at
        ON pf_accounts
        FOR EACH ROW EXECUTE FUNCTION pf_reject_account_identity_change()
        """
    )


def downgrade() -> None:
    op.execute("DROP TRIGGER IF EXISTS pf_account_identity_immutable ON pf_accounts")
    op.execute("DROP FUNCTION IF EXISTS pf_reject_account_identity_change()")
    op.execute(
        """
        DO $$
        BEGIN
            IF EXISTS (
                SELECT 1 FROM pf_accounts WHERE account_subtype = 'mortgage'
            ) THEN
                RAISE EXCEPTION
                    'Cannot downgrade while mortgage subtype accounts exist';
            END IF;
        END;
        $$
        """
    )
    op.execute(
        """
        CREATE OR REPLACE FUNCTION pf_assert_journal_entry_balanced()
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

            SELECT created_txid INTO entry_txid
            FROM pf_journal_entries
            WHERE workspace_id = target_workspace_id
              AND id = target_entry_id;
            IF entry_txid IS DISTINCT FROM txid_current() THEN
                RAISE EXCEPTION 'Postings must be inserted with their journal entry'
                    USING ERRCODE = '23514',
                          CONSTRAINT = 'ck_pf_journal_entry_atomic';
            END IF;

            SELECT COUNT(*) INTO posting_count
            FROM pf_postings
            WHERE workspace_id = target_workspace_id
              AND journal_entry_id = target_entry_id;
            IF posting_count < 2 OR EXISTS (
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
                            OR (
                                c.archived_at IS NOT NULL
                                AND e.reversal_of_id IS NULL
                            )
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
    op.drop_index(
        "ix_pf_entries_workspace_opening_account", table_name="pf_journal_entries"
    )
    op.drop_constraint(
        "fk_pf_entry_opening_account_same_workspace",
        "pf_journal_entries",
        type_="foreignkey",
    )
    op.drop_column("pf_journal_entries", "opening_account_id")
    op.drop_constraint(
        "uq_pf_entry_idempotency_key", "pf_journal_entries", type_="unique"
    )
    op.drop_column("pf_journal_entries", "request_fingerprint")
    op.drop_column("pf_journal_entries", "idempotency_key")
    op.drop_constraint("ck_pf_account_subtype_type", "pf_accounts", type_="check")
    op.drop_constraint("ck_pf_account_subtype", "pf_accounts", type_="check")
    op.create_check_constraint(
        "ck_pf_account_subtype",
        "pf_accounts",
        "account_subtype IS NULL OR account_subtype IN "
        "('cash', 'checking', 'savings', 'brokerage', 'credit_card', "
        "'loan', 'opening_balance', 'other')",
    )
    op.create_check_constraint(
        "ck_pf_account_subtype_type",
        "pf_accounts",
        "account_subtype IS NULL OR account_subtype = 'other' OR "
        "(account_type = 'asset' AND account_subtype IN "
        "('cash', 'checking', 'savings', 'brokerage')) OR "
        "(account_type = 'liability' AND account_subtype IN "
        "('credit_card', 'loan')) OR "
        "(account_type = 'equity' AND account_subtype = 'opening_balance')",
    )
