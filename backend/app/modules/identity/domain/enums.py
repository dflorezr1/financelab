from enum import StrEnum


class UserStatus(StrEnum):
    ACTIVE = "active"
    DISABLED = "disabled"


class WorkspaceStatus(StrEnum):
    ACTIVE = "active"
    ARCHIVED = "archived"


class WorkspaceRole(StrEnum):
    OWNER = "OWNER"
    EDITOR = "EDITOR"
    VIEWER = "VIEWER"


class MembershipStatus(StrEnum):
    ACTIVE = "active"
    SUSPENDED = "suspended"


class Capability(StrEnum):
    READ_WORKSPACE = "read_workspace"
    EDIT_FINANCE = "edit_finance"
    MANAGE_MEMBERS = "manage_members"
    CHANGE_WORKSPACE = "change_workspace"
