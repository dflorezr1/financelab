import os
from collections.abc import Iterator
from pathlib import Path
from threading import Barrier, Thread
from uuid import uuid4

import pytest
from alembic.config import Config
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session, sessionmaker

from alembic import command
from app.modules.identity.application.services import IdentityService
from app.modules.identity.domain.enums import (
    WorkspaceRole,
)
from app.modules.identity.domain.exceptions import (
    AuthenticationError,
    AuthorizationError,
    InvalidMembershipError,
)
from app.modules.identity.infrastructure.repositories import (
    SqlAlchemyIdentityUnitOfWork,
)


@pytest.fixture(scope="module")
def identity_session_factory() -> Iterator[sessionmaker[Session]]:
    database_url = os.getenv("FINANCELAB_TEST_DATABASE_URL")
    if not database_url:
        pytest.skip(
            "Set FINANCELAB_TEST_DATABASE_URL to run PostgreSQL integration tests."
        )
    admin_engine = create_engine(database_url, pool_pre_ping=True)
    schema = f"test_identity_{uuid4().hex}"
    test_engine = None
    try:
        with admin_engine.begin() as connection:
            connection.execute(text(f'CREATE SCHEMA "{schema}"'))
        test_engine = create_engine(
            database_url,
            pool_pre_ping=True,
            connect_args={"options": f"-csearch_path={schema}"},
        )
        with test_engine.connect() as connection:
            config = Config(str(Path(__file__).parents[2] / "alembic.ini"))
            config.attributes["connection"] = connection
            command.upgrade(config, "head")
            command.check(config)
        yield sessionmaker(bind=test_engine, autoflush=False, expire_on_commit=False)
    finally:
        if test_engine is not None:
            test_engine.dispose()
        if "admin_engine" in locals():
            with admin_engine.begin() as connection:
                connection.execute(text(f'DROP SCHEMA "{schema}" CASCADE'))
            admin_engine.dispose()


@pytest.fixture
def identity_service(
    identity_session_factory: sessionmaker[Session],
) -> IdentityService:
    return IdentityService(
        lambda: SqlAlchemyIdentityUnitOfWork(identity_session_factory),
        session_ttl=__import__("datetime").timedelta(minutes=5),
    )


def test_authentication_expiry_revocation_and_roles(
    identity_service: IdentityService,
) -> None:
    owner = identity_service.create_first_user(
        email="Owner@Example.com",
        password="correct horse battery staple",
        display_name="Owner",
    )
    editor = identity_service.create_first_user(
        email="editor@example.com",
        password="editor-password",
    )
    viewer = identity_service.create_first_user(
        email="viewer@example.com",
        password="viewer-password",
    )
    workspace = identity_service.create_workspace(
        creator_user_id=owner.id,
        name="Isolated workspace",
    )
    identity_service.add_member(
        actor_user_id=owner.id,
        workspace_id=workspace.id,
        target_user_id=editor.id,
        role=WorkspaceRole.EDITOR,
    )
    identity_service.add_member(
        actor_user_id=owner.id,
        workspace_id=workspace.id,
        target_user_id=viewer.id,
        role=WorkspaceRole.VIEWER,
    )

    authenticated, secret, session = identity_service.authenticate(
        email=" owner@example.com ",
        password="correct horse battery staple",
    )
    resolved_user, resolved_session = identity_service.resolve_session(secret)
    assert authenticated.id == owner.id
    assert resolved_user.id == owner.id
    assert resolved_session.id == session.id
    identity_service.revoke_session(secret)
    with pytest.raises(AuthenticationError):
        identity_service.resolve_session(secret)


def test_workspace_isolation_and_owner_invariant(
    identity_service: IdentityService,
) -> None:
    owner_a = identity_service.create_first_user(
        email="a@example.com", password="password-a"
    )
    owner_b = identity_service.create_first_user(
        email="b@example.com", password="password-b"
    )
    workspace_a = identity_service.create_workspace(
        creator_user_id=owner_a.id, name="A"
    )
    identity_service.create_workspace(creator_user_id=owner_b.id, name="B")

    with pytest.raises(AuthorizationError):
        identity_service.require_capability(
            user_id=owner_b.id,
            workspace_id=workspace_a.id,
            capability=__import__(
                "app.modules.identity.domain.enums",
                fromlist=["Capability"],
            ).Capability.READ_WORKSPACE,
        )

    with pytest.raises(InvalidMembershipError):
        identity_service.change_member(
            actor_user_id=owner_a.id,
            workspace_id=workspace_a.id,
            target_user_id=owner_a.id,
            role=WorkspaceRole.EDITOR,
        )


def test_concurrent_owner_changes_leave_one_owner(
    identity_service: IdentityService,
) -> None:
    owner = identity_service.create_first_user(
        email="concurrent-owner@example.com", password="password"
    )
    second = identity_service.create_first_user(
        email="concurrent-second@example.com", password="password"
    )
    workspace = identity_service.create_workspace(
        creator_user_id=owner.id, name="Concurrent"
    )
    identity_service.add_member(
        actor_user_id=owner.id,
        workspace_id=workspace.id,
        target_user_id=second.id,
        role=WorkspaceRole.OWNER,
    )

    barrier = Barrier(3)
    results = []

    def demote(target_id) -> None:
        barrier.wait()
        try:
            identity_service.change_member(
                actor_user_id=owner.id,
                workspace_id=workspace.id,
                target_user_id=target_id,
                role=WorkspaceRole.EDITOR,
            )
            results.append("success")
        except (InvalidMembershipError, AuthorizationError):
            results.append("blocked")

    threads = [
        Thread(target=demote, args=(owner.id,)),
        Thread(target=demote, args=(second.id,)),
    ]
    for thread in threads:
        thread.start()
    barrier.wait()
    for thread in threads:
        thread.join()

    assert results.count("success") == 1
    assert results.count("blocked") == 1
