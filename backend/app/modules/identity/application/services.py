import hashlib
import secrets
from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError

from app.modules.identity.application.ports import UnitOfWorkFactory
from app.modules.identity.domain.entities import (
    AuthSession,
    LocalCredential,
    User,
    Workspace,
    WorkspaceMember,
)
from app.modules.identity.domain.enums import (
    Capability,
    MembershipStatus,
    UserStatus,
    WorkspaceRole,
    WorkspaceStatus,
)
from app.modules.identity.domain.exceptions import (
    AuthenticationError,
    AuthorizationError,
    ConflictError,
    InvalidMembershipError,
    NotFoundError,
)

ROLE_CAPABILITIES = {
    WorkspaceRole.VIEWER: frozenset({Capability.READ_WORKSPACE}),
    WorkspaceRole.EDITOR: frozenset(
        {Capability.READ_WORKSPACE, Capability.EDIT_FINANCE}
    ),
    WorkspaceRole.OWNER: frozenset(Capability),
}


def normalize_email(email: str) -> str:
    return email.strip().lower()


def secret_hash(secret: str) -> str:
    return hashlib.sha256(secret.encode("utf-8")).hexdigest()


class IdentityService:
    def __init__(
        self,
        unit_of_work_factory: UnitOfWorkFactory,
        *,
        public_registration_enabled: bool = False,
        password_hasher: PasswordHasher | None = None,
        session_ttl: timedelta = timedelta(hours=12),
    ) -> None:
        self._unit_of_work_factory = unit_of_work_factory
        self._public_registration_enabled = public_registration_enabled
        self._password_hasher = password_hasher or PasswordHasher()
        self._session_ttl = session_ttl

    def create_first_user(
        self,
        *,
        email: str,
        password: str,
        display_name: str | None = None,
    ) -> User:
        if not password:
            raise AuthenticationError("Password is required.")
        normalized = normalize_email(email)
        with self._unit_of_work_factory() as uow:
            if uow.users.get_by_email(normalized) is not None:
                raise ConflictError("A user with this email already exists.")
            user = User(uuid4(), normalized, display_name)
            uow.users.add(user)
            uow.credentials.add(
                LocalCredential(
                    user_id=user.id,
                    password_hash=self._password_hasher.hash(password),
                )
            )
            return user

    def register_public(
        self, *, email: str, password: str, display_name: str | None = None
    ) -> User:
        if not self._public_registration_enabled:
            raise ConflictError("Public registration is disabled.")
        return self.create_first_user(
            email=email, password=password, display_name=display_name
        )

    def authenticate(
        self, *, email: str, password: str
    ) -> tuple[User, str, AuthSession]:
        normalized = normalize_email(email)
        with self._unit_of_work_factory() as uow:
            user = uow.users.get_by_email(normalized)
            credential = uow.credentials.get(user.id) if user is not None else None
            if user is None or user.status != UserStatus.ACTIVE or credential is None:
                raise AuthenticationError("Authentication failed.")
            try:
                valid = self._password_hasher.verify(credential.password_hash, password)
            except VerifyMismatchError:
                valid = False
            if not valid:
                raise AuthenticationError("Authentication failed.")

            secret = secrets.token_urlsafe(32)
            now = datetime.now(UTC)
            session = AuthSession(
                id=uuid4(),
                user_id=user.id,
                secret_hash=secret_hash(secret),
                created_at=now,
                expires_at=now + self._session_ttl,
            )
            uow.sessions.add(session)
            return user, secret, session

    def resolve_session(self, secret: str) -> tuple[User, AuthSession]:
        with self._unit_of_work_factory() as uow:
            session = uow.sessions.get_by_secret_hash(secret_hash(secret))
            if (
                session is None
                or session.revoked_at is not None
                or session.expires_at <= datetime.now(UTC)
            ):
                raise AuthenticationError("Authentication failed.")
            user = uow.users.get(session.user_id)
            if user is None or user.status != UserStatus.ACTIVE:
                raise AuthenticationError("Authentication failed.")
            return user, session

    def revoke_session(self, secret: str) -> None:
        with self._unit_of_work_factory() as uow:
            session = uow.sessions.get_by_secret_hash(secret_hash(secret))
            if session is not None:
                uow.sessions.revoke(session.id, datetime.now(UTC))

    def change_password(self, *, user_id: UUID, new_password: str) -> None:
        if not new_password:
            raise AuthenticationError("Password is required.")
        now = datetime.now(UTC)
        with self._unit_of_work_factory() as uow:
            credential = uow.credentials.get(user_id)
            if credential is None:
                raise NotFoundError("Credential was not found.")
            uow.credentials.update(
                LocalCredential(
                    user_id=user_id,
                    password_hash=self._password_hasher.hash(new_password),
                    password_changed_at=now,
                    created_at=credential.created_at,
                    updated_at=now,
                )
            )
            uow.sessions.revoke_for_user(user_id, now)

    def disable_user(self, *, user_id: UUID) -> User:
        now = datetime.now(UTC)
        with self._unit_of_work_factory() as uow:
            user = uow.users.get(user_id)
            if user is None:
                raise NotFoundError("User was not found.")
            updated = User(
                id=user.id,
                email=user.email,
                display_name=user.display_name,
                status=UserStatus.DISABLED,
                created_at=user.created_at,
                updated_at=now,
            )
            uow.users.set_status(updated)
            uow.sessions.revoke_for_user(user_id, now)
            return updated

    def create_workspace(
        self, *, creator_user_id: UUID, name: str, workspace_id: UUID | None = None
    ) -> Workspace:
        creator = None
        with self._unit_of_work_factory() as uow:
            creator = uow.users.get(creator_user_id)
            if creator is None or creator.status != UserStatus.ACTIVE:
                raise AuthorizationError(
                    "The user is not allowed to create a workspace."
                )
            workspace = Workspace(id=workspace_id or uuid4(), name=name)
            uow.workspaces.add(workspace)
            uow.memberships.add(
                WorkspaceMember(
                    workspace_id=workspace.id,
                    user_id=creator.id,
                    role=WorkspaceRole.OWNER,
                    status=MembershipStatus.ACTIVE,
                )
            )
            return workspace

    def list_workspaces(
        self, *, user_id: UUID
    ) -> tuple[tuple[Workspace, WorkspaceMember], ...]:
        with self._unit_of_work_factory() as uow:
            memberships = uow.memberships.list_for_user(user_id)
            result: list[tuple[Workspace, WorkspaceMember]] = []
            for membership in memberships:
                workspace = uow.workspaces.get(membership.workspace_id)
                if workspace is not None and workspace.status == WorkspaceStatus.ACTIVE:
                    result.append((workspace, membership))
            return tuple(result)

    def require_capability(
        self,
        *,
        user_id: UUID,
        workspace_id: UUID,
        capability: Capability,
    ) -> WorkspaceMember:
        with self._unit_of_work_factory() as uow:
            user = uow.users.get(user_id)
            workspace = uow.workspaces.get(workspace_id)
            if user is None or user.status != UserStatus.ACTIVE:
                raise AuthorizationError("Access denied.")
            if workspace is None or workspace.status != WorkspaceStatus.ACTIVE:
                raise AuthorizationError("Access denied.")
            member = uow.memberships.get(workspace_id, user_id)
            if (
                member is None
                or member.status != MembershipStatus.ACTIVE
                or capability not in ROLE_CAPABILITIES[member.role]
            ):
                raise AuthorizationError("Access denied.")
            return member

    def add_member(
        self,
        *,
        actor_user_id: UUID,
        workspace_id: UUID,
        target_user_id: UUID,
        role: WorkspaceRole,
    ) -> WorkspaceMember:
        self.require_capability(
            user_id=actor_user_id,
            workspace_id=workspace_id,
            capability=Capability.MANAGE_MEMBERS,
        )
        with self._unit_of_work_factory() as uow:
            uow.workspaces.get(workspace_id, for_update=True)
            target = uow.users.get(target_user_id)
            if target is None or target.status != UserStatus.ACTIVE:
                raise InvalidMembershipError("Target user must be active.")
            existing = uow.memberships.get(workspace_id, target_user_id)
            if existing is not None:
                raise ConflictError("The user is already a workspace member.")
            member = WorkspaceMember(
                workspace_id=workspace_id,
                user_id=target_user_id,
                role=role,
                status=MembershipStatus.ACTIVE,
            )
            uow.memberships.add(member)
            return member

    def change_member(
        self,
        *,
        actor_user_id: UUID,
        workspace_id: UUID,
        target_user_id: UUID,
        role: WorkspaceRole | None = None,
        status: MembershipStatus | None = None,
    ) -> WorkspaceMember:
        self.require_capability(
            user_id=actor_user_id,
            workspace_id=workspace_id,
            capability=Capability.MANAGE_MEMBERS,
        )
        with self._unit_of_work_factory() as uow:
            uow.workspaces.get(workspace_id, for_update=True)
            member = uow.memberships.get(workspace_id, target_user_id, for_update=True)
            if member is None:
                raise NotFoundError("Workspace membership was not found.")
            updated_role = role if role is not None else member.role
            updated_status = status if status is not None else member.status
            updated = WorkspaceMember(
                id=member.id,
                workspace_id=member.workspace_id,
                user_id=member.user_id,
                role=updated_role,
                status=updated_status,
                created_at=member.created_at,
                updated_at=datetime.now(UTC),
            )
            if (
                member.role == WorkspaceRole.OWNER
                or updated_role != member.role
                or updated_status != member.status
            ):
                projected_owner_count = uow.memberships.active_owner_count(workspace_id)
                if member.role == WorkspaceRole.OWNER and (
                    updated_role != WorkspaceRole.OWNER
                    or updated_status != MembershipStatus.ACTIVE
                ):
                    projected_owner_count -= 1
                if projected_owner_count < 1:
                    raise InvalidMembershipError(
                        "An active workspace must retain at least one active owner."
                    )
            uow.memberships.update(updated)
            return updated
