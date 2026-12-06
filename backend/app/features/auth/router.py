from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Request,
    Response,
)
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import get_db
from app.features.auth import security, service
from app.features.auth.dependencies import (
    get_current_user,
    get_session_token,
    require_csrf,
)
from app.features.auth.schemas import LoginRequest, RegisterRequest, UserResponse
from app.features.users.models import User
from app.features.users.service import UserAlreadyExistsError, create_user


router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register", response_model=UserResponse, status_code=201)
def register(
    credentials: RegisterRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    content_type = request.headers.get("content-type", "")
    if content_type.split(";")[0].strip().lower() != "application/json":
        raise HTTPException(status_code=415, detail="JSON content type required.")

    try:
        user = create_user(db, credentials.email, credentials.password)
    except UserAlreadyExistsError:
        raise HTTPException(status_code=409, detail="User already exists.") from None

    response.headers["Cache-Control"] = "no-store"
    return user


@router.post("/login", response_model=UserResponse)
def login(
    credentials: LoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    content_type = request.headers.get("content-type", "")

    if content_type.split(";")[0].strip().lower() != "application/json":
        raise HTTPException(
            status_code=415,
            detail="JSON content type required.",
        )

    result = service.login(
        db,
        credentials.email,
        credentials.password,
    )

    if result is None:
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password.",
        )

    user, token = result

    max_age = settings.auth_session_ttl_minutes * 60

    response.set_cookie(
        key=settings.auth_session_cookie_name,
        value=token,
        max_age=max_age,
        httponly=True,
        secure=settings.secure_cookies,
        samesite="strict",
        path="/",
    )

    response.set_cookie(
        key=settings.csrf_cookie_name,
        value=security.generate_csrf_token(token),
        max_age=max_age,
        httponly=False,
        secure=settings.secure_cookies,
        samesite="strict",
        path="/",
    )

    response.headers["Cache-Control"] = "no-store"

    return user


@router.post("/logout", status_code=204)
def logout(
    response: Response,
    db: Session = Depends(get_db),
    token: str = Depends(get_session_token),
    csrf: None = Depends(require_csrf),
):
    service.logout(db, token)

    response.delete_cookie(
        settings.auth_session_cookie_name,
        path="/",
    )

    response.delete_cookie(
        settings.csrf_cookie_name,
        path="/",
    )


@router.get("/me", response_model=UserResponse)
def me(
    response: Response,
    user: User = Depends(get_current_user),
):
    response.headers["Cache-Control"] = "no-store"
    return user
