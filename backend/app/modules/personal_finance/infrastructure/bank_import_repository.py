from dataclasses import asdict
from datetime import UTC, date, datetime
from decimal import Decimal
from uuid import UUID, uuid4

from sqlalchemy import and_, func, or_, select, update
from sqlalchemy.orm import Session

from app.modules.personal_finance.domain.bank_import import (
    BankImportBatch,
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
)
from app.modules.personal_finance.domain.exceptions import NotFoundError
from app.modules.personal_finance.infrastructure.models import (
    BankImportBatchModel,
    BankImportConfirmationModel,
    BankImportEntryLinkModel,
    BankImportFileModel,
    BankImportMatchModel,
    BankImportProfileModel,
    BankImportRowModel,
    BankImportRuleModel,
)


class SqlAlchemyBankImportRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def add_profile(self, profile: BankImportProfile) -> None:
        configuration = asdict(profile)
        for key in ("workspace_id", "name", "id", "created_at"):
            configuration.pop(key)
        self._session.add(
            BankImportProfileModel(
                id=profile.id,
                workspace_id=profile.workspace_id,
                name=profile.name,
                configuration=configuration,
                created_at=profile.created_at,
            )
        )
        self._session.flush()

    def get_profile(self, workspace_id: UUID, profile_id: UUID) -> BankImportProfile:
        model = self._session.scalar(
            select(BankImportProfileModel).where(
                BankImportProfileModel.workspace_id == workspace_id,
                BankImportProfileModel.id == profile_id,
            )
        )
        if model is None:
            raise NotFoundError("Import profile was not found in this workspace.")
        return BankImportProfile(
            workspace_id=model.workspace_id,
            name=model.name,
            id=model.id,
            created_at=model.created_at,
            **model.configuration,
        )

    def list_profiles(self, workspace_id: UUID) -> tuple[BankImportProfile, ...]:
        models = self._session.scalars(
            select(BankImportProfileModel)
            .where(BankImportProfileModel.workspace_id == workspace_id)
            .order_by(BankImportProfileModel.name, BankImportProfileModel.id)
        ).all()
        return tuple(
            BankImportProfile(
                workspace_id=model.workspace_id,
                name=model.name,
                id=model.id,
                created_at=model.created_at,
                **model.configuration,
            )
            for model in models
        )

    def add_rule(self, rule: BankImportRule) -> None:
        self._session.add(
            BankImportRuleModel(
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
        )
        self._session.flush()

    def list_rules(self, workspace_id: UUID) -> tuple[BankImportRule, ...]:
        models = self._session.scalars(
            select(BankImportRuleModel)
            .where(BankImportRuleModel.workspace_id == workspace_id)
            .order_by(BankImportRuleModel.priority, BankImportRuleModel.id)
        ).all()
        return tuple(
            BankImportRule(
                workspace_id=model.workspace_id,
                name=model.name,
                match_value=model.match_value,
                match_mode=model.match_mode,
                category_id=model.category_id,
                operation=ImportOperation(model.operation),
                priority=model.priority,
                id=model.id,
                enabled=model.enabled,
            )
            for model in models
        )

    def update_rule(self, rule: BankImportRule) -> None:
        model = self._session.scalar(
            select(BankImportRuleModel).where(
                BankImportRuleModel.workspace_id == rule.workspace_id,
                BankImportRuleModel.id == rule.id,
            )
        )
        if model is None:
            raise NotFoundError("Import rule was not found in this workspace.")
        model.name = rule.name
        model.match_value = rule.match_value
        model.match_mode = rule.match_mode
        model.category_id = rule.category_id
        model.operation = rule.operation.value
        model.priority = rule.priority
        model.enabled = rule.enabled
        self._session.flush()

    def add_file(
        self,
        *,
        file_id: UUID,
        workspace_id: UUID,
        filename: str,
        content: bytes,
        sha256: str,
    ) -> None:
        self._session.add(
            BankImportFileModel(
                id=file_id,
                workspace_id=workspace_id,
                filename=filename,
                content=content,
                sha256=sha256,
                byte_length=len(content),
            )
        )
        self._session.flush()

    def add_batch(self, batch: BankImportBatch) -> None:
        self._session.add(
            BankImportBatchModel(
                id=batch.id,
                workspace_id=batch.workspace_id,
                account_id=batch.account_id,
                profile_id=batch.profile_id,
                profile_snapshot=batch.profile_snapshot,
                file_id=batch.file_id,
                file_sha256=batch.file_sha256,
                status=batch.status.value,
                idempotency_key=batch.idempotency_key,
                request_fingerprint=batch.request_fingerprint,
                created_at=batch.created_at,
                expires_at=batch.expires_at,
                confirmed_at=batch.confirmed_at,
            )
        )
        self._session.flush()

    def get_batch(
        self, workspace_id: UUID, batch_id: UUID, *, for_update: bool = False
    ) -> BankImportBatch:
        statement = select(BankImportBatchModel).where(
            BankImportBatchModel.workspace_id == workspace_id,
            BankImportBatchModel.id == batch_id,
        )
        if for_update:
            statement = statement.with_for_update()
        model = self._session.scalar(statement)
        if model is None:
            raise NotFoundError("Import batch was not found in this workspace.")
        return _batch_entity(model)

    def get_batch_by_idempotency_key(
        self, workspace_id: UUID, idempotency_key: UUID
    ) -> BankImportBatch | None:
        model = self._session.scalar(
            select(BankImportBatchModel).where(
                BankImportBatchModel.workspace_id == workspace_id,
                BankImportBatchModel.idempotency_key == idempotency_key,
            )
        )
        return _batch_entity(model) if model is not None else None

    def list_batches(
        self, workspace_id: UUID, *, limit: int, offset: int
    ) -> tuple[BankImportBatch, ...]:
        models = self._session.scalars(
            select(BankImportBatchModel)
            .where(BankImportBatchModel.workspace_id == workspace_id)
            .order_by(BankImportBatchModel.created_at.desc(), BankImportBatchModel.id)
            .limit(limit)
            .offset(offset)
        ).all()
        return tuple(_batch_entity(model) for model in models)

    def count_batches(self, workspace_id: UUID) -> int:
        return int(
            self._session.scalar(
                select(func.count())
                .select_from(BankImportBatchModel)
                .where(BankImportBatchModel.workspace_id == workspace_id)
            )
            or 0
        )

    def get_filename(self, workspace_id: UUID, file_id: UUID) -> str:
        filename = self._session.scalar(
            select(BankImportFileModel.filename).where(
                BankImportFileModel.workspace_id == workspace_id,
                BankImportFileModel.id == file_id,
            )
        )
        if filename is None:
            raise NotFoundError("Import file was not found in this workspace.")
        return filename

    def count_rows(self, workspace_id: UUID, batch_id: UUID) -> int:
        return int(
            self._session.scalar(
                select(func.count())
                .select_from(BankImportRowModel)
                .where(
                    BankImportRowModel.workspace_id == workspace_id,
                    BankImportRowModel.batch_id == batch_id,
                )
            )
            or 0
        )

    def get_matching_file_batch(
        self,
        workspace_id: UUID,
        account_id: UUID,
        profile_id: UUID,
        file_sha256: str,
    ) -> BankImportBatch | None:
        model = self._session.scalar(
            select(BankImportBatchModel)
            .where(
                BankImportBatchModel.workspace_id == workspace_id,
                BankImportBatchModel.account_id == account_id,
                BankImportBatchModel.profile_id == profile_id,
                BankImportBatchModel.file_sha256 == file_sha256,
            )
            .order_by(BankImportBatchModel.created_at.desc())
            .limit(1)
        )
        return _batch_entity(model) if model is not None else None

    def update_batch(self, batch: BankImportBatch) -> None:
        model = self._batch_model(batch.workspace_id, batch.id)
        model.status = batch.status.value
        model.confirmed_at = batch.confirmed_at
        self._session.flush()

    def get_confirmation(
        self, workspace_id: UUID, idempotency_key: UUID
    ) -> BankImportConfirmation | None:
        model = self._session.scalar(
            select(BankImportConfirmationModel).where(
                BankImportConfirmationModel.workspace_id == workspace_id,
                BankImportConfirmationModel.idempotency_key == idempotency_key,
            )
        )
        if model is None:
            return None
        return BankImportConfirmation(
            id=model.id,
            workspace_id=model.workspace_id,
            batch_id=model.batch_id,
            idempotency_key=model.idempotency_key,
            request_fingerprint=model.request_fingerprint,
            journal_entry_ids=tuple(UUID(value) for value in model.journal_entry_ids),
            created_at=model.created_at,
        )

    def add_confirmation(self, confirmation: BankImportConfirmation) -> None:
        self._session.add(
            BankImportConfirmationModel(
                id=confirmation.id,
                workspace_id=confirmation.workspace_id,
                batch_id=confirmation.batch_id,
                idempotency_key=confirmation.idempotency_key,
                request_fingerprint=confirmation.request_fingerprint,
                journal_entry_ids=[
                    str(value) for value in confirmation.journal_entry_ids
                ],
                created_at=confirmation.created_at,
            )
        )
        self._session.flush()

    def add_rows(self, rows: tuple[BankImportRow, ...]) -> None:
        self._session.add_all(
            [
                BankImportRowModel(
                    id=row.id,
                    workspace_id=row.workspace_id,
                    batch_id=row.batch_id,
                    source_row_number=row.source_row_number,
                    raw_values=row.raw_values,
                    effective_date=row.effective_date,
                    description=row.description,
                    amount=row.amount,
                    external_transaction_id=row.external_transaction_id,
                    currency_code=row.currency_code,
                    fingerprint=row.fingerprint,
                    status=row.status.value,
                    issues=list(row.issues),
                    operation=row.operation.value if row.operation else None,
                    resolution=row.resolution.value,
                    category_id=row.category_id,
                    counter_account_id=row.counter_account_id,
                    paired_row_id=row.paired_row_id,
                    matched_entry_id=row.matched_entry_id,
                    refund_of_id=row.refund_of_id,
                    category_rule_id=row.category_rule_id,
                    categorization_source=row.categorization_source,
                    ledger_idempotency_key=row.ledger_idempotency_key,
                    created_at=row.created_at,
                    reviewed_at=row.reviewed_at,
                )
                for row in rows
            ]
        )
        self._session.flush()

    def get_row(
        self, workspace_id: UUID, row_id: UUID, *, for_update: bool = False
    ) -> BankImportRow:
        statement = select(BankImportRowModel).where(
            BankImportRowModel.workspace_id == workspace_id,
            BankImportRowModel.id == row_id,
        )
        if for_update:
            statement = statement.with_for_update()
        model = self._session.scalar(statement)
        if model is None:
            raise NotFoundError("Import row was not found in this workspace.")
        return _row_entity(model)

    def get_rows(
        self,
        workspace_id: UUID,
        batch_id: UUID,
        *,
        for_update: bool = False,
        limit: int | None = None,
        offset: int = 0,
    ) -> tuple[BankImportRow, ...]:
        statement = (
            select(BankImportRowModel)
            .where(
                BankImportRowModel.workspace_id == workspace_id,
                BankImportRowModel.batch_id == batch_id,
            )
            .order_by(BankImportRowModel.source_row_number)
        )
        if for_update:
            statement = statement.with_for_update()
        if limit is not None:
            statement = statement.limit(limit)
        if offset:
            statement = statement.offset(offset)
        return tuple(_row_entity(model) for model in self._session.scalars(statement))

    def find_duplicate_rows(
        self,
        workspace_id: UUID,
        account_id: UUID,
        *,
        fingerprint: str,
        external_transaction_id: str | None,
    ) -> tuple[BankImportRow, ...]:
        identity_conditions = [BankImportRowModel.fingerprint == fingerprint]
        if external_transaction_id is not None:
            identity_conditions.append(
                BankImportRowModel.external_transaction_id == external_transaction_id
            )
        models = self._session.scalars(
            select(BankImportRowModel)
            .join(
                BankImportBatchModel,
                and_(
                    BankImportBatchModel.workspace_id
                    == BankImportRowModel.workspace_id,
                    BankImportBatchModel.id == BankImportRowModel.batch_id,
                ),
            )
            .where(
                BankImportRowModel.workspace_id == workspace_id,
                BankImportBatchModel.account_id == account_id,
                or_(*identity_conditions),
            )
            .order_by(BankImportRowModel.created_at, BankImportRowModel.id)
        ).all()
        return tuple(_row_entity(model) for model in models)

    def find_transfer_rows(
        self,
        workspace_id: UUID,
        *,
        date_from: date,
        date_to: date,
        opposite_amount: Decimal,
        account_id: UUID,
        exclude_row_id: UUID | None = None,
    ) -> tuple[tuple[BankImportRow, UUID], ...]:
        statement = (
            select(BankImportRowModel, BankImportBatchModel.account_id)
            .join(
                BankImportBatchModel,
                and_(
                    BankImportBatchModel.workspace_id
                    == BankImportRowModel.workspace_id,
                    BankImportBatchModel.id == BankImportRowModel.batch_id,
                ),
            )
            .where(
                BankImportRowModel.workspace_id == workspace_id,
                BankImportBatchModel.account_id != account_id,
                BankImportBatchModel.status.in_(
                    (
                        ImportBatchStatus.PREVIEW.value,
                        ImportBatchStatus.PARTIALLY_CONFIRMED.value,
                    )
                ),
                BankImportBatchModel.expires_at > datetime.now(UTC),
                BankImportRowModel.status == ImportRowStatus.NEEDS_REVIEW.value,
                BankImportRowModel.amount == opposite_amount,
                BankImportRowModel.effective_date.between(date_from, date_to),
            )
            .order_by(BankImportBatchModel.account_id, BankImportRowModel.id)
        )
        if exclude_row_id is not None:
            statement = statement.where(BankImportRowModel.id != exclude_row_id)
        return tuple(
            (_row_entity(row), candidate_account_id)
            for row, candidate_account_id in self._session.execute(statement)
        )

    def add_matches(self, matches: tuple[BankImportMatch, ...]) -> None:
        for match in matches:
            candidate_id = match.candidate_row_id or match.candidate_entry_id
            if candidate_id is None:
                continue
            match_key = f"{match.kind.value}:{candidate_id}"
            exists = self._session.scalar(
                select(BankImportMatchModel.id).where(
                    BankImportMatchModel.workspace_id == match.workspace_id,
                    BankImportMatchModel.row_id == match.row_id,
                    BankImportMatchModel.match_key == match_key,
                )
            )
            if exists is None:
                self._session.add(
                    BankImportMatchModel(
                        id=match.id,
                        workspace_id=match.workspace_id,
                        row_id=match.row_id,
                        candidate_row_id=match.candidate_row_id,
                        candidate_entry_id=match.candidate_entry_id,
                        kind=match.kind.value,
                        match_key=match_key,
                        evidence=match.evidence,
                        resolved=match.resolved,
                        created_at=match.created_at,
                    )
                )
        self._session.flush()

    def list_matches(
        self, workspace_id: UUID, row_id: UUID
    ) -> tuple[BankImportMatch, ...]:
        models = self._session.scalars(
            select(BankImportMatchModel)
            .where(
                BankImportMatchModel.workspace_id == workspace_id,
                BankImportMatchModel.row_id == row_id,
            )
            .order_by(BankImportMatchModel.created_at, BankImportMatchModel.id)
        ).all()
        return tuple(
            BankImportMatch(
                id=model.id,
                workspace_id=model.workspace_id,
                row_id=model.row_id,
                kind=ImportMatchKind(model.kind),
                candidate_row_id=model.candidate_row_id,
                candidate_entry_id=model.candidate_entry_id,
                evidence=model.evidence,
                resolved=model.resolved,
                created_at=model.created_at,
            )
            for model in models
        )

    def resolve_matches(self, workspace_id: UUID, row_id: UUID) -> None:
        self._session.execute(
            update(BankImportMatchModel)
            .where(
                BankImportMatchModel.workspace_id == workspace_id,
                BankImportMatchModel.row_id == row_id,
            )
            .values(resolved=True)
        )

    def update_row(self, row: BankImportRow) -> None:
        model = self._row_model(row.workspace_id, row.id)
        model.effective_date = row.effective_date
        model.description = row.description
        model.amount = row.amount
        model.currency_code = row.currency_code
        model.fingerprint = row.fingerprint
        model.status = row.status.value
        model.issues = list(row.issues)
        model.operation = row.operation.value if row.operation else None
        model.resolution = row.resolution.value
        model.category_id = row.category_id
        model.counter_account_id = row.counter_account_id
        model.paired_row_id = row.paired_row_id
        model.matched_entry_id = row.matched_entry_id
        model.refund_of_id = row.refund_of_id
        model.category_rule_id = row.category_rule_id
        model.categorization_source = row.categorization_source
        model.reviewed_at = row.reviewed_at
        self._session.flush()

    def add_entry_link(
        self,
        *,
        workspace_id: UUID,
        row_id: UUID,
        journal_entry_id: UUID,
        account_id: UUID,
        link_kind: str,
    ) -> None:
        self._session.add(
            BankImportEntryLinkModel(
                id=uuid4(),
                workspace_id=workspace_id,
                row_id=row_id,
                journal_entry_id=journal_entry_id,
                account_id=account_id,
                link_kind=link_kind,
            )
        )
        self._session.flush()

    def has_entry_link(
        self, workspace_id: UUID, journal_entry_id: UUID, account_id: UUID
    ) -> bool:
        return (
            self._session.scalar(
                select(BankImportEntryLinkModel.id)
                .where(
                    BankImportEntryLinkModel.workspace_id == workspace_id,
                    BankImportEntryLinkModel.journal_entry_id == journal_entry_id,
                    BankImportEntryLinkModel.account_id == account_id,
                )
                .limit(1)
            )
            is not None
        )

    def expire_pending(self, workspace_id: UUID, now: datetime) -> None:
        self._session.execute(
            update(BankImportBatchModel)
            .where(
                BankImportBatchModel.workspace_id == workspace_id,
                BankImportBatchModel.status.in_(
                    (
                        ImportBatchStatus.PREVIEW.value,
                        ImportBatchStatus.PARTIALLY_CONFIRMED.value,
                    )
                ),
                BankImportBatchModel.expires_at <= now,
            )
            .values(status=ImportBatchStatus.EXPIRED.value)
        )

    def _batch_model(self, workspace_id: UUID, batch_id: UUID) -> BankImportBatchModel:
        model = self._session.scalar(
            select(BankImportBatchModel).where(
                BankImportBatchModel.workspace_id == workspace_id,
                BankImportBatchModel.id == batch_id,
            )
        )
        if model is None:
            raise NotFoundError("Import batch was not found in this workspace.")
        return model

    def _row_model(self, workspace_id: UUID, row_id: UUID) -> BankImportRowModel:
        model = self._session.scalar(
            select(BankImportRowModel).where(
                BankImportRowModel.workspace_id == workspace_id,
                BankImportRowModel.id == row_id,
            )
        )
        if model is None:
            raise NotFoundError("Import row was not found in this workspace.")
        return model


def _batch_entity(model: BankImportBatchModel) -> BankImportBatch:
    return BankImportBatch(
        id=model.id,
        workspace_id=model.workspace_id,
        account_id=model.account_id,
        profile_id=model.profile_id,
        profile_snapshot=model.profile_snapshot,
        file_id=model.file_id,
        status=ImportBatchStatus(model.status),
        file_sha256=model.file_sha256,
        idempotency_key=model.idempotency_key,
        request_fingerprint=model.request_fingerprint,
        created_at=model.created_at,
        expires_at=model.expires_at,
        confirmed_at=model.confirmed_at,
    )


def _row_entity(model: BankImportRowModel) -> BankImportRow:
    return BankImportRow(
        id=model.id,
        workspace_id=model.workspace_id,
        batch_id=model.batch_id,
        source_row_number=model.source_row_number,
        raw_values=model.raw_values,
        effective_date=model.effective_date,
        description=model.description,
        amount=model.amount,
        external_transaction_id=model.external_transaction_id,
        currency_code=model.currency_code,
        fingerprint=model.fingerprint,
        status=ImportRowStatus(model.status),
        issues=tuple(model.issues),
        operation=ImportOperation(model.operation) if model.operation else None,
        resolution=ImportResolution(model.resolution),
        category_id=model.category_id,
        counter_account_id=model.counter_account_id,
        paired_row_id=model.paired_row_id,
        matched_entry_id=model.matched_entry_id,
        refund_of_id=model.refund_of_id,
        category_rule_id=model.category_rule_id,
        categorization_source=model.categorization_source,
        ledger_idempotency_key=model.ledger_idempotency_key,
        created_at=model.created_at,
        reviewed_at=model.reviewed_at,
    )
