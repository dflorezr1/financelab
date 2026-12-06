from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.features.auth.dependencies import get_current_user
from app.features.evolution import service
from app.features.evolution.schemas import (
    EvolutionPeriod,
    EvolutionResponse,
)
from app.features.users.models import User


router = APIRouter(
    prefix="/evolution",
    tags=["Evolution"],
)


@router.get("", response_model=EvolutionResponse)
def get_evolution(
    period: EvolutionPeriod = EvolutionPeriod.ONE_MONTH,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return service.get_evolution(
        db,
        user,
        period,
    )
