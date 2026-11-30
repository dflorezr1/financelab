from datetime import datetime
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, SessionTransaction, sessionmaker

from app.modules.identity.domain.entities import (
    AuthSession,
    LocalCredential,
    User,
    Workspace,
    WorkspaceMember,
)
from app.modules.identity.domain.enums import (
    MembershipStatus,
    UserStatus,
    WorkspaceRole,
    WorkspaceStatus,
)
from app.modules.identity.domain.exceptions import ConflictError
from app.modules.identity.infrastructure.models import (
    AuthSessionModel,
    LocalCredentialModel,
    UserModel,
    WorkspaceMemberModel,
    WorkspaceModel,
)


class SqlAlchemyUserRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def add(self, user: User) -> None:
        self._session.add(
            UserModel(
                id=user.id,
                normalized_email=user.email,
                display_name=user.display_name,
                status=user.status.value,
                created_at=user.created_at,
                updated_at=user.updated_at,
            )
        )
        self._session.flush()

    def get_by_email(self, normalized_email: str) -> User | None:
        model = self._session.scalar(
            select(UserModel).where(UserModel.normalized_email == normalized_email)
        )
        return _user(model) if model else None

    def get(self, user_id: UUID) -> User | None:
        model = self._session.get(UserModel, user_id)
        return _user(model) if model else None

    def set_status(self, user: User) -> None:
        model = self._session.get(UserModel, user.id)
        if model:
            model.status = user.status.value
            model.updated_at = user.updated_at


class SqlAlchemyCredentialRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def add(self, credential: LocalCredential) -> None:
        self._session.add(
            LocalCredentialModel(
                user_id=credential.user_id,
                password_hash=credential.password_hash,
                password_changed_at=credential.password_changed_at,
                created_at=credential.created_at,
                updated_at=credential.updated_at,
            )
        )
        self._session.flush()

    def get(self, user_id: UUID) -> LocalCredential | None:
        model = self._session.get(LocalCredentialModel, user_id)
        return (
            LocalCredential(
                user_id=model.user_id,
                password_hash=model.password_hash,
                password_changed_at=model.password_changed_at,
                created_at=model.created_at,
                updated_at=model.updated_at,
            )
            if model
            else None
        )

    def update(self, credential: LocalCredential) -> None:
        model = self._session.get(LocalCredentialModel, credential.user_id)
        if model:
            model.password_hash = credential.password_hash
            model.password_changed_at = credential.password_changed_at
            model.updated_at = credential.updated_at


class SqlAlchemySessionRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def add(self, session: AuthSession) -> None:
        self._session.add(
            AuthSessionModel(
                id=session.id,
                user_id=session.user_id,
                secret_hash=session.secret_hash,
                created_at=session.created_at,
                expires_at=session.expires_at,
                revoked_at=session.revoked_at,
                rotated_from_id=session.rotated_from_id,
            )
        )
        self._session.flush()

    def get_by_secret_hash(self, secret_hash: str) -> AuthSession | None:
        model = self._session.scalar(
            select(AuthSessionModel).where(AuthSessionModel.secret_hash == secret_hash)
        )
        return _session(model) if model else None

    def revoke(self, session_id: UUID, revoked_at: datetime) -> None:
        model = self._session.get(AuthSessionModel, session_id)
        if model and model.revoked_at is None:
            model.revoked_at = revoked_at

    def revoke_for_user(self, user_id: UUID, revoked_at: datetime) -> None:
        models = self._session.scalars(
            select(AuthSessionModel).where(
                AuthSessionModel.user_id == user_id,
                AuthSessionModel.revoked_at.is_(None),
            )
        )
        for model in models:
            model.revoked_at = revoked_at


class SqlAlchemyWorkspaceRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def add(self, workspace: Workspace) -> None:
        self._session.add(
            WorkspaceModel(
                id=workspace.id,
                name=workspace.name,
                status=workspace.status.value,
                created_at=workspace.created_at,
                updated_at=workspace.updated_at,
            )
        )
        self._session.flush()

    def get(self, workspace_id: UUID, *, for_update: bool = False) -> Workspace | None:
        statement = select(WorkspaceModel).where(WorkspaceModel.id == workspace_id)
        if for_update:
            statement = statement.with_for_update()
        model = self._session.scalar(statement)
        return _workspace(model) if model else None

    def set_status(self, workspace: Workspace) -> None:
        model = self._session.get(WorkspaceModel, workspace.id)
        if model:
            model.status = workspace.status.value
            model.updated_at = workspace.updated_at


class SqlAlchemyMembershipRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def add(self, member: WorkspaceMember) -> None:
        self._session.add(
            WorkspaceMemberModel(
                id=member.id,
                workspace_id=member.workspace_id,
                user_id=member.user_id,
                role=member.role.value,
                status=member.status.value,
                created_at=member.created_at,
                updated_at=member.updated_at,
            )
        )
        self._session.flush()

    def get(
        self, workspace_id: UUID, user_id: UUID, *, for_update: bool = False
    ) -> WorkspaceMember | None:
        statement = select(WorkspaceMemberModel).where(
            WorkspaceMemberModel.workspace_id == workspace_id,
            WorkspaceMemberModel.user_id == user_id,
        )
        if for_update:
            statement = statement.with_for_update()
        model = self._session.scalar(statement)
        return _member(model) if model else None

    def active_owner_count(self, workspace_id: UUID) -> int:
        return len(
            self._session.scalars(
                select(WorkspaceMemberModel).where(
                    WorkspaceMemberModel.workspace_id == workspace_id,
                    WorkspaceMemberModel.status == MembershipStatus.ACTIVE.value,
                    WorkspaceMemberModel.role == WorkspaceRole.OWNER.value,
                )
            ).all()
        )

    def update(self, member: WorkspaceMember) -> None:
        model = self._session.scalar(
            select(WorkspaceMemberModel).where(
                WorkspaceMemberModel.workspace_id == member.workspace_id,
                WorkspaceMemberModel.user_id == member.user_id,
            )
        )
        if model:
            model.role = member.role.value
            model.status = member.status.value
            model.updated_at = member.updated_at

    def list_for_user(self, user_id: UUID) -> tuple[WorkspaceMember, ...]:
        models = self._session.scalars(
            select(WorkspaceMemberModel)
            .where(
                WorkspaceMemberModel.user_id == user_id,
                WorkspaceMemberModel.status == MembershipStatus.ACTIVE.value,
            )
            .order_by(WorkspaceMemberModel.created_at, WorkspaceMemberModel.id)
        ).all()
        return tuple(_member(model) for model in models)


class SqlAlchemyIdentityUnitOfWork:
    def __init__(self, session_factory: sessionmaker[Session]) -> None:
        self._session_factory = session_factory
        self._session: Session | None = None
        self._transaction: SessionTransaction | None = None

    def __enter__(self):
        session = self._session_factory()
        transaction = session.begin()
        self._session = session
        self._transaction = transaction
        transaction.__enter__()
        self.users = SqlAlchemyUserRepository(session)
        self.credentials = SqlAlchemyCredentialRepository(session)
        self.sessions = SqlAlchemySessionRepository(session)
        self.workspaces = SqlAlchemyWorkspaceRepository(session)
        self.memberships = SqlAlchemyMembershipRepository(session)
        return self

    def __exit__(self, exc_type, exc_value, traceback):
        if self._transaction is None:
            return None
        try:
            if isinstance(exc_value, IntegrityError):
                self._transaction.__exit__(exc_type, exc_value, traceback)
                constraint = getattr(
                    getattr(exc_value.orig, "diag", None), "constraint_name", None
                )
                if constraint == "uq_identity_users_normalized_email":
                    raise ConflictError(
                        "A user with this email already exists."
                    ) from exc_value
                if constraint == "uq_identity_workspace_member":
                    raise ConflictError(
                        "The user is already a workspace member."
                    ) from exc_value
                raise ConflictError(
                    "Identity database constraints rejected the transaction."
                ) from exc_value
            return self._transaction.__exit__(exc_type, exc_value, traceback)
        finally:
            if self._session:
                self._session.close()


def _user(model: UserModel) -> User:
    return User(
        id=model.id,
        email=model.normalized_email,
        display_name=model.display_name,
        status=UserStatus(model.status),
        created_at=model.created_at,
        updated_at=model.updated_at,
    )


def _session(model: AuthSessionModel) -> AuthSession:
    return AuthSession(
        id=model.id,
        user_id=model.user_id,
        secret_hash=model.secret_hash,
        created_at=model.created_at,
        expires_at=model.expires_at,
        revoked_at=model.revoked_at,
        rotated_from_id=model.rotated_from_id,
    )


def _workspace(model: WorkspaceModel) -> Workspace:
    return Workspace(
        id=model.id,
        name=model.name,
        status=WorkspaceStatus(model.status),
        created_at=model.created_at,
        updated_at=model.updated_at,
    )


def _member(model: WorkspaceMemberModel) -> WorkspaceMember:
    return WorkspaceMember(
        id=model.id,
        workspace_id=model.workspace_id,
        user_id=model.user_id,
        role=WorkspaceRole(model.role),
        status=MembershipStatus(model.status),
        created_at=model.created_at,
        updated_at=model.updated_at,
    )
