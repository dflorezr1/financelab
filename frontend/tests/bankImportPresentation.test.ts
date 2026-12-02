import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  formatImportedAmount,
  getRowMatches,
  hasDuplicateWarning,
  hasTransferSuggestion,
  inspectCsvText,
  isSelectableImportRow,
  parseCsvSample,
  suggestCsvColumns,
} from "../src/features/personalFinance/imports/bankImportPresentation.ts";
import type {
  BankImportMatch,
  BankImportRow,
} from "../src/features/personalFinance/imports/bankImportPresentation.ts";

const row: BankImportRow = {
  id: "row-1",
  batch_id: "batch-1",
  source_row_number: 2,
  raw_values: {},
  effective_date: "2026-11-30",
  description: "Synthetic transaction",
  amount: "18200.00500000",
  currency_code: "EUR",
  status: "needs_review",
  issues: [],
  operation: "expense",
  resolution: "create",
  category_id: null,
  counter_account_id: null,
  paired_row_id: null,
  matched_entry_id: null,
  refund_of_id: null,
  categorization_source: null,
  reviewed_at: null,
};

const matches: BankImportMatch[] = [
  {
    id: "match-duplicate",
    row_id: "row-1",
    kind: "duplicate_row",
    candidate_row_id: "old-row",
    candidate_entry_id: null,
    evidence: {},
    resolved: false,
  },
  {
    id: "match-transfer",
    row_id: "row-1",
    kind: "transfer_row",
    candidate_row_id: "other-row",
    candidate_entry_id: null,
    evidence: {},
    resolved: false,
  },
  {
    id: "match-resolved",
    row_id: "row-1",
    kind: "duplicate_row",
    candidate_row_id: "resolved-row",
    candidate_entry_id: null,
    evidence: {},
    resolved: true,
  },
];

describe("bank import presentation", () => {
  it("formats exact decimal strings for EN and ES without floating point", () => {
    assert.equal(formatImportedAmount("18200.00500000", "en"), "€18,200.01");
    assert.equal(formatImportedAmount("18200.00500000", "es"), "18.200,01 €");
    assert.equal(
      formatImportedAmount("12345678901234567890.25", "en"),
      "€12,345,678,901,234,567,890.25",
    );
  });

  it("offers only reviewed pending rows for confirmation", () => {
    assert.equal(isSelectableImportRow(row), true);
    assert.equal(isSelectableImportRow({ ...row, resolution: "pending" }), false);
    assert.equal(isSelectableImportRow({ ...row, status: "invalid" }), false);
    assert.equal(isSelectableImportRow({ ...row, status: "posted" }), false);
  });

  it("shows unresolved duplicate and transfer candidates for the matching row", () => {
    assert.equal(hasDuplicateWarning(matches, "row-1"), true);
    assert.equal(hasTransferSuggestion(matches, "row-1"), true);
    assert.equal(getRowMatches(matches, "row-1", "duplicate_row").length, 1);
    assert.equal(hasDuplicateWarning(matches, "other-row"), false);
  });

  it("detects an unambiguous delimiter and previews quoted CSV data", () => {
    const inspection = inspectCsvText(
      [
        'Fecha;"Descripción";"Importe"',
        '2026-03-01;"Café; local";"12,50"',
        '2026-03-02;"Tienda ""Centro""";"4,25"',
        ...Array.from(
          { length: 5 },
          (_, index) => `2026-03-0${index + 3};"Movimiento ${index}";"1,00"`,
        ),
      ].join("\r\n"),
    );

    assert.equal(inspection.suggestedDelimiter, ";");
    const rows = parseCsvSample(inspection.sampleText, ";");
    assert.deepEqual(rows[0], ["Fecha", "Descripción", "Importe"]);
    assert.deepEqual(rows[1], ["2026-03-01", "Café; local", "12,50"]);
    assert.deepEqual(rows[2], ["2026-03-02", 'Tienda "Centro"', "4,25"]);
    assert.equal(rows.length, 6);
  });

  it("does not guess when delimiter candidates are equally plausible", () => {
    const inspection = inspectCsvText(
      "date;amount,description\n2026;12,Purchase",
    );

    assert.equal(inspection.suggestedDelimiter, null);
  });

  it("suggests columns only when each mapping is unambiguous", () => {
    assert.deepEqual(
      suggestCsvColumns(["Fecha", "Descripción", "Referencia", "Importe"]),
      {
        date_column: "Fecha",
        description_column: "Descripción",
        external_id_column: "Referencia",
        amount_column: "Importe",
        debit_column: "",
        credit_column: "",
        separateAmounts: false,
      },
    );

    const ambiguous = suggestCsvColumns([
      "Date",
      "Fecha",
      "Description",
      "Amount",
      "Importe",
    ]);
    assert.equal(ambiguous.date_column, "");
    assert.equal(ambiguous.amount_column, "");
  });

  it("suggests separate debit and credit columns when both are uniquely identified", () => {
    const suggestions = suggestCsvColumns([
      "Transaction Date",
      "Details",
      "Debit",
      "Credit",
    ]);

    assert.equal(suggestions.date_column, "Transaction Date");
    assert.equal(suggestions.description_column, "Details");
    assert.equal(suggestions.debit_column, "Debit");
    assert.equal(suggestions.credit_column, "Credit");
    assert.equal(suggestions.separateAmounts, true);
  });
});
