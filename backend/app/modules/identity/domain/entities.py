from dataclasses import dataclass, field
from datetime import UTC, datetime
from uuid import UUID, uuid4

from app.modules.identity.domain.enums import (
    MembershipStatus,
    UserStatus,
    WorkspaceRole,
    WorkspaceStatus,
)


def utc_now() -> datetime:
    return datetime.now(UTC)


def aware(value: datetime, field_name: str) -> None:
    if value.tzinfo is None or value.utcoffset() is None:
        raise ValueError(f"{field_name} must be timezone-aware.")


@dataclass(frozen=True, slots=True)
class User:
    id: UUID
    email: str
    display_name: str | None
    status: UserStatus = UserStatus.ACTIVE
    created_at: datetime = field(default_factory=utc_now)
    updated_at: datetime = field(default_factory=utc_now)

    def __post_init__(self) -> None:
        if not self.email:
            raise ValueError("Email cannot be empty.")
        aware(self.created_at, "created_at")
        aware(self.updated_at, "updated_at")


@dataclass(frozen=True, slots=True)
class LocalCredential:
    user_id: UUID
    password_hash: str
    password_changed_at: datetime = field(default_factory=utc_now)
    created_at: datetime = field(default_factory=utc_now)
    updated_at: datetime = field(default_factory=utc_now)


@dataclass(frozen=True, slots=True)
class AuthSession:
    id: UUID
    user_id: UUID
    secret_hash: str
    expires_at: datetime
    created_at: datetime = field(default_factory=utc_now)
    revoked_at: datetime | None = None
    rotated_from_id: UUID | None = None

    @property
    def is_active(self) -> bool:
        return self.revoked_at is None and self.expires_at > datetime.now(UTC)


@dataclass(frozen=True, slots=True)
class Workspace:
    id: UUID
    name: str
    status: WorkspaceStatus = WorkspaceStatus.ACTIVE
    created_at: datetime = field(default_factory=utc_now)
    updated_at: datetime = field(default_factory=utc_now)

    def __post_init__(self) -> None:
        if not self.name.strip():
            raise ValueError("Workspace name cannot be empty.")
        aware(self.created_at, "created_at")
        aware(self.updated_at, "updated_at")


@dataclass(frozen=True, slots=True)
class WorkspaceMember:
    workspace_id: UUID
    user_id: UUID
    role: WorkspaceRole = WorkspaceRole.VIEWER
    status: MembershipStatus = MembershipStatus.ACTIVE
    id: UUID = field(default_factory=uuid4)
    created_at: datetime = field(default_factory=utc_now)
    updated_at: datetime = field(default_factory=utc_now)
