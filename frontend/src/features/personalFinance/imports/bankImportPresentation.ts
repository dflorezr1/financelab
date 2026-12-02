import type { Locale } from "../../../shared/i18nContext.ts";
import { formatExactMoney } from "../shared/presentation/accountPresentation.ts";

export type ImportOperation = "income" | "expense" | "transfer" | "refund";
export type ImportResolution = "pending" | "create" | "link_existing" | "exclude";
export type ImportRowStatus =
  | "invalid"
  | "needs_review"
  | "excluded"
  | "posted"
  | "reconciled";
export type ImportBatchStatus =
  | "preview"
  | "partially_confirmed"
  | "confirmed"
  | "cancelled"
  | "expired";

export type BankImportProfile = {
  id: string;
  workspace_id: string;
  name: string;
  date_column: string;
  description_column: string;
  amount_column: string | null;
  debit_column: string | null;
  credit_column: string | null;
  external_id_column: string | null;
  currency_column: string | null;
  date_format: string;
  delimiter: string;
  encoding: string;
  decimal_separator: string;
  group_separator: string | null;
  amount_multiplier: number;
  amount_is_balance_change: boolean;
  created_at: string;
};

export type BankImportRule = {
  id: string;
  workspace_id: string;
  name: string;
  match_value: string;
  match_mode: "exact" | "prefix" | "contains";
  category_id: string;
  operation: "income" | "expense";
  priority: number;
  enabled: boolean;
};

export type BankImportBatch = {
  id: string;
  workspace_id: string;
  account_id: string;
  profile_id: string;
  file_id: string;
  status: ImportBatchStatus;
  created_at: string;
  expires_at: string;
  confirmed_at: string | null;
};

export type BankImportRow = {
  id: string;
  batch_id: string;
  source_row_number: number;
  raw_values: Record<string, unknown>;
  effective_date: string | null;
  description: string | null;
  amount: string | null;
  currency_code: string;
  status: ImportRowStatus;
  issues: string[];
  operation: ImportOperation | null;
  resolution: ImportResolution;
  category_id: string | null;
  counter_account_id: string | null;
  paired_row_id: string | null;
  matched_entry_id: string | null;
  refund_of_id: string | null;
  categorization_source: string | null;
  reviewed_at: string | null;
};

export type BankImportMatch = {
  id: string;
  row_id: string;
  kind:
    | "duplicate_row"
    | "existing_entry"
    | "transfer_row"
    | "refund_entry";
  candidate_row_id: string | null;
  candidate_entry_id: string | null;
  evidence: Record<string, unknown>;
  resolved: boolean;
};

export type BankImportPreview = {
  batch: BankImportBatch;
  filename: string;
  limit: number;
  offset: number;
  total_rows: number;
  rows: BankImportRow[];
  matches: BankImportMatch[];
};

export type BankImportHistoryItem = BankImportBatch & {
  filename: string;
  total_rows: number;
};

export type BankImportRulePayload = {
  name: string;
  match_value: string;
  match_mode: "exact" | "prefix" | "contains";
  category_id: string;
  operation: "income" | "expense";
  priority: number;
  enabled: boolean;
};

export type CsvColumnSuggestions = {
  date_column: string;
  description_column: string;
  external_id_column: string;
  amount_column: string;
  debit_column: string;
  credit_column: string;
  separateAmounts: boolean;
};

export type CsvInspection = {
  sampleText: string;
  suggestedDelimiter: string | null;
};

const csvDelimiters = [",", ";", "\t", "|"] as const;
const csvSampleLimit = 64_000;

const headerAliases = {
  date_column: [
    "date",
    "transaction date",
    "booking date",
    "value date",
    "operation date",
    "fecha",
    "fecha valor",
    "fecha operacion",
  ],
  description_column: [
    "description",
    "transaction description",
    "details",
    "merchant",
    "concept",
    "memo",
    "payee",
    "desc",
    "descripcion",
    "detalle",
    "comercio",
    "concepto",
  ],
  external_id_column: [
    "transaction id",
    "external id",
    "reference",
    "reference id",
    "bank reference",
    "referencia",
    "referencia bancaria",
    "id operacion",
  ],
  amount_column: [
    "amount",
    "transaction amount",
    "signed amount",
    "importe",
    "importe total",
    "importe con signo",
    "net amount",
  ],
  debit_column: [
    "debit",
    "debit amount",
    "withdrawal",
    "outgoing",
    "cargo",
    "debito",
    "debe",
  ],
  credit_column: [
    "credit",
    "credit amount",
    "deposit",
    "incoming",
    "abono",
    "credito",
    "haber",
  ],
} as const;

export function formatImportedAmount(value: string, locale: Locale): string {
  return formatExactMoney(value, "EUR", locale, 2);
}

export function inspectCsvText(contents: string): CsvInspection {
  const sampleText = contents.slice(0, csvSampleLimit);
  const consistentDelimiters = csvDelimiters
    .map((delimiter) => {
      const rows = parseCsvSample(sampleText, delimiter).filter((row) =>
        row.some((value) => value.trim() !== ""),
      );
      const widths = rows
        .map((row) => row.length)
        .filter((width) => width > 1);
      if (
        widths.length === 0 ||
        widths.length !== rows.length ||
        widths.some((width) => width !== widths[0])
      ) {
        return null;
      }
      return delimiter;
    })
    .filter((delimiter): delimiter is (typeof csvDelimiters)[number] =>
      delimiter !== null,
    );

  return {
    sampleText,
    suggestedDelimiter:
      consistentDelimiters.length === 1
        ? consistentDelimiters[0] ?? null
        : null,
  };
}

export function parseCsvSample(
  sampleText: string,
  delimiter: string,
  maxRows = 6,
): string[][] {
  if (delimiter.length !== 1 || maxRows < 1) {
    return [];
  }

  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let index = 0; index < sampleText.length && rows.length < maxRows; index += 1) {
    const character = sampleText[index] ?? "";
    if (inQuotes) {
      if (character === '"' && sampleText[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        inQuotes = false;
      } else {
        field += character;
      }
      continue;
    }

    if (character === '"' && field.length === 0) {
      inQuotes = true;
    } else if (character === delimiter) {
      row.push(field);
      field = "";
    } else if (character === "\n" || character === "\r") {
      row.push(field);
      if (row.some((value) => value.trim() !== "")) {
        rows.push(row);
      }
      row = [];
      field = "";
      if (character === "\r" && sampleText[index + 1] === "\n") {
        index += 1;
      }
    } else {
      field += character;
    }
  }

  if (
    rows.length < maxRows &&
    (field.length > 0 || row.length > 0)
  ) {
    row.push(field);
    if (row.some((value) => value.trim() !== "")) {
      rows.push(row);
    }
  }
  return rows;
}

export function suggestCsvColumns(headers: string[]): CsvColumnSuggestions {
  const findUnique = (aliases: readonly string[]): string => {
    const normalizedAliases = new Set(aliases);
    const matches = headers.filter((header) =>
      normalizedAliases.has(normalizeHeader(header)),
    );
    return matches.length === 1 ? matches[0]?.trim() ?? "" : "";
  };

  const dateColumn = findUnique(headerAliases.date_column);
  const descriptionColumn = findUnique(headerAliases.description_column);
  const externalIdColumn = findUnique(headerAliases.external_id_column);
  const signedAmountColumn = findUnique(headerAliases.amount_column);
  const debitColumn = findUnique(headerAliases.debit_column);
  const creditColumn = findUnique(headerAliases.credit_column);
  const hasDebitAndCredit = Boolean(debitColumn && creditColumn);
  const hasSignedAmount = Boolean(signedAmountColumn);
  const useSeparateAmounts = hasDebitAndCredit && !hasSignedAmount;

  return {
    date_column: dateColumn,
    description_column: descriptionColumn,
    external_id_column: externalIdColumn,
    amount_column: useSeparateAmounts ? "" : signedAmountColumn,
    debit_column: useSeparateAmounts ? debitColumn : "",
    credit_column: useSeparateAmounts ? creditColumn : "",
    separateAmounts: useSeparateAmounts,
  };
}

function normalizeHeader(value: string): string {
  return value
    .trim()
    .toLocaleLowerCase("en")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function isSelectableImportRow(row: BankImportRow): boolean {
  return (
    row.status === "needs_review" &&
    row.resolution !== "pending" &&
    row.resolution !== "exclude"
  );
}

export function getRowMatches(
  matches: BankImportMatch[],
  rowId: string,
  kind: BankImportMatch["kind"],
): BankImportMatch[] {
  return matches.filter(
    (match) => match.row_id === rowId && match.kind === kind && !match.resolved,
  );
}

export function hasDuplicateWarning(
  matches: BankImportMatch[],
  rowId: string,
): boolean {
  return getRowMatches(matches, rowId, "duplicate_row").length > 0;
}

export function hasTransferSuggestion(
  matches: BankImportMatch[],
  rowId: string,
): boolean {
  return getRowMatches(matches, rowId, "transfer_row").length > 0;
}
