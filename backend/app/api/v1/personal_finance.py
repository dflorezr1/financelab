from datetime import date
from decimal import Decimal, InvalidOperation
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, Query

from app.api.v1.dependencies import finance_service, get_current_user, identity_service
from app.api.v1.schemas import (
    AccountBalanceItemResponse,
    AccountBalanceSummaryResponse,
    AccountCreateRequest,
    AccountResponse,
    AccountUpdateRequest,
    BalanceResponse,
    CategoryCreateRequest,
    CategoryResponse,
    ErrorResponse,
    ExpenseRequest,
    FinancialSummaryResponse,
    IncomeRequest,
    JournalEntryResponse,
    OpeningBalanceRequest,
    PostingResponse,
    ReversalRequest,
    TransferRequest,
)
from app.modules.identity.domain.enums import Capability
from app.modules.identity.domain.exceptions import AuthorizationError
from app.modules.personal_finance.domain.enums import (
    AccountSubtype,
    AccountType,
    CategoryKind,
)

router = APIRouter(
    prefix="/workspaces/{workspace_id}",
    tags=["personal-finance"],
    responses={
        401: {"model": ErrorResponse},
        403: {"model": ErrorResponse},
        404: {"model": ErrorResponse},
        409: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
        500: {"model": ErrorResponse},
    },
)


def require_workspace(
    workspace_id: UUID,
    capability: Capability,
    user,
) -> None:
    try:
        identity_service.require_capability(
            user_id=user.id,
            workspace_id=workspace_id,
            capability=capability,
        )
    except AuthorizationError as exc:
        raise HTTPException(
            status_code=403,
            detail={"code": "forbidden", "message": "Workspace access denied."},
        ) from exc


def parse_decimal(value: str) -> Decimal:
    try:
        amount = Decimal(value)
    except InvalidOperation as exc:
        raise HTTPException(
            status_code=422,
            detail={"code": "invalid_amount", "message": "Invalid decimal amount."},
        ) from exc
    if not amount.is_finite():
        raise HTTPException(
            status_code=422,
            detail={"code": "invalid_amount", "message": "Invalid decimal amount."},
        )
    return amount


def account_response(account) -> AccountResponse:
    return AccountResponse(
        id=account.id,
        workspace_id=account.workspace_id,
        name=account.name,
        account_type=account.account_type.value,
        account_subtype=(
            account.account_subtype.value
            if account.account_subtype is not None
            else None
        ),
        institution=account.institution,
        currency_id=account.currency_id,
        archived=account.is_archived,
        created_at=account.created_at,
        updated_at=account.updated_at,
    )


@router.post(
    "/accounts",
    response_model=AccountResponse,
    status_code=201,
)
def create_account(
    workspace_id: UUID,
    body: AccountCreateRequest,
    user=Depends(get_current_user),
) -> AccountResponse:
    require_workspace(workspace_id, Capability.EDIT_FINANCE, user)
    account = finance_service.create_account(
        workspace_id=workspace_id,
        name=body.name,
        account_type=AccountType(body.account_type),
        account_subtype=(
            AccountSubtype(body.account_subtype)
            if body.account_subtype is not None
            else None
        ),
        institution=body.institution,
    )
    return account_response(account)


@router.patch("/accounts/{account_id}", response_model=AccountResponse)
def update_account(
    workspace_id: UUID,
    account_id: UUID,
    body: AccountUpdateRequest,
    user=Depends(get_current_user),
) -> AccountResponse:
    require_workspace(workspace_id, Capability.EDIT_FINANCE, user)
    account = finance_service.update_account(
        workspace_id=workspace_id,
        account_id=account_id,
        name=body.name,
        institution=body.institution,
    )
    return account_response(account)


@router.post("/accounts/{account_id}/archive", response_model=AccountResponse)
def archive_account(
    workspace_id: UUID,
    account_id: UUID,
    user=Depends(get_current_user),
) -> AccountResponse:
    require_workspace(workspace_id, Capability.EDIT_FINANCE, user)
    account = finance_service.archive_account(
        workspace_id=workspace_id,
        account_id=account_id,
    )
    return account_response(account)


@router.get("/accounts", response_model=list[AccountResponse])
def list_accounts(
    workspace_id: UUID,
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    user=Depends(get_current_user),
) -> list[AccountResponse]:
    require_workspace(workspace_id, Capability.READ_WORKSPACE, user)
    return [
        account_response(account)
        for account in finance_service.list_accounts(
            workspace_id=workspace_id,
            limit=limit,
            offset=offset,
        )
    ]


@router.get(
    "/accounts/summary",
    response_model=AccountBalanceSummaryResponse,
)
def account_balance_summary(
    workspace_id: UUID,
    user=Depends(get_current_user),
) -> AccountBalanceSummaryResponse:
    require_workspace(workspace_id, Capability.READ_WORKSPACE, user)
    currency_code, assets, liabilities, net_worth, balances = (
        finance_service.account_balance_summary(workspace_id=workspace_id)
    )
    return AccountBalanceSummaryResponse(
        workspace_id=workspace_id,
        currency_code=currency_code,
        assets=format(assets, "f"),
        liabilities=format(liabilities, "f"),
        net_worth=format(net_worth, "f"),
        balances=[
            AccountBalanceItemResponse(
                account_id=account_id,
                balance=format(balance, "f"),
            )
            for account_id, balance in balances
        ],
    )


@router.post(
    "/categories",
    response_model=CategoryResponse,
    status_code=201,
)
def create_category(
    workspace_id: UUID,
    body: CategoryCreateRequest,
    user=Depends(get_current_user),
) -> CategoryResponse:
    require_workspace(workspace_id, Capability.EDIT_FINANCE, user)
    category = finance_service.create_category(
        workspace_id=workspace_id,
        name=body.name,
        kind=CategoryKind(body.kind),
    )
    return CategoryResponse(
        id=category.id,
        workspace_id=category.workspace_id,
        name=category.name,
        kind=category.kind.value,
        archived=category.is_archived,
        created_at=category.created_at,
        updated_at=category.updated_at,
    )


@router.get("/categories", response_model=list[CategoryResponse])
def list_categories(
    workspace_id: UUID,
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    user=Depends(get_current_user),
) -> list[CategoryResponse]:
    require_workspace(workspace_id, Capability.READ_WORKSPACE, user)
    categories = finance_service.list_categories(
        workspace_id=workspace_id,
        limit=limit,
        offset=offset,
    )
    return [
        CategoryResponse(
            id=category.id,
            workspace_id=category.workspace_id,
            name=category.name,
            kind=category.kind.value,
            archived=category.is_archived,
            created_at=category.created_at,
            updated_at=category.updated_at,
        )
        for category in categories
    ]


def entry_response(entry) -> JournalEntryResponse:
    return JournalEntryResponse(
        id=entry.id,
        workspace_id=entry.workspace_id,
        effective_date=entry.effective_date,
        description=entry.description,
        postings=[
            PostingResponse(
                id=posting.id,
                account_id=posting.account_id,
                category_id=posting.category_id,
                currency_id=posting.currency_id,
                amount=format(posting.amount, "f"),
            )
            for posting in entry.postings
        ],
        reversal_of_id=entry.reversal_of_id,
        opening_account_id=entry.opening_account_id,
        idempotency_key=entry.idempotency_key,
        created_at=entry.created_at,
    )


@router.post("/income", response_model=JournalEntryResponse, status_code=201)
def record_income(
    workspace_id: UUID,
    body: IncomeRequest,
    idempotency_key: UUID = Header(..., alias="Idempotency-Key"),
    user=Depends(get_current_user),
) -> JournalEntryResponse:
    require_workspace(workspace_id, Capability.EDIT_FINANCE, user)
    entry = finance_service.record_income(
        workspace_id=workspace_id,
        idempotency_key=idempotency_key,
        effective_date=body.effective_date,
        description=body.description,
        receiving_account_id=body.receiving_account_id,
        income_account_id=body.income_account_id,
        amount=parse_decimal(body.amount),
        category_id=body.category_id,
    )
    return entry_response(entry)


@router.post("/expenses", response_model=JournalEntryResponse, status_code=201)
def record_expense(
    workspace_id: UUID,
    body: ExpenseRequest,
    idempotency_key: UUID = Header(..., alias="Idempotency-Key"),
    user=Depends(get_current_user),
) -> JournalEntryResponse:
    require_workspace(workspace_id, Capability.EDIT_FINANCE, user)
    entry = finance_service.record_expense(
        workspace_id=workspace_id,
        idempotency_key=idempotency_key,
        effective_date=body.effective_date,
        description=body.description,
        expense_account_id=body.expense_account_id,
        funding_account_id=body.funding_account_id,
        amount=parse_decimal(body.amount),
        category_id=body.category_id,
    )
    return entry_response(entry)


@router.post("/transfers", response_model=JournalEntryResponse, status_code=201)
def transfer(
    workspace_id: UUID,
    body: TransferRequest,
    idempotency_key: UUID = Header(..., alias="Idempotency-Key"),
    user=Depends(get_current_user),
) -> JournalEntryResponse:
    require_workspace(workspace_id, Capability.EDIT_FINANCE, user)
    entry = finance_service.transfer(
        workspace_id=workspace_id,
        idempotency_key=idempotency_key,
        effective_date=body.effective_date,
        description=body.description,
        source_account_id=body.source_account_id,
        destination_account_id=body.destination_account_id,
        amount=parse_decimal(body.amount),
    )
    return entry_response(entry)


@router.post("/opening-balances", response_model=JournalEntryResponse, status_code=201)
def opening_balance(
    workspace_id: UUID,
    body: OpeningBalanceRequest,
    idempotency_key: UUID = Header(..., alias="Idempotency-Key"),
    user=Depends(get_current_user),
) -> JournalEntryResponse:
    require_workspace(workspace_id, Capability.EDIT_FINANCE, user)
    entry = finance_service.record_opening_balance(
        workspace_id=workspace_id,
        idempotency_key=idempotency_key,
        account_id=body.account_id,
        effective_date=body.effective_date,
        amount=parse_decimal(body.amount),
    )
    return entry_response(entry)


@router.post("/reversals", response_model=JournalEntryResponse, status_code=201)
def reversal(
    workspace_id: UUID,
    body: ReversalRequest,
    idempotency_key: UUID = Header(..., alias="Idempotency-Key"),
    user=Depends(get_current_user),
) -> JournalEntryResponse:
    require_workspace(workspace_id, Capability.EDIT_FINANCE, user)
    entry = finance_service.reverse_entry(
        workspace_id=workspace_id,
        idempotency_key=idempotency_key,
        entry_id=body.entry_id,
        effective_date=body.effective_date,
        description=body.description,
    )
    return entry_response(entry)


@router.get("/entries", response_model=list[JournalEntryResponse])
def list_entries(
    workspace_id: UUID,
    date_from: date | None = None,
    date_to: date | None = None,
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    user=Depends(get_current_user),
) -> list[JournalEntryResponse]:
    require_workspace(workspace_id, Capability.READ_WORKSPACE, user)
    if date_from and date_to and date_from > date_to:
        raise HTTPException(
            status_code=422,
            detail={
                "code": "invalid_date_range",
                "message": "date_from must not exceed date_to.",
            },
        )
    entries = finance_service.list_entries(
        workspace_id=workspace_id,
        date_from=date_from,
        date_to=date_to,
        limit=limit,
        offset=offset,
    )
    return [entry_response(entry) for entry in entries]


@router.get("/accounts/{account_id}/balance", response_model=BalanceResponse)
def account_balance(
    workspace_id: UUID,
    account_id: UUID,
    effective_date: date | None = None,
    user=Depends(get_current_user),
) -> BalanceResponse:
    require_workspace(workspace_id, Capability.READ_WORKSPACE, user)
    balance = finance_service.get_account_balance(
        workspace_id=workspace_id,
        account_id=account_id,
        effective_date=effective_date,
    )
    return BalanceResponse(
        account_id=account_id,
        effective_date=effective_date,
        balance=format(balance, "f"),
    )


@router.get("/summary", response_model=FinancialSummaryResponse)
def financial_summary(
    workspace_id: UUID,
    date_from: date | None = None,
    date_to: date | None = None,
    user=Depends(get_current_user),
) -> FinancialSummaryResponse:
    require_workspace(workspace_id, Capability.READ_WORKSPACE, user)
    if date_from and date_to and date_from > date_to:
        raise HTTPException(
            status_code=422,
            detail={
                "code": "invalid_date_range",
                "message": "date_from must not exceed date_to.",
            },
        )
    entry_count, income, expense, net = finance_service.financial_summary(
        workspace_id=workspace_id,
        date_from=date_from,
        date_to=date_to,
    )
    return FinancialSummaryResponse(
        workspace_id=workspace_id,
        date_from=date_from,
        date_to=date_to,
        entry_count=entry_count,
        income=format(income, "f"),
        expense=format(expense, "f"),
        net=format(net, "f"),
    )


# ruff: noqa: B008
