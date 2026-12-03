from app.db.base import Base
from app.modules.personal_finance.infrastructure.models import (
    BankImportEntryLinkModel,
    BankImportRowModel,
)


def test_historical_import_tables_and_ledger_links_remain_registered() -> None:
    assert {
        "pf_bank_import_profiles",
        "pf_bank_import_files",
        "pf_bank_import_batches",
        "pf_bank_import_confirmations",
        "pf_bank_import_rules",
        "pf_bank_import_rows",
        "pf_bank_import_matches",
        "pf_bank_import_entry_links",
    } <= Base.metadata.tables.keys()

    def scoped_links(model: type) -> set[tuple[str, ...]]:
        return {
            tuple(element.target_fullname for element in constraint.elements)
            for constraint in model.__table__.foreign_key_constraints
        }

    assert (
        "pf_journal_entries.workspace_id",
        "pf_journal_entries.id",
    ) in scoped_links(BankImportEntryLinkModel)
    assert (
        "pf_journal_entries.workspace_id",
        "pf_journal_entries.id",
    ) in scoped_links(BankImportRowModel)
