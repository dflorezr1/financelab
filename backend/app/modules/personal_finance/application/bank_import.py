import hashlib
import json
import re
from dataclasses import asdict, dataclass, replace
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from pathlib import PurePath
from uuid import NAMESPACE_URL, UUID, uuid4, uuid5

from app.modules.personal_finance.application.ports import UnitOfWork, UnitOfWorkFactory
from app.modules.personal_finance.application.services import (
    _ensure_internal_account,
    _request_fingerprint,
    _with_idempotency,
)
from app.modules.personal_finance.domain.bank_import import (
    IMPORT_BATCH_TTL_DAYS,
    MAX_CONFIRM_ROWS,
    TRANSFER_MATCH_WINDOW_DAYS,
    BankImportBatch,
    BankImportCandidate,
    BankImportConfirmation,
    BankImportMatch,
    BankImportProfile,
    BankImportRow,
    BankImportRule,
    ImportBatchStatus,
    ImportMatchKind,
    ImportOperation,
    ImportResolution,
    ImportRowStatus,
    infer_operation,
    normalize_description,
    rule_matches,
)
from app.modules.personal_finance.domain.entities import (
    Account,
    JournalEntry,
    Workspace,
)
from app.modules.personal_finance.domain.enums import AccountType, CategoryKind
from app.modules.personal_finance.domain.exceptions import (
    AmountError,
    ConflictError,
    InvalidAccountError,
    InvalidCategoryError,
    InvalidReversalError,
    NotFoundError,
    ValidationError,
)
from app.modules.personal_finance.domain.services import (
    record_expense as build_expense,
)
from app.modules.personal_finance.domain.services import (
    record_expense_refund,
)
from app.modules.personal_finance.domain.services import (
    record_income as build_income,
)
from app.modules.personal_finance.domain.services import (
    transfer as build_transfer,
)
from app.modules.personal_finance.infrastructure.bank_csv import GenericBankCSVAdapter


@dataclass(frozen=True, slots=True)
class BankImportPreview:
    batch: BankImportBatch
    filename: str
    total_rows: int
    rows: tuple[BankImportRow, ...]
    matches: tuple[BankImportMatch, ...]


@dataclass(frozen=True, slots=True)
class BankImportHistoryItem:
    batch: BankImportBatch
    filename: str
    total_rows: int


@dataclass(frozen=True, slots=True)
class BankImportHistoryPage:
    items: tuple[BankImportHistoryItem, ...]
    total: int


class BankImportService:
    def __init__(
        self,
        unit_of_work_factory: UnitOfWorkFactory,
        csv_adapter: GenericBankCSVAdapter | None = None,
    ) -> None:
        self._unit_of_work_factory = unit_of_work_factory
        self._csv_adapter = csv_adapter or GenericBankCSVAdapter()

    def create_profile(self, profile: BankImportProfile) -> BankImportProfile:
        with self._unit_of_work_factory() as uow:
            uow.workspaces.get(profile.workspace_id)
            uow.bank_imports.add_profile(profile)
        return profile

    def list_profiles(self, workspace_id: UUID) -> tuple[BankImportProfile, ...]:
        with self._unit_of_work_factory() as uow:
            uow.workspaces.get(workspace_id)
            return uow.bank_imports.list_profiles(workspace_id)

    def create_rule(self, rule: BankImportRule) -> BankImportRule:
        with self._unit_of_work_factory() as uow:
            uow.workspaces.get(rule.workspace_id)
            category = uow.categories.get(rule.workspace_id, rule.category_id)
            if category.is_archived or category.kind.value != rule.operation.value:
                raise InvalidCategoryError(
                    "Import rule category must be active and match its operation."
                )
            uow.bank_imports.add_rule(rule)
        return rule

    def list_rules(self, workspace_id: UUID) -> tuple[BankImportRule, ...]:
        with self._unit_of_work_factory() as uow:
            uow.workspaces.get(workspace_id)
            return uow.bank_imports.list_rules(workspace_id)

    def update_rule(
        self,
        *,
        workspace_id: UUID,
        rule_id: UUID,
        name: str | None = None,
        match_value: str | None = None,
        match_mode: str | None = None,
        category_id: UUID | None = None,
        operation: ImportOperation | None = None,
        priority: int | None = None,
        enabled: bool | None = None,
    ) -> BankImportRule:
        with self._unit_of_work_factory() as uow:
            uow.workspaces.get(workspace_id, for_update=True)
            existing = next(
                (
                    rule
                    for rule in uow.bank_imports.list_rules(workspace_id)
                    if rule.id == rule_id
                ),
                None,
            )
            if existing is None:
                raise NotFoundError("Import rule was not found in this workspace.")
            updated = replace(
                existing,
                name=name if name is not None else existing.name,
                match_value=(
                    match_value if match_value is not None else existing.match_value
                ),
                match_mode=(
                    match_mode if match_mode is not None else existing.match_mode
                ),
                category_id=(
                    category_id if category_id is not None else existing.category_id
                ),
                operation=operation if operation is not None else existing.operation,
                priority=priority if priority is not None else existing.priority,
                enabled=enabled if enabled is not None else existing.enabled,
            )
            category = uow.categories.get(workspace_id, updated.category_id)
            if category.is_archived or category.kind.value != updated.operation.value:
                raise InvalidCategoryError(
                    "Import rule category must be active and match its operation."
                )
            uow.bank_imports.update_rule(updated)
            return updated

    def history(
        self, *, workspace_id: UUID, limit: int, offset: int
    ) -> BankImportHistoryPage:
        with self._unit_of_work_factory() as uow:
            uow.workspaces.get(workspace_id)
            batches = uow.bank_imports.list_batches(
                workspace_id, limit=limit, offset=offset
            )
            items = tuple(
                BankImportHistoryItem(
                    batch=batch,
                    filename=uow.bank_imports.get_filename(
                        workspace_id, batch.file_id
                    ),
                    total_rows=uow.bank_imports.count_rows(workspace_id, batch.id),
                )
                for batch in batches
            )
            return BankImportHistoryPage(
                items=items,
                total=uow.bank_imports.count_batches(workspace_id),
            )

    def cancel_batch(
        self, *, workspace_id: UUID, batch_id: UUID
    ) -> BankImportBatch:
        now = datetime.now(UTC)
        with self._unit_of_work_factory() as uow:
            uow.workspaces.get(workspace_id, for_update=True)
            uow.bank_imports.expire_pending(workspace_id, now)
            batch = uow.bank_imports.get_batch(
                workspace_id, batch_id, for_update=True
            )
            _require_pending_batch(batch)
            cancelled = replace(batch, status=ImportBatchStatus.CANCELLED)
            uow.bank_imports.update_batch(cancelled)
            return cancelled

    def stage_csv(
        self,
        *,
        workspace_id: UUID,
        account_id: UUID,
        profile_id: UUID,
        filename: str,
        content: bytes,
        idempotency_key: UUID,
    ) -> BankImportBatch:
        safe_filename = _safe_filename(filename)
        with self._unit_of_work_factory() as uow:
            workspace = uow.workspaces.get(workspace_id)
            account = uow.accounts.get(workspace_id, account_id)
            profile = uow.bank_imports.get_profile(workspace_id, profile_id)
            _validate_import_account(uow, workspace, account)
        candidates = self._csv_adapter.parse(content, profile, account.account_type)
        file_sha256 = hashlib.sha256(content).hexdigest()
        request_fingerprint = _request_fingerprint(
            "bank_import_upload",
            workspace_id=workspace_id,
            account_id=account_id,
            profile_id=profile_id,
            file_sha256=file_sha256,
        )
        now = datetime.now(UTC)

        with self._unit_of_work_factory() as uow:
            workspace = uow.workspaces.get(workspace_id, for_update=True)
            account = uow.accounts.get(workspace_id, account_id, for_update=True)
            _validate_import_account(uow, workspace, account)
            uow.bank_imports.expire_pending(workspace_id, now)
            replay = uow.bank_imports.get_batch_by_idempotency_key(
                workspace_id, idempotency_key
            )
            if replay is not None:
                if replay.request_fingerprint != request_fingerprint:
                    raise ConflictError(
                        "Idempotency key was already used for a different import."
                    )
                return replay
            profile = uow.bank_imports.get_profile(workspace_id, profile_id)
            file_id = uuid4()
            profile_snapshot = asdict(profile)
            for key in ("workspace_id", "id", "created_at"):
                profile_snapshot.pop(key)
            batch = BankImportBatch(
                id=uuid4(),
                workspace_id=workspace_id,
                account_id=account_id,
                profile_id=profile_id,
                profile_snapshot=profile_snapshot,
                file_id=file_id,
                status=ImportBatchStatus.PREVIEW,
                file_sha256=file_sha256,
                idempotency_key=idempotency_key,
                request_fingerprint=request_fingerprint,
                created_at=now,
                expires_at=now + timedelta(days=IMPORT_BATCH_TTL_DAYS),
            )
            uow.bank_imports.add_file(
                file_id=file_id,
                workspace_id=workspace_id,
                filename=safe_filename,
                content=content,
                sha256=file_sha256,
            )
            uow.bank_imports.add_batch(batch)

            rules = tuple(
                rule
                for rule in uow.bank_imports.list_rules(workspace_id)
                if rule.enabled
            )
            rows: list[BankImportRow] = []
            matches: list[BankImportMatch] = []
            previously_seen: dict[str, UUID] = {}
            for candidate in candidates:
                row = _candidate_to_row(candidate, batch.id, workspace_id)
                row = _apply_category_rules(uow, row, rules)
                rows.append(row)
                duplicate_rows = uow.bank_imports.find_duplicate_rows(
                    workspace_id,
                    account_id,
                    fingerprint=row.fingerprint,
                    external_transaction_id=row.external_transaction_id,
                )
                for duplicate in duplicate_rows:
                    matches.append(
                        _match(
                            workspace_id,
                            row.id,
                            ImportMatchKind.DUPLICATE_ROW,
                            candidate_row_id=duplicate.id,
                            evidence={"source": "prior_import"},
                        )
                    )
                duplicate_key = row.external_transaction_id or row.fingerprint
                earlier_row_id = previously_seen.get(duplicate_key)
                if earlier_row_id is not None:
                    matches.append(
                        _match(
                            workspace_id,
                            row.id,
                            ImportMatchKind.DUPLICATE_ROW,
                            candidate_row_id=earlier_row_id,
                            evidence={"source": "same_file"},
                        )
                    )
                else:
                    previously_seen[duplicate_key] = row.id

                if (
                    row.effective_date is None
                    or row.amount is None
                    or row.currency_code != "EUR"
                ):
                    continue
                date_from, date_to = _date_window(row.effective_date)
                for entry in uow.journal_entries.find_reconciliation_candidates(
                    workspace_id,
                    account_id,
                    row.amount,
                    date_from=date_from,
                    date_to=date_to,
                ):
                    matches.append(
                        _match(
                            workspace_id,
                            row.id,
                            ImportMatchKind.EXISTING_ENTRY,
                            candidate_entry_id=entry.id,
                            evidence={
                                "effective_date": entry.effective_date.isoformat(),
                                "date_delta_days": abs(
                                    (entry.effective_date - row.effective_date).days
                                ),
                                "signed_amount": format(row.amount, "f"),
                                "already_reconciled": uow.bank_imports.has_entry_link(
                                    workspace_id, entry.id, account_id
                                ),
                            },
                        )
                    )
            uow.bank_imports.add_rows(tuple(rows))

            for row in rows:
                if (
                    row.amount is None
                    or row.effective_date is None
                    or row.currency_code != "EUR"
                ):
                    continue
                date_from, date_to = _date_window(row.effective_date)
                for (
                    candidate_row,
                    candidate_account_id,
                ) in uow.bank_imports.find_transfer_rows(
                    workspace_id,
                    date_from=date_from,
                    date_to=date_to,
                    opposite_amount=-row.amount,
                    account_id=account_id,
                    exclude_row_id=row.id,
                ):
                    candidate_account = uow.accounts.get(
                        workspace_id, candidate_account_id
                    )
                    if candidate_account.is_archived:
                        continue
                    if (
                        candidate_row.effective_date is None
                        or candidate_row.amount is None
                    ):
                        continue
                    matches.append(
                        _match(
                            workspace_id,
                            row.id,
                            ImportMatchKind.TRANSFER_ROW,
                            candidate_row_id=candidate_row.id,
                            evidence={
                                "account_id": str(candidate_account_id),
                                "date_delta_days": abs(
                                    (
                                        candidate_row.effective_date
                                        - row.effective_date
                                    ).days
                                ),
                                "signed_amount": format(candidate_row.amount, "f"),
                            },
                        )
                    )
            uow.bank_imports.add_matches(tuple(matches))
            return batch

    def preview(
        self,
        *,
        workspace_id: UUID,
        batch_id: UUID,
        limit: int = 100,
        offset: int = 0,
    ) -> BankImportPreview:
        with self._unit_of_work_factory() as uow:
            now = datetime.now(UTC)
            uow.bank_imports.expire_pending(workspace_id, now)
            batch = uow.bank_imports.get_batch(workspace_id, batch_id)
            rows = uow.bank_imports.get_rows(
                workspace_id, batch_id, limit=limit, offset=offset
            )
            matches = tuple(
                match
                for row in rows
                for match in uow.bank_imports.list_matches(workspace_id, row.id)
            )
            return BankImportPreview(
                batch=batch,
                filename=uow.bank_imports.get_filename(workspace_id, batch.file_id),
                total_rows=uow.bank_imports.count_rows(workspace_id, batch_id),
                rows=rows,
                matches=matches,
            )

    def correct_row(
        self,
        *,
        workspace_id: UUID,
        batch_id: UUID,
        row_id: UUID,
        effective_date: date,
        description: str,
        amount: Decimal,
    ) -> BankImportRow:
        if not description.strip():
            raise ValidationError("Corrected description cannot be empty.")
        _validate_signed_amount(amount)
        with self._unit_of_work_factory() as uow:
            uow.workspaces.get(workspace_id, for_update=True)
            batch = uow.bank_imports.get_batch(workspace_id, batch_id, for_update=True)
            _require_pending_batch(batch)
            row = uow.bank_imports.get_row(workspace_id, row_id, for_update=True)
            if row.batch_id != batch_id or row.status != ImportRowStatus.INVALID:
                raise ConflictError("Only invalid rows in this batch can be corrected.")
            account = uow.accounts.get(workspace_id, batch.account_id)
            corrected = replace(
                row,
                effective_date=effective_date,
                description=normalize_description(description),
                amount=amount,
                currency_code="EUR",
                fingerprint=_row_fingerprint(
                    effective_date,
                    normalize_description(description),
                    amount,
                    row.external_transaction_id,
                ),
                status=ImportRowStatus.NEEDS_REVIEW,
                issues=(),
                operation=infer_operation(amount, account.account_type),
                reviewed_at=datetime.now(UTC),
            )
            uow.bank_imports.update_row(corrected)
            return corrected

    def review_row(
        self,
        *,
        workspace_id: UUID,
        batch_id: UUID,
        row_id: UUID,
        resolution: ImportResolution,
        operation: ImportOperation | None = None,
        category_id: UUID | None = None,
        counter_account_id: UUID | None = None,
        paired_row_id: UUID | None = None,
        matched_entry_id: UUID | None = None,
        refund_of_id: UUID | None = None,
    ) -> BankImportRow:
        now = datetime.now(UTC)
        with self._unit_of_work_factory() as uow:
            workspace = uow.workspaces.get(workspace_id, for_update=True)
            batch = uow.bank_imports.get_batch(workspace_id, batch_id, for_update=True)
            _require_pending_batch(batch)
            row = uow.bank_imports.get_row(workspace_id, row_id, for_update=True)
            if row.batch_id != batch_id:
                raise ValidationError("Import row does not belong to this batch.")
            if row.status in {
                ImportRowStatus.INVALID,
                ImportRowStatus.POSTED,
                ImportRowStatus.RECONCILED,
                ImportRowStatus.EXCLUDED,
            }:
                raise ConflictError(
                    "Import row cannot be reviewed in its current state."
                )
            account = uow.accounts.get(workspace_id, batch.account_id)
            _validate_import_account(uow, workspace, account)
            if row.paired_row_id is not None and (
                resolution != ImportResolution.CREATE
                or operation != ImportOperation.TRANSFER
                or paired_row_id != row.paired_row_id
            ):
                row = self._detach_transfer_pair(
                    uow, workspace_id=workspace_id, row=row, reviewed_at=now
                )
            if resolution == ImportResolution.EXCLUDE:
                excluded = replace(
                    row,
                    status=ImportRowStatus.EXCLUDED,
                    resolution=resolution,
                    operation=None,
                    category_id=None,
                    counter_account_id=None,
                    paired_row_id=None,
                    matched_entry_id=None,
                    refund_of_id=None,
                    category_rule_id=None,
                    categorization_source=None,
                    reviewed_at=now,
                )
                uow.bank_imports.update_row(excluded)
                uow.bank_imports.resolve_matches(workspace_id, row_id)
                return excluded

            if row.amount is None or row.effective_date is None:
                raise ValidationError("Import row has no valid normalized amount/date.")
            if resolution == ImportResolution.LINK_EXISTING:
                if matched_entry_id is None:
                    raise ValidationError("Choose an existing entry to reconcile.")
                self._validate_existing_match(
                    uow,
                    workspace_id=workspace_id,
                    account_id=batch.account_id,
                    row=row,
                    entry_id=matched_entry_id,
                    require_transfer=operation == ImportOperation.TRANSFER,
                )
                reviewed = replace(
                    row,
                    resolution=resolution,
                    operation=operation,
                    category_id=None,
                    counter_account_id=None,
                    paired_row_id=None,
                    matched_entry_id=matched_entry_id,
                    refund_of_id=None,
                    categorization_source="manual",
                    category_rule_id=None,
                    reviewed_at=now,
                )
            else:
                if resolution != ImportResolution.CREATE or operation is None:
                    raise ValidationError("Choose a valid import operation.")
                self._validate_operation_amount(row, operation)
                if operation in {ImportOperation.INCOME, ImportOperation.EXPENSE}:
                    if category_id is not None:
                        category = uow.categories.get(workspace_id, category_id)
                        expected_kind = (
                            CategoryKind.INCOME
                            if operation == ImportOperation.INCOME
                            else CategoryKind.EXPENSE
                        )
                        if category.is_archived or category.kind != expected_kind:
                            raise InvalidCategoryError(
                                "Category must be active and match the operation."
                            )
                elif operation == ImportOperation.TRANSFER:
                    if category_id is not None:
                        raise InvalidCategoryError(
                            "Transfers cannot have an income/expense category."
                        )
                    if paired_row_id is not None:
                        paired_row = uow.bank_imports.get_row(
                            workspace_id, paired_row_id, for_update=True
                        )
                        paired_batch = uow.bank_imports.get_batch(
                            workspace_id, paired_row.batch_id, for_update=True
                        )
                        self._validate_transfer_pair(
                            uow,
                            batch=batch,
                            row=row,
                            paired_batch=paired_batch,
                            paired_row=paired_row,
                        )
                        if paired_row.resolution not in {
                            ImportResolution.PENDING,
                            ImportResolution.CREATE,
                        } or (
                            paired_row.resolution == ImportResolution.CREATE
                            and (
                                paired_row.operation != ImportOperation.TRANSFER
                                or paired_row.paired_row_id not in {None, row.id}
                            )
                        ):
                            raise ConflictError(
                                "Transfer counterpart already has another decision."
                            )
                        paired_update = replace(
                            paired_row,
                            operation=ImportOperation.TRANSFER,
                            resolution=ImportResolution.CREATE,
                            paired_row_id=row.id,
                            counter_account_id=None,
                            category_id=None,
                            category_rule_id=None,
                            categorization_source=None,
                            matched_entry_id=None,
                            refund_of_id=None,
                            reviewed_at=now,
                        )
                        uow.bank_imports.update_row(paired_update)
                    else:
                        if counter_account_id is None:
                            raise ValidationError(
                                "Select a counter-account for this transfer."
                            )
                        counter_account = uow.accounts.get(
                            workspace_id, counter_account_id
                        )
                        _validate_transfer_accounts(account, counter_account)
                elif operation == ImportOperation.REFUND:
                    if category_id is not None or paired_row_id is not None:
                        raise InvalidCategoryError(
                            "Refund category is inherited from its original expense."
                        )
                    if refund_of_id is None:
                        raise ValidationError("Choose the original expense to refund.")
                    self._validate_refund(
                        uow,
                        workspace_id=workspace_id,
                        row=row,
                        receiving_account=account,
                        original_entry_id=refund_of_id,
                    )
                reviewed = replace(
                    row,
                    resolution=resolution,
                    operation=operation,
                    category_id=category_id,
                    counter_account_id=counter_account_id,
                    paired_row_id=paired_row_id,
                    matched_entry_id=None,
                    refund_of_id=refund_of_id,
                    categorization_source="manual"
                    if category_id is not None
                    else (
                        None
                        if operation
                        not in {ImportOperation.INCOME, ImportOperation.EXPENSE}
                        else row.categorization_source
                    ),
                    category_rule_id=None
                    if category_id is not None
                    or operation
                    not in {ImportOperation.INCOME, ImportOperation.EXPENSE}
                    else row.category_rule_id,
                    issues=tuple(
                        issue
                        for issue in row.issues
                        if issue
                        not in {
                            "category_rule_conflict",
                            "category_rule_unavailable",
                        }
                    ),
                    reviewed_at=now,
                )
            uow.bank_imports.update_row(reviewed)
            uow.bank_imports.resolve_matches(workspace_id, row_id)
            if reviewed.paired_row_id is not None:
                uow.bank_imports.resolve_matches(workspace_id, reviewed.paired_row_id)
            return reviewed

    @staticmethod
    def _detach_transfer_pair(
        uow: UnitOfWork,
        *,
        workspace_id: UUID,
        row: BankImportRow,
        reviewed_at: datetime,
    ) -> BankImportRow:
        if row.paired_row_id is None:
            return row
        paired_row = uow.bank_imports.get_row(
            workspace_id, row.paired_row_id, for_update=True
        )
        if paired_row.status in {
            ImportRowStatus.POSTED,
            ImportRowStatus.RECONCILED,
        }:
            raise ConflictError("A confirmed transfer pair cannot be changed.")
        if paired_row.paired_row_id == row.id:
            uow.bank_imports.update_row(
                replace(
                    paired_row,
                    operation=None,
                    resolution=ImportResolution.PENDING,
                    counter_account_id=None,
                    paired_row_id=None,
                    reviewed_at=reviewed_at,
                )
            )
        return replace(row, paired_row_id=None)

    def confirm(
        self,
        *,
        workspace_id: UUID,
        batch_id: UUID,
        row_ids: tuple[UUID, ...],
        idempotency_key: UUID,
    ) -> tuple[UUID, ...]:
        if not row_ids or len(set(row_ids)) != len(row_ids):
            raise ValidationError("Select one or more distinct import rows.")
        now = datetime.now(UTC)
        with self._unit_of_work_factory() as uow:
            workspace = uow.workspaces.get(workspace_id, for_update=True)
            uow.bank_imports.expire_pending(workspace_id, now)
            batch = uow.bank_imports.get_batch(workspace_id, batch_id, for_update=True)
            selected = tuple(
                uow.bank_imports.get_row(workspace_id, row_id, for_update=True)
                for row_id in row_ids
            )
            if any(row.batch_id != batch_id for row in selected):
                raise ValidationError("Selected rows must belong to this batch.")
            expanded = self._expand_transfer_pairs(uow, workspace_id, selected)
            if len(expanded) > MAX_CONFIRM_ROWS:
                raise ValidationError(
                    "A confirmation can include at most 1,000 source rows."
                )
            request_fingerprint = _confirmation_fingerprint(batch_id, expanded)
            prior = uow.bank_imports.get_confirmation(workspace_id, idempotency_key)
            if prior is not None:
                if prior.request_fingerprint != request_fingerprint:
                    raise ConflictError(
                        "Confirmation idempotency key was used with another payload."
                    )
                return prior.journal_entry_ids
            _require_pending_batch(batch)

            for row in expanded:
                if row.status in {
                    ImportRowStatus.INVALID,
                    ImportRowStatus.POSTED,
                    ImportRowStatus.RECONCILED,
                    ImportRowStatus.EXCLUDED,
                }:
                    raise ConflictError("A selected import row is not confirmable.")
                if row.resolution == ImportResolution.PENDING:
                    raise ValidationError(
                        "Every selected row requires a review decision."
                    )

            entries: list[UUID] = []
            processed_rows: set[UUID] = set()
            touched_batches = {batch.id}
            for row in expanded:
                if row.id in processed_rows:
                    continue
                row_batch = uow.bank_imports.get_batch(
                    workspace_id, row.batch_id, for_update=True
                )
                _require_pending_batch(row_batch)
                touched_batches.add(row_batch.id)
                if row.resolution == ImportResolution.LINK_EXISTING:
                    if row.matched_entry_id is None:
                        raise ValidationError("Reconciliation target is missing.")
                    self._validate_existing_match(
                        uow,
                        workspace_id=workspace_id,
                        account_id=row_batch.account_id,
                        row=row,
                        entry_id=row.matched_entry_id,
                        require_transfer=row.operation == ImportOperation.TRANSFER,
                    )
                    uow.bank_imports.add_entry_link(
                        workspace_id=workspace_id,
                        row_id=row.id,
                        journal_entry_id=row.matched_entry_id,
                        account_id=row_batch.account_id,
                        link_kind="reconciled_existing",
                    )
                    reconciled = replace(row, status=ImportRowStatus.RECONCILED)
                    uow.bank_imports.update_row(reconciled)
                    uow.bank_imports.resolve_matches(workspace_id, row.id)
                    entries.append(row.matched_entry_id)
                    processed_rows.add(row.id)
                    continue
                if row.resolution != ImportResolution.CREATE:
                    raise ValidationError("Selected row has no confirmation action.")
                if row.operation == ImportOperation.TRANSFER and row.paired_row_id:
                    paired_row = uow.bank_imports.get_row(
                        workspace_id, row.paired_row_id, for_update=True
                    )
                    paired_batch = uow.bank_imports.get_batch(
                        workspace_id, paired_row.batch_id, for_update=True
                    )
                    self._validate_transfer_pair(
                        uow,
                        batch=row_batch,
                        row=row,
                        paired_batch=paired_batch,
                        paired_row=paired_row,
                    )
                    if paired_row.status != ImportRowStatus.NEEDS_REVIEW:
                        raise ConflictError("Transfer counterpart is no longer staged.")
                    entry = self._create_paired_transfer(
                        uow, workspace, row_batch, row, paired_batch, paired_row
                    )
                    uow.bank_imports.add_entry_link(
                        workspace_id=workspace_id,
                        row_id=row.id,
                        journal_entry_id=entry.id,
                        account_id=row_batch.account_id,
                        link_kind="created",
                    )
                    uow.bank_imports.add_entry_link(
                        workspace_id=workspace_id,
                        row_id=paired_row.id,
                        journal_entry_id=entry.id,
                        account_id=paired_batch.account_id,
                        link_kind="transfer_counterpart",
                    )
                    for pair_row in (row, paired_row):
                        uow.bank_imports.update_row(
                            replace(pair_row, status=ImportRowStatus.POSTED)
                        )
                        uow.bank_imports.resolve_matches(workspace_id, pair_row.id)
                        processed_rows.add(pair_row.id)
                    entries.append(entry.id)
                    touched_batches.add(paired_batch.id)
                    continue

                entry = self._create_single_entry(uow, workspace, row_batch, row)
                uow.bank_imports.add_entry_link(
                    workspace_id=workspace_id,
                    row_id=row.id,
                    journal_entry_id=entry.id,
                    account_id=row_batch.account_id,
                    link_kind="created",
                )
                uow.bank_imports.update_row(replace(row, status=ImportRowStatus.POSTED))
                uow.bank_imports.resolve_matches(workspace_id, row.id)
                entries.append(entry.id)
                processed_rows.add(row.id)

            for touched_batch_id in touched_batches:
                touched_batch = uow.bank_imports.get_batch(
                    workspace_id, touched_batch_id, for_update=True
                )
                batch_rows = uow.bank_imports.get_rows(workspace_id, touched_batch_id)
                complete = all(
                    row.status
                    in {
                        ImportRowStatus.POSTED,
                        ImportRowStatus.RECONCILED,
                        ImportRowStatus.EXCLUDED,
                    }
                    for row in batch_rows
                )
                any_complete = any(
                    row.status
                    in {
                        ImportRowStatus.POSTED,
                        ImportRowStatus.RECONCILED,
                        ImportRowStatus.EXCLUDED,
                    }
                    for row in batch_rows
                )
                uow.bank_imports.update_batch(
                    replace(
                        touched_batch,
                        status=(
                            ImportBatchStatus.CONFIRMED
                            if complete
                            else (
                                ImportBatchStatus.PARTIALLY_CONFIRMED
                                if any_complete
                                else ImportBatchStatus.PREVIEW
                            )
                        ),
                        confirmed_at=now if complete else touched_batch.confirmed_at,
                    )
                )
            result = tuple(sorted(set(entries), key=str))
            uow.bank_imports.add_confirmation(
                BankImportConfirmation(
                    id=uuid4(),
                    workspace_id=workspace_id,
                    batch_id=batch_id,
                    idempotency_key=idempotency_key,
                    request_fingerprint=request_fingerprint,
                    journal_entry_ids=result,
                    created_at=now,
                )
            )
            return result

    def _expand_transfer_pairs(
        self,
        uow: UnitOfWork,
        workspace_id: UUID,
        selected: tuple[BankImportRow, ...],
    ) -> tuple[BankImportRow, ...]:
        rows = {row.id: row for row in selected}
        for row in selected:
            if row.operation == ImportOperation.TRANSFER and row.paired_row_id:
                rows[row.paired_row_id] = uow.bank_imports.get_row(
                    workspace_id, row.paired_row_id, for_update=True
                )
        return tuple(rows[row_id] for row_id in sorted(rows, key=str))

    @staticmethod
    def _validate_operation_amount(
        row: BankImportRow, operation: ImportOperation
    ) -> None:
        if row.amount is None:
            raise ValidationError("Import row has no normalized amount.")
        if operation == ImportOperation.INCOME and row.amount <= 0:
            raise AmountError("Income rows must increase the target account.")
        if operation == ImportOperation.EXPENSE and row.amount >= 0:
            raise AmountError("Expense rows must decrease the target account.")
        if operation == ImportOperation.REFUND and row.amount <= 0:
            raise AmountError("Refund rows must increase the target account.")

    @staticmethod
    def _validate_transfer_pair(
        uow: UnitOfWork,
        *,
        batch: BankImportBatch,
        row: BankImportRow,
        paired_batch: BankImportBatch,
        paired_row: BankImportRow,
    ) -> None:
        if (
            batch.workspace_id != paired_batch.workspace_id
            or batch.workspace_id != row.workspace_id
            or paired_row.workspace_id != row.workspace_id
            or batch.account_id == paired_batch.account_id
            or row.amount is None
            or paired_row.amount != -row.amount
            or row.effective_date is None
            or paired_row.effective_date is None
            or abs((row.effective_date - paired_row.effective_date).days)
            > TRANSFER_MATCH_WINDOW_DAYS
        ):
            raise ValidationError("Transfer rows do not form a valid three-day pair.")
        _require_pending_batch(batch)
        _require_pending_batch(paired_batch)
        if paired_row.status != ImportRowStatus.NEEDS_REVIEW:
            raise ConflictError("Transfer counterpart is no longer staged.")
        first_account = uow.accounts.get(batch.workspace_id, batch.account_id)
        second_account = uow.accounts.get(
            paired_batch.workspace_id, paired_batch.account_id
        )
        _validate_transfer_accounts(first_account, second_account)
        if paired_row.paired_row_id not in {None, row.id}:
            raise ConflictError("Transfer counterpart is already paired.")

    def _validate_existing_match(
        self,
        uow: UnitOfWork,
        *,
        workspace_id: UUID,
        account_id: UUID,
        row: BankImportRow,
        entry_id: UUID,
        require_transfer: bool,
    ) -> JournalEntry:
        if row.effective_date is None or row.amount is None:
            raise ValidationError("Import row has no valid date and amount.")
        if uow.bank_imports.has_entry_link(workspace_id, entry_id, account_id):
            raise ConflictError(
                "This ledger movement is already reconciled to this account."
            )
        date_from, date_to = _date_window(row.effective_date)
        candidates = uow.journal_entries.find_reconciliation_candidates(
            workspace_id,
            account_id,
            row.amount,
            date_from=date_from,
            date_to=date_to,
        )
        entry = next(
            (candidate for candidate in candidates if candidate.id == entry_id), None
        )
        if entry is None:
            raise ConflictError(
                "Selected ledger entry does not match this imported account movement."
            )
        if require_transfer:
            account_ids = {posting.account_id for posting in entry.postings}
            accounts = uow.accounts.get_many(workspace_id, account_ids)
            if len(entry.postings) != 2 or any(
                accounts[posting.account_id].account_type
                not in {AccountType.ASSET, AccountType.LIABILITY}
                for posting in entry.postings
            ):
                raise ConflictError(
                    "Selected existing entry is not an internal transfer."
                )
        return entry

    def _validate_refund(
        self,
        uow: UnitOfWork,
        *,
        workspace_id: UUID,
        row: BankImportRow,
        receiving_account: Account,
        original_entry_id: UUID,
    ) -> tuple[JournalEntry, Account, Account]:
        if row.amount is None or row.effective_date is None:
            raise ValidationError("Refund row has no valid date and amount.")
        self._validate_operation_amount(row, ImportOperation.REFUND)
        original = uow.journal_entries.get(workspace_id, original_entry_id)
        if (
            original.reversal_of_id is not None
            or original.refund_of_id is not None
            or original.opening_account_id is not None
            or uow.journal_entries.has_reversal(workspace_id, original.id)
        ):
            raise InvalidReversalError("Refund target must be an unreversed expense.")
        if row.effective_date < original.effective_date:
            raise InvalidReversalError("A refund cannot precede its original expense.")
        account_ids = {posting.account_id for posting in original.postings}
        accounts = uow.accounts.get_many(workspace_id, account_ids)
        expense_lines = [
            posting
            for posting in original.postings
            if accounts[posting.account_id].account_type == AccountType.EXPENSE
            and posting.amount > 0
        ]
        if len(expense_lines) != 1 or len(original.postings) != 2:
            raise InvalidReversalError("Refund target is not a single expense entry.")
        expense_line = expense_lines[0]
        balance_lines = [
            posting
            for posting in original.postings
            if accounts[posting.account_id].account_type
            in {AccountType.ASSET, AccountType.LIABILITY}
        ]
        if (
            len(balance_lines) != 1
            or balance_lines[0].amount != -expense_line.amount
            or balance_lines[0].category_id is not None
        ):
            raise InvalidReversalError("Refund target is not an eligible expense.")
        if row.amount > expense_line.amount - uow.journal_entries.refunded_amount(
            workspace_id, original.id
        ):
            raise AmountError("Refund amount exceeds the unrefunded expense balance.")
        if (
            receiving_account.account_type
            not in {AccountType.ASSET, AccountType.LIABILITY}
            or receiving_account.is_archived
        ):
            raise InvalidAccountError("Refund receiving account is not eligible.")
        return (
            original,
            accounts[expense_line.account_id],
            accounts[balance_lines[0].account_id],
        )

    def _create_paired_transfer(
        self,
        uow: UnitOfWork,
        workspace: Workspace,
        batch: BankImportBatch,
        row: BankImportRow,
        paired_batch: BankImportBatch,
        paired_row: BankImportRow,
    ) -> JournalEntry:
        if row.amount is None or paired_row.amount is None:
            raise ValidationError("Transfer pair has no valid amounts.")
        if row.effective_date is None or paired_row.effective_date is None:
            raise ValidationError("Transfer pair has no valid dates.")
        if row.amount < 0:
            source_batch, source_row = batch, row
            destination_batch = paired_batch
        else:
            source_batch, source_row = paired_batch, paired_row
            destination_batch = batch
        source = uow.accounts.get(
            workspace.id, source_batch.account_id, for_update=True
        )
        destination = uow.accounts.get(
            workspace.id, destination_batch.account_id, for_update=True
        )
        amount = abs(row.amount)
        effective_date = max(row.effective_date, paired_row.effective_date)
        key = _transfer_idempotency_key(row.id, paired_row.id)
        fingerprint = _request_fingerprint(
            "bank_import_transfer",
            workspace_id=workspace.id,
            row_ids=sorted((str(row.id), str(paired_row.id))),
            source_account_id=source.id,
            destination_account_id=destination.id,
            amount=amount,
            effective_date=effective_date,
        )
        replay = _find_entry_replay(uow, workspace.id, key, fingerprint)
        if replay is not None:
            return replay
        entry = build_transfer(
            workspace_id=workspace.id,
            functional_currency_id=workspace.functional_currency_id,
            effective_date=effective_date,
            description=source_row.description or "Bank transfer",
            source_account=source,
            destination_account=destination,
            amount=amount,
        )
        entry = _with_idempotency(entry, key, fingerprint)
        uow.journal_entries.add(entry)
        return entry

    def _create_single_entry(
        self,
        uow: UnitOfWork,
        workspace: Workspace,
        batch: BankImportBatch,
        row: BankImportRow,
    ) -> JournalEntry:
        if row.effective_date is None or row.amount is None or row.operation is None:
            raise ValidationError("Import row is missing a reviewed operation.")
        account = uow.accounts.get(workspace.id, batch.account_id, for_update=True)
        _validate_import_account(uow, workspace, account)
        if row.operation == ImportOperation.INCOME:
            income_account = _ensure_internal_account(
                uow, workspace, AccountType.INCOME
            )
            amount = row.amount
            fingerprint = _request_fingerprint(
                "bank_import_income",
                row_id=row.id,
                account_id=account.id,
                effective_date=row.effective_date,
                amount=amount,
                category_id=row.category_id,
            )
            replay = _find_entry_replay(
                uow, workspace.id, row.ledger_idempotency_key, fingerprint
            )
            if replay is not None:
                return replay
            entry = build_income(
                workspace_id=workspace.id,
                functional_currency_id=workspace.functional_currency_id,
                effective_date=row.effective_date,
                description=row.description or "Imported income",
                receiving_account=account,
                income_account=income_account,
                amount=amount,
                category=(
                    uow.categories.get(workspace.id, row.category_id)
                    if row.category_id is not None
                    else None
                ),
            )
        elif row.operation == ImportOperation.EXPENSE:
            expense_account = _ensure_internal_account(
                uow, workspace, AccountType.EXPENSE
            )
            amount = abs(row.amount)
            fingerprint = _request_fingerprint(
                "bank_import_expense",
                row_id=row.id,
                account_id=account.id,
                effective_date=row.effective_date,
                amount=amount,
                category_id=row.category_id,
            )
            replay = _find_entry_replay(
                uow, workspace.id, row.ledger_idempotency_key, fingerprint
            )
            if replay is not None:
                return replay
            entry = build_expense(
                workspace_id=workspace.id,
                functional_currency_id=workspace.functional_currency_id,
                effective_date=row.effective_date,
                description=row.description or "Imported expense",
                expense_account=expense_account,
                funding_account=account,
                amount=amount,
                category=(
                    uow.categories.get(workspace.id, row.category_id)
                    if row.category_id is not None
                    else None
                ),
            )
        elif row.operation == ImportOperation.TRANSFER:
            if row.counter_account_id is None:
                raise ValidationError("Transfer counter-account was not selected.")
            counter = uow.accounts.get(
                workspace.id, row.counter_account_id, for_update=True
            )
            _validate_transfer_accounts(account, counter)
            if row.amount < 0:
                source, destination = account, counter
            else:
                source, destination = counter, account
            amount = abs(row.amount)
            fingerprint = _request_fingerprint(
                "bank_import_transfer",
                row_id=row.id,
                source_account_id=source.id,
                destination_account_id=destination.id,
                amount=amount,
                effective_date=row.effective_date,
            )
            replay = _find_entry_replay(
                uow, workspace.id, row.ledger_idempotency_key, fingerprint
            )
            if replay is not None:
                return replay
            entry = build_transfer(
                workspace_id=workspace.id,
                functional_currency_id=workspace.functional_currency_id,
                effective_date=row.effective_date,
                description=row.description or "Bank transfer",
                source_account=source,
                destination_account=destination,
                amount=amount,
            )
        elif row.operation == ImportOperation.REFUND:
            if row.refund_of_id is None:
                raise ValidationError("Refund target expense was not selected.")
            original, expense_account, original_funding_account = self._validate_refund(
                uow,
                workspace_id=workspace.id,
                row=row,
                receiving_account=account,
                original_entry_id=row.refund_of_id,
            )
            fingerprint = _request_fingerprint(
                "bank_import_refund",
                row_id=row.id,
                original_entry_id=original.id,
                receiving_account_id=account.id,
                effective_date=row.effective_date,
                amount=row.amount,
            )
            replay = _find_entry_replay(
                uow, workspace.id, row.ledger_idempotency_key, fingerprint
            )
            if replay is not None:
                return replay
            entry = record_expense_refund(
                original=original,
                expense_account=expense_account,
                original_funding_account=original_funding_account,
                receiving_account=account,
                amount=row.amount,
                effective_date=row.effective_date,
                description=row.description or "Imported expense refund",
            )
        else:
            raise ValidationError("Unsupported import operation.")
        entry = _with_idempotency(entry, row.ledger_idempotency_key, fingerprint)
        uow.journal_entries.add(entry)
        return entry


def _validate_import_account(uow: UnitOfWork, workspace: Workspace, account) -> None:
    if (
        account.is_archived
        or account.is_internal
        or account.account_type
        not in {
            AccountType.ASSET,
            AccountType.LIABILITY,
        }
    ):
        raise InvalidAccountError("Bank imports require an active financial account.")
    currency = uow.currencies.get(account.currency_id)
    if (
        account.currency_id != workspace.functional_currency_id
        or currency is None
        or not currency.enabled
        or currency.code != "EUR"
    ):
        raise InvalidAccountError("Bank imports support EUR accounts only.")


def _validate_transfer_accounts(source, destination) -> None:
    if (
        source.id == destination.id
        or source.workspace_id != destination.workspace_id
        or source.is_archived
        or destination.is_archived
        or source.is_internal
        or destination.is_internal
        or source.account_type not in {AccountType.ASSET, AccountType.LIABILITY}
        or destination.account_type not in {AccountType.ASSET, AccountType.LIABILITY}
        or source.currency_id != destination.currency_id
    ):
        raise InvalidAccountError("Transfer accounts must be distinct active accounts.")


def _require_pending_batch(batch: BankImportBatch) -> None:
    if batch.status in {
        ImportBatchStatus.CANCELLED,
        ImportBatchStatus.EXPIRED,
        ImportBatchStatus.CONFIRMED,
    } or batch.expires_at <= datetime.now(UTC):
        raise ConflictError("Import batch is no longer available for confirmation.")


def _safe_filename(filename: str) -> str:
    basename = PurePath(filename.replace("\\", "/")).name.strip()
    basename = re.sub(r"[\x00-\x1f\x7f]", "", basename)
    if not basename or len(basename) > 255:
        raise ValidationError("CSV filename must be between 1 and 255 characters.")
    return basename


def _candidate_to_row(
    candidate: BankImportCandidate, batch_id: UUID, workspace_id: UUID
) -> BankImportRow:
    return BankImportRow(
        id=uuid4(),
        workspace_id=workspace_id,
        batch_id=batch_id,
        source_row_number=candidate.source_row_number,
        raw_values=candidate.raw_values,
        effective_date=candidate.effective_date,
        description=candidate.description,
        amount=candidate.amount,
        external_transaction_id=candidate.external_transaction_id,
        currency_code=candidate.currency_code,
        fingerprint=candidate.fingerprint,
        status=(
            ImportRowStatus.INVALID
            if candidate.issues
            else ImportRowStatus.NEEDS_REVIEW
        ),
        issues=candidate.issues,
        operation=candidate.suggested_operation,
    )


def _apply_category_rules(
    uow: UnitOfWork,
    row: BankImportRow,
    rules: tuple[BankImportRule, ...],
) -> BankImportRow:
    if row.description is None or row.amount is None:
        return row
    matching = [
        rule
        for rule in rules
        if rule_matches(rule, row.description)
        and (row.operation is None or rule.operation == row.operation)
        and (
            (rule.operation == ImportOperation.INCOME and row.amount > 0)
            or (rule.operation == ImportOperation.EXPENSE and row.amount < 0)
        )
    ]
    if not matching:
        return row
    results = {(rule.operation, rule.category_id) for rule in matching}
    if len(results) > 1:
        return replace(
            row,
            issues=(*row.issues, "category_rule_conflict"),
        )
    selected = min(matching, key=lambda rule: (rule.priority, str(rule.id)))
    category = uow.categories.get(row.workspace_id, selected.category_id)
    if category.is_archived or category.kind.value != selected.operation.value:
        return replace(row, issues=(*row.issues, "category_rule_unavailable"))
    return replace(
        row,
        operation=selected.operation,
        category_id=selected.category_id,
        category_rule_id=selected.id,
        categorization_source="rule",
    )


def _match(
    workspace_id: UUID,
    row_id: UUID,
    kind: ImportMatchKind,
    *,
    candidate_row_id: UUID | None = None,
    candidate_entry_id: UUID | None = None,
    evidence: dict[str, object],
) -> BankImportMatch:
    return BankImportMatch(
        id=uuid4(),
        workspace_id=workspace_id,
        row_id=row_id,
        kind=kind,
        candidate_row_id=candidate_row_id,
        candidate_entry_id=candidate_entry_id,
        evidence=evidence,
    )


def _date_window(value: date) -> tuple[date, date]:
    days = TRANSFER_MATCH_WINDOW_DAYS
    return (
        max(date.min, value - timedelta(days=days)),
        min(date.max, value + timedelta(days=days)),
    )


def _row_fingerprint(
    effective_date: date,
    description: str,
    amount: Decimal,
    external_transaction_id: str | None,
) -> str:
    return hashlib.sha256(
        json.dumps(
            {
                "date": effective_date.isoformat(),
                "description": description.casefold(),
                "amount": format(amount.normalize(), "f"),
                "currency": "EUR",
                "external_id": external_transaction_id,
            },
            sort_keys=True,
            separators=(",", ":"),
        ).encode("utf-8")
    ).hexdigest()


def _validate_signed_amount(amount: Decimal) -> None:
    if not isinstance(amount, Decimal) or not amount.is_finite() or amount == 0:
        raise AmountError("Import amount must be a nonzero finite Decimal.")
    exponent = amount.as_tuple().exponent
    if not isinstance(exponent, int) or max(-exponent, 0) > 8:
        raise AmountError("Import amount exceeds eight decimal places.")
    if amount.copy_abs().adjusted() >= 16:
        raise AmountError("Import amount exceeds ledger precision.")


def _transfer_idempotency_key(first: UUID, second: UUID) -> UUID:
    pair = sorted((str(first), str(second)))
    return uuid5(NAMESPACE_URL, f"financelab:bank-transfer:{pair[0]}:{pair[1]}")


def _confirmation_fingerprint(batch_id: UUID, rows: tuple[BankImportRow, ...]) -> str:
    operations = [
        {
            "row_id": str(row.id),
            "resolution": row.resolution.value,
            "operation": row.operation.value if row.operation else None,
            "category_id": str(row.category_id) if row.category_id else None,
            "counter_account_id": (
                str(row.counter_account_id) if row.counter_account_id else None
            ),
            "paired_row_id": str(row.paired_row_id) if row.paired_row_id else None,
            "matched_entry_id": str(row.matched_entry_id)
            if row.matched_entry_id
            else None,
            "refund_of_id": str(row.refund_of_id) if row.refund_of_id else None,
        }
        for row in sorted(rows, key=lambda item: str(item.id))
    ]
    payload = json.dumps(
        {"batch_id": str(batch_id), "rows": operations},
        sort_keys=True,
        separators=(",", ":"),
    )
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def _find_entry_replay(
    uow: UnitOfWork, workspace_id: UUID, key: UUID, fingerprint: str
) -> JournalEntry | None:
    entry = uow.journal_entries.get_by_idempotency_key(workspace_id, key)
    if entry is None:
        return None
    if entry.request_fingerprint != fingerprint:
        raise ConflictError("Import ledger idempotency key has a different payload.")
    return entry
