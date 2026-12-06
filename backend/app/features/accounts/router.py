from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.features.accounts import service
from app.features.accounts.schemas import (
    AccountCreate,
    AccountResponse,
    AccountUpdate,
)
from app.features.auth.dependencies import (
    get_current_user,
    require_csrf,
)
from app.features.users.models import User


router = APIRouter(
    prefix="/accounts",
    tags=["Accounts"],
)


@router.get("", response_model=list[AccountResponse])
def list_accounts(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return service.list_accounts(db, user.id)


@router.post(
    "",
    response_model=AccountResponse,
    status_code=201,
    dependencies=[Depends(require_csrf)],
)
def create_account(
    data: AccountCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return service.create_account(db, user.id, data)


@router.put(
    "/{account_id}",
    response_model=AccountResponse,
    dependencies=[Depends(require_csrf)],
)
def update_account(
    account_id: UUID,
    data: AccountUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    account = service.update_account(
        db, user.id, account_id, data
    )

    if account is None:
        raise HTTPException(404, "Account not found.")

    return account


@router.post(
    "/{account_id}/archive",
    response_model=AccountResponse,
    dependencies=[Depends(require_csrf)],
)
def archive_account(
    account_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    account = service.archive_account(
        db, user.id, account_id
    )

    if account is None:
        raise HTTPException(404, "Account not found.")

    return account


@router.delete(
    "/{account_id}",
    status_code=204,
    dependencies=[Depends(require_csrf)],
)
def delete_account(
    account_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Response:
    if not service.delete_account(db, user.id, account_id):
        raise HTTPException(404, "Account not found.")

    return Response(status_code=204)
