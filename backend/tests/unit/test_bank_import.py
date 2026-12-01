from decimal import Decimal
from typing import Any
from uuid import uuid4

import pytest

from app.modules.personal_finance.domain.bank_import import (
    MAX_IMPORT_FILE_BYTES,
    MAX_IMPORT_ROWS,
    BankImportProfile,
    ImportOperation,
)
from app.modules.personal_finance.domain.enums import AccountType
from app.modules.personal_finance.domain.exceptions import ValidationError
from app.modules.personal_finance.infrastructure.bank_csv import GenericBankCSVAdapter


def _profile(**overrides: Any) -> BankImportProfile:
    configuration: dict[str, Any] = {
        "workspace_id": uuid4(),
        "name": "Generic CSV",
        "date_column": "Date",
        "description_column": "Description",
        "amount_column": "Amount",
    }
    configuration.update(overrides)
    return BankImportProfile(**configuration)


def test_generic_csv_preserves_decimal_precision_and_normalizes_description() -> None:
    profile = _profile(decimal_separator=",", group_separator=".")
    rows = GenericBankCSVAdapter().parse(
        'Date,Description,Amount\n2026-04-02,  Café   market ,"1.234,56"\n'.encode(),
        profile,
        AccountType.ASSET,
    )

    assert rows[0].amount == Decimal("1234.56")
    assert rows[0].description == "Café market"
    assert rows[0].suggested_operation == ImportOperation.INCOME
    assert rows[0].issues == ()


def test_generic_csv_marks_a_row_with_both_debit_and_credit_invalid() -> None:
    profile = _profile(
        amount_column=None,
        debit_column="Debit",
        credit_column="Credit",
    )
    rows = GenericBankCSVAdapter().parse(
        b"Date,Description,Debit,Credit\n2026-04-02,Correction,10.00,10.00\n",
        profile,
        AccountType.ASSET,
    )

    assert rows[0].amount is None
    assert "invalid_amount" in rows[0].issues


def test_generic_csv_rejects_malformed_quoting() -> None:
    with pytest.raises(ValidationError, match="malformed"):
        GenericBankCSVAdapter().parse(
            b'Date,Description,Amount\n"2026-04-02,Unclosed,10.00\n',
            _profile(),
            AccountType.ASSET,
        )


def test_generic_csv_applies_liability_balance_sign_and_flags_other_currency() -> None:
    profile = _profile(
        amount_is_balance_change=True,
        currency_column="Currency",
    )
    rows = GenericBankCSVAdapter().parse(
        b"Date,Description,Amount,Currency\n2026-04-02,Card purchase,-12.50,USD\n",
        profile,
        AccountType.LIABILITY,
    )

    assert rows[0].amount == Decimal("12.50")
    assert rows[0].currency_code == "USD"
    assert rows[0].issues == ("unsupported_currency",)


def test_profile_requires_one_unambiguous_amount_mapping() -> None:
    with pytest.raises(ValidationError, match="either a signed amount"):
        _profile(debit_column="Debit", credit_column="Credit")


def test_generic_csv_enforces_file_and_row_limits() -> None:
    adapter = GenericBankCSVAdapter()
    profile = _profile()
    with pytest.raises(ValidationError, match="10 MB"):
        adapter.parse(b"x" * (MAX_IMPORT_FILE_BYTES + 1), profile, AccountType.ASSET)

    content = b"Date,Description,Amount\n" + b"2026-01-01,Transaction,1.00\n" * (
        MAX_IMPORT_ROWS + 1
    )
    with pytest.raises(ValidationError, match="10,000 row"):
        adapter.parse(content, profile, AccountType.ASSET)
