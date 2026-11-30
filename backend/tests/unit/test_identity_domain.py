from app.modules.identity.application.services import ROLE_CAPABILITIES, normalize_email
from app.modules.identity.domain.enums import (
    Capability,
    WorkspaceRole,
)


def test_email_normalization_is_consistent() -> None:
    assert normalize_email("  User.Name@Example.COM ") == "user.name@example.com"


def test_role_capability_matrix_is_least_privilege() -> None:
    assert Capability.MANAGE_MEMBERS not in ROLE_CAPABILITIES[WorkspaceRole.VIEWER]
    assert Capability.EDIT_FINANCE not in ROLE_CAPABILITIES[WorkspaceRole.VIEWER]
    assert Capability.MANAGE_MEMBERS in ROLE_CAPABILITIES[WorkspaceRole.OWNER]
