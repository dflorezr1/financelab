import argparse
import getpass

from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import SessionLocal
from app.modules.identity.application.services import IdentityService
from app.modules.identity.infrastructure.repositories import (
    SqlAlchemyIdentityUnitOfWork,
)


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Create the first local FinanceLab administrator."
    )
    parser.add_argument("--email")
    parser.add_argument("--display-name")
    parser.add_argument("--password")
    args = parser.parse_args()

    email = args.email or input("Email: ").strip()
    password = args.password or getpass.getpass("Password: ")

    service = IdentityService(
        lambda: SqlAlchemyIdentityUnitOfWork(SessionLocal),
        public_registration_enabled=settings.public_registration_enabled,
    )
    user = service.create_first_user(
        email=email,
        password=password,
        display_name=args.display_name,
    )

    # Bootstrap ownership for workspaces migrated from Personal Finance.
    with SessionLocal() as session:
        for workspace_id in _workspace_ids_without_owner(session):
            with SqlAlchemyIdentityUnitOfWork(SessionLocal) as uow:
                existing = uow.memberships.get(workspace_id, user.id)
                if existing is None:
                    uow.memberships.add(_owner_member(workspace_id, user.id))
                elif (
                    existing.role.value != "OWNER" or existing.status.value != "active"
                ):
                    uow.memberships.update(
                        _owner_member(
                            workspace_id,
                            user.id,
                            member_id=existing.id,
                            created_at=existing.created_at,
                        )
                    )

    print(f"Created first user {user.email}")


def _workspace_ids_without_owner(session: Session):
    from sqlalchemy import select

    from app.modules.identity.infrastructure.models import (
        WorkspaceMemberModel,
        WorkspaceModel,
    )

    workspace_ids = session.scalars(
        select(WorkspaceModel.id).where(WorkspaceModel.status == "active")
    )
    owner_ids = set(
        session.scalars(
            select(WorkspaceMemberModel.workspace_id).where(
                WorkspaceMemberModel.status == "active",
                WorkspaceMemberModel.role == "OWNER",
            )
        )
    )
    return [
        workspace_id for workspace_id in workspace_ids if workspace_id not in owner_ids
    ]


def _owner_member(workspace_id, user_id, *, member_id=None, created_at=None):
    from datetime import datetime
    from uuid import uuid4

    from app.modules.identity.domain.entities import WorkspaceMember
    from app.modules.identity.domain.enums import MembershipStatus, WorkspaceRole

    return WorkspaceMember(
        id=member_id or uuid4(),
        workspace_id=workspace_id,
        user_id=user_id,
        role=WorkspaceRole.OWNER,
        status=MembershipStatus.ACTIVE,
        created_at=created_at or datetime.now().astimezone(),
    )


if __name__ == "__main__":
    main()
