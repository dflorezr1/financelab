from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.features.auth.dependencies import (
    get_current_user,
    require_csrf,
)
from app.features.categories import service
from app.features.categories.schemas import (
    CategoryCreate,
    CategoryResponse,
    CategoryUpdate,
)
from app.features.users.models import User


router = APIRouter(
    prefix="/categories",
    tags=["Categories"],
)


@router.get("", response_model=list[CategoryResponse])
def list_categories(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return service.list_categories(db, user.id)


@router.post(
    "",
    response_model=CategoryResponse,
    status_code=201,
    dependencies=[Depends(require_csrf)],
)
def create_category(
    data: CategoryCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    try:
        return service.create_category(db, user.id, data)

    except ValueError as exc:
        raise HTTPException(409, str(exc)) from exc


@router.put(
    "/{category_id}",
    response_model=CategoryResponse,
    dependencies=[Depends(require_csrf)],
)
def update_category(
    category_id: UUID,
    data: CategoryUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    try:
        category = service.update_category(
            db, user.id, category_id, data
        )

    except ValueError as exc:
        raise HTTPException(409, str(exc)) from exc

    if category is None:
        raise HTTPException(404, "Category not found.")

    return category


@router.delete(
    "/{category_id}",
    status_code=204,
    dependencies=[Depends(require_csrf)],
)
def delete_category(
    category_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    try:
        deleted = service.delete_category(
            db, user.id, category_id
        )

    except ValueError as exc:
        raise HTTPException(409, str(exc)) from exc

    if not deleted:
        raise HTTPException(404, "Category not found.")

    return Response(status_code=204)
