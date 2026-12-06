from uuid import UUID
from datetime import date

from app.features.transactions.models import TransactionType
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.features.auth.dependencies import (
    get_current_user,
    require_csrf,
)
from app.features.transactions import service
from app.features.transactions.schemas import (
    TransactionCreate,
    TransactionResponse,
)
from app.features.users.models import User


router = APIRouter(
    prefix="/transactions",
    tags=["Transactions"],
)


@router.get("", response_model=list[TransactionResponse])
def list_transactions(
    account_id: UUID | None = None,
    category_id: UUID | None = None,
    transaction_type: TransactionType | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if date_from and date_to and date_from > date_to:
        raise HTTPException(422, "Invalid date range.")

    return service.list_transactions(
        db=db,
        user_id=user.id,
        account_id=account_id,
        limit=limit,
        offset=offset,
        date_from=date_from,
        date_to=date_to,
        category_id=category_id,
        transaction_type=transaction_type,
    )

@router.post(
    "",
    response_model=TransactionResponse,
    status_code=201,
    dependencies=[Depends(require_csrf)],
)
def create_transaction(
    data: TransactionCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    try:
        return service.create_transaction(
            db, user.id, data
        )

    except ValueError as exc:
        raise HTTPException(
            status_code=422,
            detail=str(exc),
        ) from exc
