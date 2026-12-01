from decimal import Decimal
from typing import Annotated
from uuid import UUID

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    Header,
    HTTPException,
    Query,
    UploadFile,
)

from app.api.v1.dependencies import bank_import_service, get_current_user
from app.api.v1.personal_finance import require_workspace
from app.api.v1.schemas import (
    BankImportBatchResponse,
    BankImportConfirmationRequest,
    BankImportConfirmationResponse,
    BankImportHistoryItemResponse,
    BankImportHistoryResponse,
    BankImportMatchResponse,
    BankImportPreviewResponse,
    BankImportProfileCreateRequest,
    BankImportProfileResponse,
    BankImportRowCorrectionRequest,
    BankImportRowResponse,
    BankImportRowReviewRequest,
    BankImportRuleCreateRequest,
    BankImportRuleResponse,
    BankImportRuleUpdateRequest,
    ErrorResponse,
)
from app.modules.identity.domain.entities import User
from app.modules.identity.domain.enums import Capability
from app.modules.personal_finance.application.bank_import import BankImportHistoryItem
from app.modules.personal_finance.domain.bank_import import (
    MAX_IMPORT_FILE_BYTES,
    BankImportProfile,
    BankImportRule,
    ImportOperation,
    ImportResolution,
)

router = APIRouter(
    prefix="/workspaces/{workspace_id}",
    tags=["bank-imports"],
    responses={
        401: {"model": ErrorResponse},
        403: {"model": ErrorResponse},
        404: {"model": ErrorResponse},
        409: {"model": ErrorResponse},
        413: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
        500: {"model": ErrorResponse},
    },
)


def _batch_response(batch) -> BankImportBatchResponse:
    return BankImportBatchResponse(
        id=batch.id,
        workspace_id=batch.workspace_id,
        account_id=batch.account_id,
        profile_id=batch.profile_id,
        file_id=batch.file_id,
        status=batch.status.value,
        created_at=batch.created_at,
        expires_at=batch.expires_at,
        confirmed_at=batch.confirmed_at,
    )


def _profile_response(profile: BankImportProfile) -> BankImportProfileResponse:
    return BankImportProfileResponse(
        id=profile.id,
        workspace_id=profile.workspace_id,
        name=profile.name,
        date_column=profile.date_column,
        description_column=profile.description_column,
        amount_column=profile.amount_column,
        debit_column=profile.debit_column,
        credit_column=profile.credit_column,
        external_id_column=profile.external_id_column,
        currency_column=profile.currency_column,
        date_format=profile.date_format,
        delimiter=profile.delimiter,
        encoding=profile.encoding,
        decimal_separator=profile.decimal_separator,
        group_separator=profile.group_separator,
        amount_multiplier=profile.amount_multiplier,
        amount_is_balance_change=profile.amount_is_balance_change,
        created_at=profile.created_at,
    )


def _rule_response(rule: BankImportRule) -> BankImportRuleResponse:
    return BankImportRuleResponse(
        id=rule.id,
        workspace_id=rule.workspace_id,
        name=rule.name,
        match_value=rule.match_value,
        match_mode=rule.match_mode,
        category_id=rule.category_id,
        operation=rule.operation.value,
        priority=rule.priority,
        enabled=rule.enabled,
    )


def _row_response(row) -> BankImportRowResponse:
    return BankImportRowResponse(
        id=row.id,
        batch_id=row.batch_id,
        source_row_number=row.source_row_number,
        raw_values=row.raw_values,
        effective_date=row.effective_date,
        description=row.description,
        amount=format(row.amount, "f") if row.amount is not None else None,
        currency_code=row.currency_code,
        status=row.status.value,
        issues=list(row.issues),
        operation=row.operation.value if row.operation is not None else None,
        resolution=row.resolution.value,
        category_id=row.category_id,
        counter_account_id=row.counter_account_id,
        paired_row_id=row.paired_row_id,
        matched_entry_id=row.matched_entry_id,
        refund_of_id=row.refund_of_id,
        categorization_source=row.categorization_source,
        reviewed_at=row.reviewed_at,
    )


def _history_response(item: BankImportHistoryItem) -> BankImportHistoryItemResponse:
    return BankImportHistoryItemResponse(
        **_batch_response(item.batch).model_dump(),
        filename=item.filename,
        total_rows=item.total_rows,
    )


@router.get(
    "/bank-import-profiles",
    response_model=list[BankImportProfileResponse],
)
def list_profiles(
    workspace_id: UUID,
    user: Annotated[User, Depends(get_current_user)],
) -> list[BankImportProfileResponse]:
    require_workspace(workspace_id, Capability.READ_WORKSPACE, user)
    return [
        _profile_response(profile)
        for profile in bank_import_service.list_profiles(workspace_id)
    ]


@router.post(
    "/bank-import-profiles",
    response_model=BankImportProfileResponse,
    status_code=201,
)
def create_profile(
    workspace_id: UUID,
    body: BankImportProfileCreateRequest,
    user: Annotated[User, Depends(get_current_user)],
) -> BankImportProfileResponse:
    require_workspace(workspace_id, Capability.EDIT_FINANCE, user)
    profile = BankImportProfile(
        workspace_id=workspace_id,
        **body.model_dump(),
    )
    return _profile_response(bank_import_service.create_profile(profile))


@router.get(
    "/bank-import-rules",
    response_model=list[BankImportRuleResponse],
)
def list_rules(
    workspace_id: UUID,
    user: Annotated[User, Depends(get_current_user)],
) -> list[BankImportRuleResponse]:
    require_workspace(workspace_id, Capability.READ_WORKSPACE, user)
    return [
        _rule_response(rule) for rule in bank_import_service.list_rules(workspace_id)
    ]


@router.post(
    "/bank-import-rules",
    response_model=BankImportRuleResponse,
    status_code=201,
)
def create_rule(
    workspace_id: UUID,
    body: BankImportRuleCreateRequest,
    user: Annotated[User, Depends(get_current_user)],
) -> BankImportRuleResponse:
    require_workspace(workspace_id, Capability.EDIT_FINANCE, user)
    rule = BankImportRule(
        workspace_id=workspace_id,
        name=body.name,
        match_value=body.match_value,
        match_mode=body.match_mode,
        category_id=body.category_id,
        operation=ImportOperation(body.operation),
        priority=body.priority,
        enabled=body.enabled,
    )
    return _rule_response(bank_import_service.create_rule(rule))


@router.patch(
    "/bank-import-rules/{rule_id}",
    response_model=BankImportRuleResponse,
)
def update_rule(
    workspace_id: UUID,
    rule_id: UUID,
    body: BankImportRuleUpdateRequest,
    user: Annotated[User, Depends(get_current_user)],
) -> BankImportRuleResponse:
    require_workspace(workspace_id, Capability.EDIT_FINANCE, user)
    values = body.model_dump(exclude_unset=True)
    operation = values.get("operation")
    if operation is not None:
        values["operation"] = ImportOperation(operation)
    rule = bank_import_service.update_rule(
        workspace_id=workspace_id,
        rule_id=rule_id,
        **values,
    )
    return _rule_response(rule)


@router.post(
    "/bank-imports",
    response_model=BankImportBatchResponse,
    status_code=201,
)
async def upload_csv(
    workspace_id: UUID,
    account_id: Annotated[UUID, Form()],
    profile_id: Annotated[UUID, Form()],
    file: Annotated[UploadFile, File()],
    idempotency_key: Annotated[UUID, Header(alias="Idempotency-Key")],
    user: Annotated[User, Depends(get_current_user)],
) -> BankImportBatchResponse:
    require_workspace(workspace_id, Capability.EDIT_FINANCE, user)
    content = await file.read(MAX_IMPORT_FILE_BYTES + 1)
    if len(content) > MAX_IMPORT_FILE_BYTES:
        raise HTTPException(
            status_code=413,
            detail={
                "code": "import_file_too_large",
                "message": "CSV files cannot exceed 10 MB.",
            },
        )
    batch = bank_import_service.stage_csv(
        workspace_id=workspace_id,
        account_id=account_id,
        profile_id=profile_id,
        filename=file.filename or "",
        content=content,
        idempotency_key=idempotency_key,
    )
    return _batch_response(batch)


@router.get(
    "/bank-imports",
    response_model=BankImportHistoryResponse,
)
def list_imports(
    workspace_id: UUID,
    user: Annotated[User, Depends(get_current_user)],
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
) -> BankImportHistoryResponse:
    require_workspace(workspace_id, Capability.READ_WORKSPACE, user)
    page = bank_import_service.history(
        workspace_id=workspace_id,
        limit=limit,
        offset=offset,
    )
    return BankImportHistoryResponse(
        items=[_history_response(item) for item in page.items],
        limit=limit,
        offset=offset,
        total=page.total,
    )


@router.get(
    "/bank-imports/{batch_id}",
    response_model=BankImportPreviewResponse,
)
def preview_import(
    workspace_id: UUID,
    batch_id: UUID,
    user: Annotated[User, Depends(get_current_user)],
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
) -> BankImportPreviewResponse:
    require_workspace(workspace_id, Capability.READ_WORKSPACE, user)
    preview = bank_import_service.preview(
        workspace_id=workspace_id,
        batch_id=batch_id,
        limit=limit,
        offset=offset,
    )
    return BankImportPreviewResponse(
        batch=_batch_response(preview.batch),
        filename=preview.filename,
        limit=limit,
        offset=offset,
        total_rows=preview.total_rows,
        rows=[_row_response(row) for row in preview.rows],
        matches=[
            BankImportMatchResponse(
                id=match.id,
                row_id=match.row_id,
                kind=match.kind.value,
                candidate_row_id=match.candidate_row_id,
                candidate_entry_id=match.candidate_entry_id,
                evidence=match.evidence,
                resolved=match.resolved,
            )
            for match in preview.matches
        ],
    )


@router.patch(
    "/bank-imports/{batch_id}/rows/{row_id}",
    response_model=BankImportRowResponse,
)
def review_import_row(
    workspace_id: UUID,
    batch_id: UUID,
    row_id: UUID,
    body: BankImportRowReviewRequest,
    user: Annotated[User, Depends(get_current_user)],
) -> BankImportRowResponse:
    require_workspace(workspace_id, Capability.EDIT_FINANCE, user)
    row = bank_import_service.review_row(
        workspace_id=workspace_id,
        batch_id=batch_id,
        row_id=row_id,
        resolution=ImportResolution(body.resolution),
        operation=ImportOperation(body.operation) if body.operation else None,
        category_id=body.category_id,
        counter_account_id=body.counter_account_id,
        paired_row_id=body.paired_row_id,
        matched_entry_id=body.matched_entry_id,
        refund_of_id=body.refund_of_id,
    )
    return _row_response(row)


@router.patch(
    "/bank-imports/{batch_id}/rows/{row_id}/correction",
    response_model=BankImportRowResponse,
)
def correct_import_row(
    workspace_id: UUID,
    batch_id: UUID,
    row_id: UUID,
    body: BankImportRowCorrectionRequest,
    user: Annotated[User, Depends(get_current_user)],
) -> BankImportRowResponse:
    require_workspace(workspace_id, Capability.EDIT_FINANCE, user)
    row = bank_import_service.correct_row(
        workspace_id=workspace_id,
        batch_id=batch_id,
        row_id=row_id,
        effective_date=body.effective_date,
        description=body.description,
        amount=Decimal(body.amount),
    )
    return _row_response(row)


@router.post(
    "/bank-imports/{batch_id}/confirm",
    response_model=BankImportConfirmationResponse,
)
def confirm_import(
    workspace_id: UUID,
    batch_id: UUID,
    body: BankImportConfirmationRequest,
    idempotency_key: Annotated[UUID, Header(alias="Idempotency-Key")],
    user: Annotated[User, Depends(get_current_user)],
) -> BankImportConfirmationResponse:
    require_workspace(workspace_id, Capability.EDIT_FINANCE, user)
    entry_ids = bank_import_service.confirm(
        workspace_id=workspace_id,
        batch_id=batch_id,
        row_ids=tuple(body.row_ids),
        idempotency_key=idempotency_key,
    )
    return BankImportConfirmationResponse(
        batch_id=batch_id,
        journal_entry_ids=list(entry_ids),
    )


@router.post(
    "/bank-imports/{batch_id}/cancel",
    response_model=BankImportBatchResponse,
)
def cancel_import(
    workspace_id: UUID,
    batch_id: UUID,
    user: Annotated[User, Depends(get_current_user)],
) -> BankImportBatchResponse:
    require_workspace(workspace_id, Capability.EDIT_FINANCE, user)
    return _batch_response(
        bank_import_service.cancel_batch(
            workspace_id=workspace_id,
            batch_id=batch_id,
        )
    )
