from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.features.auth.dependencies import get_current_user
from app.features.home import service
from app.features.home.schemas import HomeResponse
from app.features.users.models import User


router = APIRouter(
    prefix="/home",
    tags=["Home"],
)


@router.get("", response_model=HomeResponse)
def get_home(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return service.get_home(db, user)
