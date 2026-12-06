from datetime import date
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.features.auth.dependencies import (
    get_current_user,
    require_csrf,
)
from app.features.budget import service
from app.features.budget.schemas import (
    BudgetCreate,
    BudgetResponse,
    BudgetUpdate,
    BudgetOverviewResponse,
)
from app.features.users.models import User


router = APIRouter(
    prefix="/budgets",
    tags=["Budgets"],
)


@router.get("", response_model=list[BudgetResponse])
def list_budgets(
    month: date,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if month.day != 1:
        raise HTTPException(422, "Invalid budget month.")

    return service.list_budgets(db, user, month)


@router.post(
    "",
    response_model=BudgetResponse,
    status_code=201,
    dependencies=[Depends(require_csrf)],
)
def create_budget(
    data: BudgetCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    try:
        return service.create_budget(db, user, data)

    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


@router.post(
    "/copy-previous",
    status_code=204,
    dependencies=[Depends(require_csrf)],
)
def copy_previous_budget(
    month: date,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    try:
        service.copy_previous_month(db, user, month)
    except service.BudgetCopyConflict as exc:
        raise HTTPException(409, str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc

    return Response(status_code=204)


@router.put(
    "/{budget_id}",
    response_model=BudgetResponse,
    dependencies=[Depends(require_csrf)],
)
def update_budget(
    budget_id: UUID,
    data: BudgetUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    budget = service.update_budget(
        db, user, budget_id, data
    )

    if budget is None:
        raise HTTPException(404, "Budget not found.")

    return budget


@router.delete(
    "/{budget_id}",
    status_code=204,
    dependencies=[Depends(require_csrf)],
)
def delete_budget(
    budget_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if not service.delete_budget(db, user, budget_id):
        raise HTTPException(404, "Budget not found.")

    return Response(status_code=204)

@router.get(
    "/overview",
    response_model=BudgetOverviewResponse,
)
def budget_overview(
    month: date,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if month.day != 1:
        raise HTTPException(422, "Invalid budget month.")

    return service.get_overview(db, user, month)
