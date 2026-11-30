from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    String,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.types import Uuid

from app.db.base import Base


class UserModel(Base):
    __tablename__ = "identity_users"
    __table_args__ = (
        CheckConstraint(
            "status IN ('active', 'disabled')", name="ck_identity_user_status"
        ),
        Index("uq_identity_users_normalized_email", "normalized_email", unique=True),
        Index("ix_identity_users_status", "status"),
    )

    id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid4
    )
    normalized_email: Mapped[str] = mapped_column(String(320), nullable=False)
    display_name: Mapped[str | None] = mapped_column(String(120))
    status: Mapped[str] = mapped_column(
        String(16), nullable=False, server_default="active"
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


class LocalCredentialModel(Base):
    __tablename__ = "identity_local_credentials"
    __table_args__ = (Index("ix_identity_credentials_changed", "password_changed_at"),)

    user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey(
            "identity_users.id", name="fk_identity_credential_user", ondelete="RESTRICT"
        ),
        primary_key=True,
    )
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    password_changed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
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


class AuthSessionModel(Base):
    __tablename__ = "identity_auth_sessions"
    __table_args__ = (
        CheckConstraint("expires_at > created_at", name="ck_identity_session_expiry"),
        Index(
            "ix_identity_sessions_user_status", "user_id", "revoked_at", "expires_at"
        ),
        Index(
            "uq_identity_sessions_secret_hash",
            "secret_hash",
            unique=True,
        ),
    )

    id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid4
    )
    user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey(
            "identity_users.id", name="fk_identity_session_user", ondelete="RESTRICT"
        ),
        nullable=False,
    )
    secret_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    rotated_from_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey(
            "identity_auth_sessions.id",
            name="fk_identity_session_rotation",
            ondelete="RESTRICT",
        ),
    )


class WorkspaceModel(Base):
    __tablename__ = "identity_workspaces"
    __table_args__ = (
        CheckConstraint(
            "status IN ('active', 'archived')", name="ck_identity_workspace_status"
        ),
        Index("ix_identity_workspaces_status", "status"),
    )

    id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid4
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    status: Mapped[str] = mapped_column(
        String(16), nullable=False, server_default="active"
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


class WorkspaceMemberModel(Base):
    __tablename__ = "identity_workspace_members"
    __table_args__ = (
        UniqueConstraint(
            "workspace_id", "user_id", name="uq_identity_workspace_member"
        ),
        CheckConstraint(
            "role IN ('OWNER', 'EDITOR', 'VIEWER')", name="ck_identity_member_role"
        ),
        CheckConstraint(
            "status IN ('active', 'suspended')", name="ck_identity_member_status"
        ),
        Index("ix_identity_members_user_status", "user_id", "status"),
        Index(
            "ix_identity_members_workspace_status_role",
            "workspace_id",
            "status",
            "role",
        ),
    )

    id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid4
    )
    workspace_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey(
            "identity_workspaces.id",
            name="fk_identity_member_workspace",
            ondelete="RESTRICT",
        ),
        nullable=False,
    )
    user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey(
            "identity_users.id", name="fk_identity_member_user", ondelete="RESTRICT"
        ),
        nullable=False,
    )
    role: Mapped[str] = mapped_column(String(16), nullable=False)
    status: Mapped[str] = mapped_column(
        String(16), nullable=False, server_default="active"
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
