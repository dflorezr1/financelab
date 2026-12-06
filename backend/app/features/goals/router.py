from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.features.auth.dependencies import (
    get_current_user,
    require_csrf,
)
from app.features.goals import service
from app.features.goals.schemas import (
    GoalCreate,
    GoalResponse,
    GoalUpdate,
)
from app.features.users.models import User


router = APIRouter(
    prefix="/goals",
    tags=["Savings Goals"],
)


@router.get("", response_model=list[GoalResponse])
def list_goals(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return service.list_goals(db, user.id)


@router.post(
    "",
    response_model=GoalResponse,
    status_code=201,
    dependencies=[Depends(require_csrf)],
)
def create_goal(
    data: GoalCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return service.create_goal(db, user.id, data)


@router.put(
    "/{goal_id}",
    response_model=GoalResponse,
    dependencies=[Depends(require_csrf)],
)
def update_goal(
    goal_id: UUID,
    data: GoalUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    goal = service.update_goal(
        db, user.id, goal_id, data
    )

    if goal is None:
        raise HTTPException(404, "Goal not found.")

    return goal


@router.delete(
    "/{goal_id}",
    status_code=204,
    dependencies=[Depends(require_csrf)],
)
def delete_goal(
    goal_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if not service.delete_goal(db, user.id, goal_id):
        raise HTTPException(404, "Goal not found.")

    return Response(status_code=204)
