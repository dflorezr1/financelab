from uuid import UUID
from datetime import date
from typing import Literal

from app.features.transactions.models import TransactionType
from fastapi import APIRouter, Depends, HTTPException, Query, Response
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
    TransactionUpdate,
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
    month: date | None = None,
    search: str | None = Query(default=None, max_length=100),
    sort: Literal["newest", "oldest"] = "newest",
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if date_from and date_to and date_from > date_to:
        raise HTTPException(422, "Invalid date range.")
    if month and month.day != 1:
        raise HTTPException(422, "Month must be the first day of a month.")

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
        search=search.strip() if search else None,
        sort=sort,
        month=month,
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


@router.put(
    "/{transaction_id}",
    response_model=TransactionResponse,
    dependencies=[Depends(require_csrf)],
)
def update_transaction(
    transaction_id: UUID,
    data: TransactionUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    try:
        transaction = service.update_transaction(db, user.id, transaction_id, data)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    if transaction is None:
        raise HTTPException(404, "Transaction not found.")
    return transaction


@router.delete(
    "/{transaction_id}",
    status_code=204,
    dependencies=[Depends(require_csrf)],
)
def delete_transaction(
    transaction_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Response:
    if not service.delete_transaction(db, user.id, transaction_id):
        raise HTTPException(404, "Transaction not found.")
    return Response(status_code=204)
