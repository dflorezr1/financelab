"""Add the Identity phase-one registry and migrate workspaces.

Revision ID: 20261130_0003
Revises: 20261130_0002
Create Date: 2026-11-30
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20261130_0003"
down_revision: str | None = "20261130_0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "identity_users",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("normalized_email", sa.String(320), nullable=False),
        sa.Column("display_name", sa.String(120)),
        sa.Column("status", sa.String(16), nullable=False, server_default="active"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("status IN ('active', 'disabled')", name="ck_identity_user_status"),
    )
    op.create_index("uq_identity_users_normalized_email", "identity_users", ["normalized_email"], unique=True)
    op.create_index("ix_identity_users_status", "identity_users", ["status"])

    op.create_table(
        "identity_local_credentials",
        sa.Column("user_id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("password_hash", sa.String(255), nullable=False),
        sa.Column("password_changed_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(["user_id"], ["identity_users.id"], name="fk_identity_credential_user", ondelete="RESTRICT"),
    )
    op.create_index("ix_identity_credentials_changed", "identity_local_credentials", ["password_changed_at"])

    op.create_table(
        "identity_workspaces",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("status", sa.String(16), nullable=False, server_default="active"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("status IN ('active', 'archived')", name="ck_identity_workspace_status"),
    )
    op.create_index("ix_identity_workspaces_status", "identity_workspaces", ["status"])

    op.execute(
        """
        INSERT INTO identity_workspaces (id, name, status, created_at, updated_at)
        SELECT id, name, 'active', created_at, updated_at
        FROM pf_workspaces
        ON CONFLICT (id) DO NOTHING
        """
    )

    op.create_table(
        "identity_auth_sessions",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("secret_hash", sa.String(64), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True)),
        sa.Column("rotated_from_id", sa.Uuid(as_uuid=True)),
        sa.CheckConstraint("expires_at > created_at", name="ck_identity_session_expiry"),
        sa.ForeignKeyConstraint(["user_id"], ["identity_users.id"], name="fk_identity_session_user", ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["rotated_from_id"], ["identity_auth_sessions.id"], name="fk_identity_session_rotation", ondelete="RESTRICT"),
    )
    op.create_index("ix_identity_sessions_user_status", "identity_auth_sessions", ["user_id", "revoked_at", "expires_at"])
    op.create_index("uq_identity_sessions_secret_hash", "identity_auth_sessions", ["secret_hash"], unique=True)

    op.create_table(
        "identity_workspace_members",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("workspace_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("role", sa.String(16), nullable=False),
        sa.Column("status", sa.String(16), nullable=False, server_default="active"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("workspace_id", "user_id", name="uq_identity_workspace_member"),
        sa.CheckConstraint("role IN ('OWNER', 'EDITOR', 'VIEWER')", name="ck_identity_member_role"),
        sa.CheckConstraint("status IN ('active', 'suspended')", name="ck_identity_member_status"),
        sa.ForeignKeyConstraint(["workspace_id"], ["identity_workspaces.id"], name="fk_identity_member_workspace", ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["user_id"], ["identity_users.id"], name="fk_identity_member_user", ondelete="RESTRICT"),
    )
    op.create_index("ix_identity_members_user_status", "identity_workspace_members", ["user_id", "status"])
    op.create_index("ix_identity_members_workspace_status_role", "identity_workspace_members", ["workspace_id", "status", "role"])

    # Personal Finance keeps only preferences and ledger references; tenant identity is canonical in Identity.
    op.create_foreign_key(
        "fk_pf_workspace_identity",
        "pf_workspaces",
        "identity_workspaces",
        ["id"],
        ["id"],
        ondelete="RESTRICT",
    )

    for table, constraint in (
        ("pf_accounts", "fk_pf_account_workspace"),
        ("pf_categories", "fk_pf_category_workspace"),
        ("pf_journal_entries", "fk_pf_entry_workspace"),
        ("pf_postings", "fk_pf_posting_workspace"),
    ):
        op.drop_constraint(constraint, table, type_="foreignkey")
        op.create_foreign_key(
            constraint,
            table,
            "identity_workspaces",
            ["workspace_id"] if table != "pf_journal_entries" else ["workspace_id"],
            ["id"],
            ondelete="RESTRICT",
        )

    op.execute(
        """
        CREATE FUNCTION identity_assert_active_workspace_owner()
        RETURNS trigger
        LANGUAGE plpgsql
        AS $$
        DECLARE
            target_workspace_id UUID;
        BEGIN
            IF TG_OP = 'DELETE' THEN
                target_workspace_id := OLD.workspace_id;
            ELSE
                target_workspace_id := NEW.workspace_id;
            END IF;

            PERFORM 1
            FROM identity_workspaces
            WHERE id = target_workspace_id
              AND status = 'active'
            FOR UPDATE;

            IF EXISTS (
                SELECT 1
                FROM identity_workspaces
                WHERE id = target_workspace_id
                  AND status = 'active'
            ) AND NOT EXISTS (
                SELECT 1
                FROM identity_workspace_members
                WHERE workspace_id = target_workspace_id
                  AND status = 'active'
                  AND role = 'OWNER'
            ) THEN
                RAISE EXCEPTION 'Active workspace must retain at least one active owner'
                    USING ERRCODE = '23514',
                          CONSTRAINT = 'ck_identity_active_workspace_owner';
            END IF;
            RETURN NULL;
        END;
        $$;
        """
    )
    op.execute(
        """
        CREATE CONSTRAINT TRIGGER identity_workspace_owner_insert
        AFTER INSERT ON identity_workspace_members
        DEFERRABLE INITIALLY DEFERRED
        FOR EACH ROW EXECUTE FUNCTION identity_assert_active_workspace_owner()
        """
    )
    op.execute(
        """
        CREATE CONSTRAINT TRIGGER identity_workspace_owner_update
        AFTER UPDATE OF role, status ON identity_workspace_members
        DEFERRABLE INITIALLY DEFERRED
        FOR EACH ROW EXECUTE FUNCTION identity_assert_active_workspace_owner()
        """
    )
    op.execute(
        """
        CREATE CONSTRAINT TRIGGER identity_workspace_owner_delete
        AFTER DELETE ON identity_workspace_members
        DEFERRABLE INITIALLY DEFERRED
        FOR EACH ROW EXECUTE FUNCTION identity_assert_active_workspace_owner()
        """
    )


def downgrade() -> None:
    op.execute("DROP TRIGGER IF EXISTS identity_workspace_owner_delete ON identity_workspace_members")
    op.execute("DROP TRIGGER IF EXISTS identity_workspace_owner_update ON identity_workspace_members")
    op.execute("DROP TRIGGER IF EXISTS identity_workspace_owner_insert ON identity_workspace_members")
    op.execute("DROP FUNCTION IF EXISTS identity_assert_active_workspace_owner()")

    for table, constraint in (
        ("pf_accounts", "fk_pf_account_workspace"),
        ("pf_categories", "fk_pf_category_workspace"),
        ("pf_journal_entries", "fk_pf_entry_workspace"),
        ("pf_postings", "fk_pf_posting_workspace"),
    ):
        op.drop_constraint(constraint, table, type_="foreignkey")
        op.create_foreign_key(
            constraint,
            table,
            "pf_workspaces",
            ["workspace_id"],
            ["id"],
            ondelete="RESTRICT",
        )
    op.drop_constraint("fk_pf_workspace_identity", "pf_workspaces", type_="foreignkey")

    op.drop_index("ix_identity_members_workspace_status_role", table_name="identity_workspace_members")
    op.drop_index("ix_identity_members_user_status", table_name="identity_workspace_members")
    op.drop_table("identity_workspace_members")
    op.drop_index("uq_identity_sessions_secret_hash", table_name="identity_auth_sessions")
    op.drop_index("ix_identity_sessions_user_status", table_name="identity_auth_sessions")
    op.drop_table("identity_auth_sessions")
    op.drop_index("ix_identity_workspaces_status", table_name="identity_workspaces")
    op.drop_table("identity_workspaces")
    op.drop_index("ix_identity_credentials_changed", table_name="identity_local_credentials")
    op.drop_table("identity_local_credentials")
    op.drop_index("ix_identity_users_status", table_name="identity_users")
    op.drop_index("uq_identity_users_normalized_email", table_name="identity_users")
    op.drop_table("identity_users")
