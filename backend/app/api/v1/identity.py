import secrets
from hashlib import sha256
from uuid import UUID

from fastapi import APIRouter, Depends, Request, Response, status

from app.api.v1.dependencies import (
    check_auth_attempt_limit,
    clear_auth_attempts,
    finance_service,
    get_current_user,
    get_session_secret,
    identity_service,
    record_auth_attempt,
)
from app.api.v1.schemas import (
    CsrfResponse,
    ErrorResponse,
    LoginRequest,
    MemberCreateRequest,
    MemberResponse,
    MemberUpdateRequest,
    RegisterRequest,
    SessionResponse,
    UserResponse,
    WorkspaceCreateRequest,
    WorkspaceResponse,
)
from app.core.config import settings
from app.modules.identity.domain.enums import (
    MembershipStatus,
    WorkspaceRole,
)
from app.modules.identity.domain.exceptions import (
    AuthenticationError,
)

router = APIRouter(
    prefix="/auth",
    tags=["authentication"],
    responses={
        401: {"model": ErrorResponse},
        403: {"model": ErrorResponse},
        409: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
        429: {"model": ErrorResponse},
        500: {"model": ErrorResponse},
    },
)


@router.post("/login", response_model=SessionResponse)
def login(
    request: Request,
    body: LoginRequest,
    response: Response,
) -> SessionResponse:
    ip = request.client.host if request.client else "unknown"
    normalized_email = body.email.strip().lower()
    email_fingerprint = sha256(normalized_email.encode("utf-8")).hexdigest()
    attempt_keys = (f"ip:{ip}", f"ip-email:{ip}:{email_fingerprint}")
    for key in attempt_keys:
        check_auth_attempt_limit(key)
    try:
        user, secret, session = identity_service.authenticate(
            email=body.email,
            password=body.password,
        )
    except AuthenticationError:
        for key in attempt_keys:
            record_auth_attempt(key)
        raise
    clear_auth_attempts(attempt_keys[1])

    csrf_token = secrets.token_urlsafe(32)
    response.set_cookie(
        settings.auth_session_cookie_name,
        secret,
        httponly=True,
        secure=settings.secure_cookies,
        samesite="lax",
        max_age=int(session.expires_at.timestamp() - session.created_at.timestamp()),
    )
    response.set_cookie(
        settings.csrf_cookie_name,
        csrf_token,
        httponly=False,
        secure=settings.secure_cookies,
        samesite="lax",
        max_age=int(session.expires_at.timestamp() - session.created_at.timestamp()),
    )
    return SessionResponse(
        user=UserResponse(
            id=user.id,
            email=user.email,
            display_name=user.display_name,
            status=user.status.value,
        )
    )


@router.post(
    "/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
)
def register(body: RegisterRequest) -> UserResponse:
    user = identity_service.register_public(
        email=body.email,
        password=body.password,
        display_name=body.display_name,
    )
    return UserResponse(
        id=user.id,
        email=user.email,
        display_name=user.display_name,
        status=user.status.value,
    )


@router.get("/csrf", response_model=CsrfResponse)
def issue_csrf_token(response: Response) -> CsrfResponse:
    csrf_token = secrets.token_urlsafe(32)
    response.set_cookie(
        settings.csrf_cookie_name,
        csrf_token,
        httponly=False,
        secure=settings.secure_cookies,
        samesite="lax",
        max_age=settings.auth_session_ttl_minutes * 60,
    )
    return CsrfResponse(csrf_token=csrf_token)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(
    request: Request,
    response: Response,
    user=Depends(get_current_user),
) -> Response:
    secret = get_session_secret(request)
    identity_service.revoke_session(secret)
    response.delete_cookie(
        settings.auth_session_cookie_name,
        secure=settings.secure_cookies,
        httponly=True,
        samesite="lax",
    )
    response.delete_cookie(
        settings.csrf_cookie_name,
        secure=settings.secure_cookies,
        samesite="lax",
    )
    response.status_code = status.HTTP_204_NO_CONTENT
    return response


@router.get("/session", response_model=SessionResponse)
def session(user=Depends(get_current_user)) -> SessionResponse:
    return SessionResponse(
        user=UserResponse(
            id=user.id,
            email=user.email,
            display_name=user.display_name,
            status=user.status.value,
        )
    )


workspace_router = APIRouter(
    prefix="/workspaces",
    tags=["workspaces"],
    responses={
        401: {"model": ErrorResponse},
        403: {"model": ErrorResponse},
        404: {"model": ErrorResponse},
        409: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
        500: {"model": ErrorResponse},
    },
)


@workspace_router.post(
    "",
    response_model=WorkspaceResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_workspace(
    body: WorkspaceCreateRequest,
    user=Depends(get_current_user),
) -> WorkspaceResponse:
    workspace = identity_service.create_workspace(
        creator_user_id=user.id,
        name=body.name,
    )
    finance_service.create_workspace(name=workspace.name, workspace_id=workspace.id)
    return WorkspaceResponse(
        id=workspace.id,
        name=workspace.name,
        status=workspace.status.value,
        role="OWNER",
    )


@workspace_router.get("", response_model=list[WorkspaceResponse])
def list_workspaces(user=Depends(get_current_user)) -> list[WorkspaceResponse]:
    return [
        WorkspaceResponse(
            id=workspace.id,
            name=workspace.name,
            status=workspace.status.value,
            role=membership.role.value,
        )
        for workspace, membership in identity_service.list_workspaces(user_id=user.id)
    ]


@workspace_router.post(
    "/{workspace_id}/members",
    response_model=MemberResponse,
    status_code=status.HTTP_201_CREATED,
)
def add_member(
    workspace_id: UUID,
    body: MemberCreateRequest,
    user=Depends(get_current_user),
) -> MemberResponse:
    member = identity_service.add_member(
        actor_user_id=user.id,
        workspace_id=workspace_id,
        target_user_id=body.user_id,
        role=WorkspaceRole(body.role),
    )
    return MemberResponse(
        id=member.id,
        workspace_id=member.workspace_id,
        user_id=member.user_id,
        role=member.role.value,
        status=member.status.value,
    )


@workspace_router.patch(
    "/{workspace_id}/members/{target_user_id}",
    response_model=MemberResponse,
)
def change_member(
    workspace_id: UUID,
    target_user_id: UUID,
    body: MemberUpdateRequest,
    user=Depends(get_current_user),
) -> MemberResponse:
    member = identity_service.change_member(
        actor_user_id=user.id,
        workspace_id=workspace_id,
        target_user_id=target_user_id,
        role=WorkspaceRole(body.role) if body.role is not None else None,
        status=MembershipStatus(body.status) if body.status is not None else None,
    )
    return MemberResponse(
        id=member.id,
        workspace_id=member.workspace_id,
        user_id=member.user_id,
        role=member.role.value,
        status=member.status.value,
    )


# ruff: noqa: B008
