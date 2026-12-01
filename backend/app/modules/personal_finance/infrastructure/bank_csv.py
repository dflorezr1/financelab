import csv
import hashlib
import io
import json
import re
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from typing import Any

from app.modules.personal_finance.domain.bank_import import (
    MAX_IMPORT_FILE_BYTES,
    MAX_IMPORT_ROWS,
    BankImportCandidate,
    BankImportProfile,
    ImportOperation,
    infer_operation,
    normalize_description,
)
from app.modules.personal_finance.domain.enums import AccountType
from app.modules.personal_finance.domain.exceptions import ValidationError


class GenericBankCSVAdapter:
    def parse(
        self,
        content: bytes,
        profile: BankImportProfile,
        account_type: AccountType,
    ) -> tuple[BankImportCandidate, ...]:
        if not content:
            raise ValidationError("CSV file cannot be empty.")
        if len(content) > MAX_IMPORT_FILE_BYTES:
            raise ValidationError("CSV file exceeds the 10 MB limit.")
        try:
            text = content.decode(profile.encoding)
        except (LookupError, UnicodeDecodeError) as exc:
            raise ValidationError(
                "CSV file encoding is invalid or unsupported."
            ) from exc

        reader = csv.reader(
            io.StringIO(text, newline=""), delimiter=profile.delimiter, strict=True
        )
        try:
            headers = next(reader, None)
            if headers is None:
                raise ValidationError("CSV file has no header row.")
            normalized_headers = [header.strip() for header in headers]
            if not normalized_headers or any(
                not header for header in normalized_headers
            ):
                raise ValidationError("CSV headers cannot be empty.")
            if len(normalized_headers) != len(set(normalized_headers)):
                raise ValidationError("CSV contains duplicate headers.")
            required_columns = {
                profile.date_column,
                profile.description_column,
            }
            if profile.amount_column is not None:
                required_columns.add(profile.amount_column)
            else:
                required_columns.update(
                    (profile.debit_column or "", profile.credit_column or "")
                )
            if profile.external_id_column is not None:
                required_columns.add(profile.external_id_column)
            if profile.currency_column is not None:
                required_columns.add(profile.currency_column)
            missing = required_columns.difference(normalized_headers)
            if missing:
                raise ValidationError(
                    "Mapped CSV columns are missing: " + ", ".join(sorted(missing))
                )

            candidates: list[BankImportCandidate] = []
            data_rows = 0
            for values in reader:
                if not values or all(not value.strip() for value in values):
                    continue
                data_rows += 1
                if data_rows > MAX_IMPORT_ROWS:
                    raise ValidationError("CSV file exceeds the 10,000 row limit.")
                row_number = reader.line_num
                raw_values: dict[str, Any] = {
                    header: values[index] if index < len(values) else None
                    for index, header in enumerate(normalized_headers)
                }
                if len(values) > len(normalized_headers):
                    raw_values["__extra_columns__"] = values[len(normalized_headers) :]
                candidates.append(
                    self._parse_row(
                        row_number=row_number,
                        raw_values=raw_values,
                        expected_column_count=len(normalized_headers),
                        actual_column_count=len(values),
                        profile=profile,
                        account_type=account_type,
                    )
                )
        except csv.Error as exc:
            raise ValidationError("CSV file is malformed.") from exc
        if not candidates:
            raise ValidationError("CSV file contains no transaction rows.")
        return tuple(candidates)

    @staticmethod
    def _parse_row(
        *,
        row_number: int,
        raw_values: dict[str, Any],
        expected_column_count: int,
        actual_column_count: int,
        profile: BankImportProfile,
        account_type: AccountType,
    ) -> BankImportCandidate:
        issues: list[str] = []
        if actual_column_count != expected_column_count:
            issues.append("column_count_mismatch")
        date_value = raw_values.get(profile.date_column)
        effective_date = None
        if isinstance(date_value, str) and date_value.strip():
            try:
                effective_date = datetime.strptime(
                    date_value.strip(), profile.date_format
                ).date()
            except ValueError:
                issues.append("invalid_date")
        else:
            issues.append("missing_date")

        raw_description = raw_values.get(profile.description_column)
        description = (
            normalize_description(raw_description)
            if isinstance(raw_description, str)
            else ""
        )
        if not description:
            issues.append("missing_description")

        amount: Decimal | None = None
        try:
            if profile.amount_column is not None:
                amount_text = raw_values.get(profile.amount_column)
                if not isinstance(amount_text, str) or not amount_text.strip():
                    raise ValueError("missing amount")
                amount = _parse_decimal(
                    amount_text,
                    decimal_separator=profile.decimal_separator,
                    group_separator=profile.group_separator,
                )
                amount *= profile.amount_multiplier
            else:
                debit_text = raw_values.get(profile.debit_column or "")
                credit_text = raw_values.get(profile.credit_column or "")
                debit = _parse_optional_decimal(
                    debit_text,
                    decimal_separator=profile.decimal_separator,
                    group_separator=profile.group_separator,
                )
                credit = _parse_optional_decimal(
                    credit_text,
                    decimal_separator=profile.decimal_separator,
                    group_separator=profile.group_separator,
                )
                if debit is None and credit is None:
                    raise ValueError("missing debit and credit")
                if debit is not None and credit is not None:
                    raise ValueError("debit and credit cannot both be populated")
                if (debit is not None and debit < 0) or (
                    credit is not None and credit < 0
                ):
                    raise ValueError("debit and credit must be positive")
                amount = ((debit or Decimal(0)) - (credit or Decimal(0))) * (
                    profile.amount_multiplier
                )
            if (
                profile.amount_is_balance_change
                and account_type == AccountType.LIABILITY
            ):
                amount = -amount
            _validate_amount(amount)
        except (InvalidOperation, ValueError):
            issues.append("invalid_amount")
            amount = None

        currency_code = "EUR"
        if profile.currency_column is not None:
            currency_value = raw_values.get(profile.currency_column)
            currency_code = (
                currency_value.strip().upper()
                if isinstance(currency_value, str) and currency_value.strip()
                else ""
            )
            if currency_code != "EUR":
                issues.append("unsupported_currency")

        external_id_value = (
            raw_values.get(profile.external_id_column)
            if profile.external_id_column is not None
            else None
        )
        external_id = (
            external_id_value.strip()
            if isinstance(external_id_value, str) and external_id_value.strip()
            else None
        )
        if external_id is not None and len(external_id) > 255:
            issues.append("invalid_external_transaction_id")
            external_id = None
        fingerprint = _fingerprint(
            effective_date=effective_date,
            description=description,
            amount=amount,
            currency_code=currency_code,
            external_id=external_id,
            raw_values=raw_values,
        )
        suggested_operation: ImportOperation | None = None
        if amount is not None:
            suggested_operation = infer_operation(amount, account_type)
        return BankImportCandidate(
            source_row_number=row_number,
            raw_values=raw_values,
            effective_date=effective_date,
            description=description or None,
            amount=amount,
            external_transaction_id=external_id,
            currency_code=currency_code,
            fingerprint=fingerprint,
            issues=tuple(issues),
            suggested_operation=suggested_operation,
        )


def _parse_optional_decimal(
    value: Any, *, decimal_separator: str, group_separator: str | None
) -> Decimal | None:
    if not isinstance(value, str) or not value.strip():
        return None
    return _parse_decimal(
        value,
        decimal_separator=decimal_separator,
        group_separator=group_separator,
    )


def _parse_decimal(
    value: str, *, decimal_separator: str, group_separator: str | None
) -> Decimal:
    normalized = value.strip()
    if not normalized:
        raise ValueError("empty amount")
    if group_separator is not None and group_separator in normalized:
        unsigned = normalized.lstrip("+-")
        integer_part = unsigned.split(decimal_separator, maxsplit=1)[0]
        groups = integer_part.split(group_separator)
        if (
            len(groups) < 2
            or not 1 <= len(groups[0]) <= 3
            or not groups[0].isdigit()
            or any(len(group) != 3 or not group.isdigit() for group in groups[1:])
        ):
            raise ValueError("invalid grouping")
        normalized = normalized.replace(group_separator, "")
    if normalized.count(decimal_separator) > 1:
        raise ValueError("invalid decimal separator")
    if decimal_separator != ".":
        normalized = normalized.replace(decimal_separator, ".")
    if re.fullmatch(r"[+-]?(?:\d+(?:\.\d*)?|\.\d+)", normalized) is None:
        raise ValueError("invalid amount")
    try:
        return Decimal(normalized)
    except InvalidOperation as exc:
        raise ValueError("invalid amount") from exc


def _validate_amount(amount: Decimal) -> None:
    if not amount.is_finite() or amount == 0:
        raise ValueError("amount must be finite and nonzero")
    exponent = amount.as_tuple().exponent
    if not isinstance(exponent, int) or max(-exponent, 0) > 8:
        raise ValueError("amount precision exceeds eight decimal places")
    if amount.copy_abs().adjusted() >= 16:
        raise ValueError("amount exceeds ledger precision")


def _fingerprint(
    *,
    effective_date: date | None,
    description: str,
    amount: Decimal | None,
    currency_code: str,
    external_id: str | None,
    raw_values: dict[str, Any],
) -> str:
    canonical = {
        "date": effective_date.isoformat() if effective_date is not None else None,
        "description": description.casefold(),
        "amount": format(amount, "f") if amount is not None else None,
        "currency": currency_code,
        "external_id": external_id,
        "raw": raw_values,
    }
    return hashlib.sha256(
        json.dumps(canonical, sort_keys=True, default=str).encode("utf-8")
    ).hexdigest()
