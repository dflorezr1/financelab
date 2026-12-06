from uuid import UUID

from sqlalchemy.orm import Session

from app.features.goals import repository
from app.features.goals.models import SavingsGoal
from app.features.goals.schemas import GoalCreate, GoalUpdate


def list_goals(
    db: Session,
    user_id: UUID,
) -> list[SavingsGoal]:
    return repository.list_goals(db, user_id)


def create_goal(
    db: Session,
    user_id: UUID,
    data: GoalCreate,
) -> SavingsGoal:
    goal = repository.create_goal(db, user_id, data)

    db.commit()
    db.refresh(goal)

    return goal


def update_goal(
    db: Session,
    user_id: UUID,
    goal_id: UUID,
    data: GoalUpdate,
) -> SavingsGoal | None:
    goal = repository.get_goal(db, user_id, goal_id)

    if goal is None:
        return None

    goal.name = data.name
    goal.target_amount = data.target_amount
    goal.target_date = data.target_date

    db.commit()
    db.refresh(goal)

    return goal


def delete_goal(
    db: Session,
    user_id: UUID,
    goal_id: UUID,
) -> bool:
    goal = repository.get_goal(db, user_id, goal_id)

    if goal is None:
        return False

    db.delete(goal)
    db.commit()

    return True
