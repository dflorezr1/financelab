from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.features.goals.models import SavingsGoal
from app.features.goals.schemas import GoalCreate


def list_goals(
    db: Session,
    user_id: UUID,
) -> list[SavingsGoal]:
    statement = (
        select(SavingsGoal)
        .where(SavingsGoal.user_id == user_id)
        .order_by(SavingsGoal.created_at, SavingsGoal.id)
    )

    return list(db.scalars(statement).all())


def get_goal(
    db: Session,
    user_id: UUID,
    goal_id: UUID,
) -> SavingsGoal | None:
    statement = select(SavingsGoal).where(
        SavingsGoal.user_id == user_id,
        SavingsGoal.id == goal_id,
    )

    return db.scalar(statement)


def create_goal(
    db: Session,
    user_id: UUID,
    data: GoalCreate,
) -> SavingsGoal:
    goal = SavingsGoal(
        user_id=user_id,
        **data.model_dump(),
    )

    db.add(goal)
    db.flush()

    return goal
