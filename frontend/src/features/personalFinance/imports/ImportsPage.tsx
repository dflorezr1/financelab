import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

import { apiRequest } from "../../auth/apiClient.ts";
import { useAuth } from "../../auth/useAuth.ts";
import { EmptyState } from "../../../shared/EmptyState.tsx";
import { PageHeader } from "../../../shared/PageHeader.tsx";
import { useI18n } from "../../../shared/useI18n.ts";
import type { TranslationKey } from "../../../shared/i18nContext.ts";
import { canManageAccounts } from "../shared/presentation/accountPresentation.ts";
import type { AccountRecord } from "../shared/presentation/accountPresentation.ts";
import {
  formatImportedAmount,
  getRowMatches,
  hasDuplicateWarning,
  hasTransferSuggestion,
  inspectCsvText,
  isSelectableImportRow,
  parseCsvSample,
  suggestCsvColumns,
} from "./bankImportPresentation.ts";
import type {
  BankImportBatch,
  BankImportHistoryItem,
  BankImportPreview,
  BankImportProfile,
  BankImportRule,
  BankImportRow,
  CsvInspection,
  ImportOperation,
  ImportResolution,
} from "./bankImportPresentation.ts";
import { usePersonalFinanceRefresh } from "../shared/hooks/personalFinanceRefresh.ts";

type CategoryRecord = {
  id: string;
  name: string;
  kind: "income" | "expense";
  archived: boolean;
};

type Catalog = {
  accounts: AccountRecord[];
  categories: CategoryRecord[];
  profiles: BankImportProfile[];
  rules: BankImportRule[];
  history: BankImportHistoryItem[];
  historyTotal: number;
};

type CatalogState = {
  key: string;
  value: Catalog;
};

type ImportProfileDraft = {
  name: string;
  date_column: string;
  description_column: string;
  external_id_column: string;
  amount_column: string;
  debit_column: string;
  credit_column: string;
  date_format: string;
  delimiter: string;
  decimal_separator: string;
  group_separator: string;
  separateAmounts: boolean;
  delimiterConfirmed: boolean;
};

type RuleDraft = {
  name: string;
  match_value: string;
  match_mode: "exact" | "prefix" | "contains";
  category_id: string;
  operation: "income" | "expense";
  priority: number;
};

type TabId = "assistant" | "profiles" | "rules" | "history";

const pageSize = 25;
const maxCsvBytes = 10_000_000;

const emptyProfileDraft: ImportProfileDraft = {
  name: "",
  date_column: "",
  description_column: "",
  external_id_column: "",
  amount_column: "",
  debit_column: "",
  credit_column: "",
  date_format: "%Y-%m-%d",
  delimiter: ",",
  decimal_separator: ".",
  group_separator: "",
  separateAmounts: false,
  delimiterConfirmed: false,
};

const emptyRuleDraft: RuleDraft = {
  name: "",
  match_value: "",
  match_mode: "contains",
  category_id: "",
  operation: "expense",
  priority: 100,
};

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function applyCsvSuggestions(
  draft: ImportProfileDraft,
  headers: string[],
  delimiter?: string,
): ImportProfileDraft {
  const suggestions = suggestCsvColumns(headers);
  const hasColumn = (column: string) => column !== "" && headers.includes(column);
  const keepSeparateAmounts =
    draft.separateAmounts &&
    hasColumn(draft.debit_column) &&
    hasColumn(draft.credit_column);
  const keepSignedAmount =
    !draft.separateAmounts && hasColumn(draft.amount_column);
  const useSeparateAmounts =
    keepSeparateAmounts || (!keepSignedAmount && suggestions.separateAmounts);

  return {
    ...draft,
    date_column: hasColumn(draft.date_column)
      ? draft.date_column
      : suggestions.date_column,
    description_column: hasColumn(draft.description_column)
      ? draft.description_column
      : suggestions.description_column,
    external_id_column: hasColumn(draft.external_id_column)
      ? draft.external_id_column
      : suggestions.external_id_column,
    amount_column: useSeparateAmounts
      ? ""
      : keepSignedAmount
        ? draft.amount_column
        : suggestions.amount_column,
    debit_column: useSeparateAmounts
      ? keepSeparateAmounts
        ? draft.debit_column
        : suggestions.debit_column
      : "",
    credit_column: useSeparateAmounts
      ? keepSeparateAmounts
        ? draft.credit_column
        : suggestions.credit_column
      : "",
    separateAmounts: useSeparateAmounts,
    delimiter: delimiter ?? draft.delimiter,
    delimiterConfirmed:
      delimiter === undefined ? draft.delimiterConfirmed : false,
  };
}

async function loadPages<T>(
  path: string,
  signal: AbortSignal,
): Promise<T[]> {
  const records: T[] = [];
  let offset = 0;
  while (true) {
    const page = await apiRequest<T[]>(`${path}?limit=500&offset=${offset}`, {
      signal,
    });
    records.push(...page);
    if (page.length < 500) {
      return records;
    }
    offset += page.length;
  }
}

function localizeStatus(
  status: string,
  translate: (key: TranslationKey) => string,
): string {
  const keyByStatus: Record<string, TranslationKey> = {
    invalid: "invalid",
    needs_review: "needsReview",
    excluded: "excluded",
    posted: "posted",
    reconciled: "reconciled",
    preview: "pending",
    partially_confirmed: "partiallyConfirmed",
    confirmed: "confirmed",
    cancelled: "cancelled",
    expired: "expired",
  };
  const key = keyByStatus[status];
  return key ? translate(key) : status;
}

function localDate(value: string | null, locale: string): string {
  if (!value) {
    return "—";
  }
  const date = new Date(`${value}T00:00:00`);
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(date);
}

function describeDelimiter(
  delimiter: string,
  translate: (key: TranslationKey) => string,
): string {
  const keyByDelimiter: Record<string, TranslationKey> = {
    ",": "commaDelimiter",
    ";": "semicolonDelimiter",
    "\t": "tabDelimiter",
    "|": "pipeDelimiter",
  };
  const key = keyByDelimiter[delimiter];
  if (!key) {
    return delimiter;
  }
  const printable = delimiter === "\t" ? "TAB" : delimiter;
  return `${translate(key)} (${printable})`;
}

function createIdempotencyKey(): string {
  return crypto.randomUUID();
}

export function ImportsPage() {
  const { activeWorkspaceId, workspaces } = useAuth();
  const activeWorkspace = workspaces.find(
    (workspace) => workspace.id === activeWorkspaceId,
  );
  return (
    <ImportsWorkspace
      canEdit={canManageAccounts(activeWorkspace?.role ?? null)}
      key={activeWorkspaceId ?? "no-workspace"}
      workspaceId={activeWorkspaceId}
    />
  );
}

function ImportsWorkspace({
  canEdit,
  workspaceId,
}: {
  canEdit: boolean;
  workspaceId: string | null;
}) {
  const { locale, t } = useI18n();
  const { refreshKey, refresh } = usePersonalFinanceRefresh();
  const [activeTab, setActiveTab] = useState<TabId>("assistant");
  const [step, setStep] = useState(0);
  const [catalogState, setCatalogState] = useState<CatalogState | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [csvInspection, setCsvInspection] = useState<CsvInspection | null>(null);
  const [csvInspecting, setCsvInspecting] = useState(false);
  const [accountId, setAccountId] = useState("");
  const [profileId, setProfileId] = useState("");
  const [profileMode, setProfileMode] = useState<"saved" | "new">("saved");
  const [profileDraft, setProfileDraft] =
    useState<ImportProfileDraft>(emptyProfileDraft);
  const [profileSaving, setProfileSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [currentBatch, setCurrentBatch] = useState<BankImportBatch | null>(null);
  const [previewState, setPreviewState] = useState<{
    key: string;
    value: BankImportPreview;
  } | null>(null);
  const [pageOffset, setPageOffset] = useState(0);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [cachedRows, setCachedRows] = useState<Map<string, BankImportRow>>(
    new Map(),
  );
  const [rowOperations, setRowOperations] = useState<
    Record<string, ImportOperation>
  >({});
  const [rowCategories, setRowCategories] = useState<Record<string, string>>({});
  const [rowCounterAccounts, setRowCounterAccounts] = useState<
    Record<string, string>
  >({});
  const [bulkCategoryId, setBulkCategoryId] = useState("");
  const [bulkSaving, setBulkSaving] = useState(false);
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [cancelBatchId, setCancelBatchId] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [ruleDraft, setRuleDraft] = useState<RuleDraft>(emptyRuleDraft);
  const [ruleSaving, setRuleSaving] = useState(false);
  const uploadIdempotency = useRef<{
    fingerprint: string;
    key: string;
  } | null>(null);
  const csvInspectionRequest = useRef(0);
  const confirmIdempotency = useRef<{
    fingerprint: string;
    key: string;
  } | null>(null);

  const catalogKey = `${workspaceId ?? ""}:${refreshKey}`;
  const catalog = catalogState?.key === catalogKey ? catalogState.value : null;
  const allCategories = catalog?.categories ?? [];
  const activeCategories = allCategories.filter((category) => !category.archived);
  const financialAccounts = (catalog?.accounts ?? []).filter(
    (account) =>
      !account.archived &&
      account.account_subtype !== "opening_balance" &&
      (account.account_type === "asset" || account.account_type === "liability"),
  );
  const selectedProfile = catalog?.profiles.find(
    (profile) => profile.id === profileId,
  );
  const sampleDelimiter =
    profileMode === "new"
      ? profileDraft.delimiter
      : csvInspection?.suggestedDelimiter ??
        selectedProfile?.delimiter ??
        ",";
  const csvSampleRows = csvInspection
    ? parseCsvSample(csvInspection.sampleText, sampleDelimiter)
    : [];
  const csvHeaders = (csvSampleRows[0] ?? []).map((header) => header.trim());
  const csvDataRows = csvSampleRows.slice(1, 6);
  const activeCategoriesForRow = (operation: ImportOperation | null) =>
    activeCategories.filter(
      (category) =>
        (operation === "income" && category.kind === "income") ||
        (operation === "expense" && category.kind === "expense"),
    );
  const selectableRows = [...selectedIds]
    .map((id) => cachedRows.get(id))
    .filter((row): row is BankImportRow => row !== undefined);
  const isPendingBatch =
    currentBatch?.status === "preview" ||
    currentBatch?.status === "partially_confirmed";
  const previewKey = `${workspaceId ?? ""}:${currentBatch?.id ?? ""}:${pageOffset}:${refreshKey}`;
  const preview =
    previewState?.key === previewKey ? previewState.value : null;
  const previewLoading =
    Boolean(workspaceId && currentBatch && isPendingBatch) && preview === null;
  const visibleRows = preview?.rows ?? [];
  const visibleSelectableRows = visibleRows.filter(isSelectableImportRow);
  const selectedCount = selectedIds.size;
  const selectedCategories = activeCategories.filter(
    (category) => category.kind === "income" || category.kind === "expense",
  );
  const validNewProfileMapping =
    hasValidProfileMapping(profileDraft, csvHeaders);

  useEffect(() => {
    if (!workspaceId) {
      return;
    }
    const controller = new AbortController();
    void Promise.all([
      loadPages<AccountRecord>(
        `/workspaces/${workspaceId}/accounts`,
        controller.signal,
      ),
      loadPages<CategoryRecord>(
        `/workspaces/${workspaceId}/categories`,
        controller.signal,
      ),
      apiRequest<BankImportProfile[]>(
        `/workspaces/${workspaceId}/bank-import-profiles`,
        { signal: controller.signal },
      ),
      apiRequest<BankImportRule[]>(
        `/workspaces/${workspaceId}/bank-import-rules`,
        { signal: controller.signal },
      ),
      apiRequest<{
        items: BankImportHistoryItem[];
        total: number;
      }>(`/workspaces/${workspaceId}/bank-imports?limit=100&offset=0`, {
        signal: controller.signal,
      }),
    ])
      .then(([accounts, categories, profiles, rules, history]) => {
        setCatalogState({
          key: catalogKey,
          value: {
            accounts,
            categories,
            profiles,
            rules,
            history: history.items,
            historyTotal: history.total,
          },
        });
        setCatalogError(null);
        if (profiles.length === 0) {
          setProfileMode("new");
        }
        if (!profileId && profiles.length > 0) {
          setProfileId(profiles[0]?.id ?? "");
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setCatalogError(errorMessage(error, t("importLoadFailed")));
        }
      });
    return () => controller.abort();
  }, [catalogKey, profileId, t, workspaceId]);

  useEffect(() => {
    if (!workspaceId || !currentBatch || !isPendingBatch) {
      return;
    }
    const controller = new AbortController();
    void apiRequest<BankImportPreview>(
      `/workspaces/${workspaceId}/bank-imports/${currentBatch.id}` +
        `?limit=${pageSize}&offset=${pageOffset}`,
      { signal: controller.signal },
    )
      .then((result) => {
        setPreviewState({ key: previewKey, value: result });
        setCachedRows((current) => {
          const next = new Map(current);
          result.rows.forEach((row) => next.set(row.id, row));
          return next;
        });
        setRowOperations((current) => {
          const next = { ...current };
          result.rows.forEach((row) => {
            if (row.operation) {
              next[row.id] = row.operation;
            }
          });
          return next;
        });
        setRowCategories((current) => {
          const next = { ...current };
          result.rows.forEach((row) => {
            if (row.category_id) {
              next[row.id] = row.category_id;
            }
          });
          return next;
        });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setActionError(errorMessage(error, t("importLoadFailed")));
        }
      });
    return () => controller.abort();
  }, [
    currentBatch,
    isPendingBatch,
    pageOffset,
    previewKey,
    refreshKey,
    t,
    workspaceId,
  ]);

  const pageNumber = Math.floor(pageOffset / pageSize) + 1;
  const totalPages = Math.max(
    1,
    Math.ceil((preview?.total_rows ?? 0) / pageSize),
  );
  const pageLabel = t("pageOf").replace("{page}", `${pageNumber} / ${totalPages}`);
  const loadingCatalog = workspaceId !== null && catalog === null && !catalogError;
  const pendingHistory = (catalog?.history ?? []).filter(
    (item) => item.status === "preview" || item.status === "partially_confirmed",
  );

  async function saveProfile(): Promise<BankImportProfile | null> {
    if (!workspaceId) {
      return null;
    }
    setProfileSaving(true);
    setActionError(null);
    try {
      const body = {
        name: profileDraft.name.trim(),
        date_column: profileDraft.date_column.trim(),
        description_column: profileDraft.description_column.trim(),
        external_id_column: profileDraft.external_id_column.trim() || null,
        amount_column: profileDraft.separateAmounts
          ? null
          : profileDraft.amount_column.trim(),
        debit_column: profileDraft.separateAmounts
          ? profileDraft.debit_column.trim()
          : null,
        credit_column: profileDraft.separateAmounts
          ? profileDraft.credit_column.trim()
          : null,
        date_format: profileDraft.date_format,
        delimiter: profileDraft.delimiter,
        decimal_separator: profileDraft.decimal_separator,
        group_separator: profileDraft.group_separator || null,
      };
      const created = await apiRequest<BankImportProfile>(
        `/workspaces/${workspaceId}/bank-import-profiles`,
        { method: "POST", body },
      );
      setProfileId(created.id);
      setProfileMode("saved");
      setProfileDraft(emptyProfileDraft);
      refresh();
      return created;
    } catch (error) {
      setActionError(errorMessage(error, t("importActionFailed")));
      return null;
    } finally {
      setProfileSaving(false);
    }
  }

  async function submitProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await saveProfile();
  }

  function chooseImportFile(nextFile: File | null) {
    const requestId = csvInspectionRequest.current + 1;
    csvInspectionRequest.current = requestId;
    setFile(nextFile);
    setCsvInspection(null);
    setCsvInspecting(Boolean(nextFile));
    setActionError(null);
    uploadIdempotency.current = null;
    if (profileMode === "new") {
      setProfileDraft((draft) => ({
        ...draft,
        delimiterConfirmed: false,
      }));
    }
    if (!nextFile) {
      return;
    }
    if (nextFile.size > maxCsvBytes) {
      setCsvInspecting(false);
      setActionError(t("csvSampleTooLarge"));
      return;
    }
    void nextFile
      .text()
      .then((contents) => {
        if (csvInspectionRequest.current !== requestId) {
          return;
        }
        const inspection = inspectCsvText(contents);
        setCsvInspection(inspection);
        if (profileMode === "new") {
          const delimiter =
            inspection.suggestedDelimiter ?? profileDraft.delimiter;
          const headers = parseCsvSample(
            inspection.sampleText,
            delimiter,
          )[0]?.map((header) => header.trim()) ?? [];
          setProfileDraft((draft) =>
            applyCsvSuggestions(draft, headers, inspection.suggestedDelimiter ?? undefined),
          );
        }
      })
      .catch(() => {
        if (csvInspectionRequest.current === requestId) {
          setActionError(t("csvSampleReadFailed"));
        }
      })
      .finally(() => {
        if (csvInspectionRequest.current === requestId) {
          setCsvInspecting(false);
        }
      });
  }

  function chooseNewProfileMode() {
    setProfileMode("new");
    if (!csvInspection) {
      return;
    }
    const delimiter =
      csvInspection.suggestedDelimiter ?? profileDraft.delimiter;
    const headers =
      parseCsvSample(csvInspection.sampleText, delimiter)[0]?.map((header) =>
        header.trim(),
      ) ?? [];
    setProfileDraft((draft) =>
      applyCsvSuggestions(draft, headers, csvInspection.suggestedDelimiter ?? undefined),
    );
  }

  function changeProfileDelimiter(delimiter: string) {
    setProfileDraft((draft) => {
      const nextDraft = {
        ...draft,
        delimiter,
        delimiterConfirmed: false,
      };
      if (!csvInspection) {
        return nextDraft;
      }
      const headers =
        parseCsvSample(csvInspection.sampleText, delimiter)[0]?.map((header) =>
          header.trim(),
        ) ?? [];
      return applyCsvSuggestions(nextDraft, headers);
    });
  }

  async function beginImport() {
    if (!workspaceId || !file || !accountId) {
      setActionError(t("chooseFileAndAccount"));
      return;
    }
    if (file.size > maxCsvBytes) {
      setActionError(t("importFileTooLarge"));
      return;
    }
    setUploading(true);
    setActionError(null);
    try {
      let chosenProfile: BankImportProfile | null | undefined = selectedProfile;
      if (profileMode === "new") {
        chosenProfile = await saveProfile();
        if (!chosenProfile) {
          return;
        }
      }
      if (!chosenProfile) {
        setActionError(t("chooseProfile"));
        return;
      }
      const fingerprint = `${workspaceId}:${accountId}:${chosenProfile.id}:${file.name}:${file.size}:${file.lastModified}`;
      if (uploadIdempotency.current?.fingerprint !== fingerprint) {
        uploadIdempotency.current = {
          fingerprint,
          key: createIdempotencyKey(),
        };
      }
      const formData = new FormData();
      formData.append("account_id", accountId);
      formData.append("profile_id", chosenProfile.id);
      formData.append("file", file, file.name);
      const batch = await apiRequest<BankImportBatch>(
        `/workspaces/${workspaceId}/bank-imports`,
        {
          method: "POST",
          headers: {
            "Idempotency-Key": uploadIdempotency.current.key,
          },
          body: formData,
        },
      );
      setCurrentBatch(batch);
      setPreviewState(null);
      setPageOffset(0);
      setSelectedIds(new Set());
      setCachedRows(new Map());
      setConfirmed(false);
      setConfirmChecked(false);
      setStep(2);
      setActiveTab("assistant");
      setActionError(null);
      uploadIdempotency.current = null;
      refresh();
    } catch (error) {
      setActionError(errorMessage(error, t("importActionFailed")));
    } finally {
      setUploading(false);
    }
  }

  async function reviewRow(
    rowId: string,
    payload: {
      resolution: ImportResolution;
      operation?: ImportOperation;
      category_id?: string | null;
      counter_account_id?: string | null;
      paired_row_id?: string | null;
      matched_entry_id?: string | null;
      refund_of_id?: string | null;
    },
  ) {
    if (!workspaceId || !currentBatch) {
      return;
    }
    setActionError(null);
    try {
      await apiRequest<BankImportRow>(
        `/workspaces/${workspaceId}/bank-imports/${currentBatch.id}/rows/${rowId}`,
        { method: "PATCH", body: payload },
      );
      refresh();
    } catch (error) {
      setActionError(errorMessage(error, t("importActionFailed")));
    }
  }

  async function applyBulkCategory() {
    const category = activeCategories.find(
      (item) => item.id === bulkCategoryId,
    );
    if (!category || selectableRows.length === 0 || !workspaceId || !currentBatch) {
      return;
    }
    setBulkSaving(true);
    setActionError(null);
    const results = await Promise.allSettled(
      selectableRows.map((row) =>
        apiRequest<BankImportRow>(
          `/workspaces/${workspaceId}/bank-imports/${currentBatch.id}` +
            `/rows/${row.id}`,
          {
            method: "PATCH",
            body: {
              resolution: "create",
              operation: category.kind,
              category_id: category.id,
            },
          },
        ),
      ),
    );
    const failures = results.filter((result) => result.status === "rejected");
    if (failures.length > 0) {
      setActionError(t("bulkCategorySomeFailed").replace(
        "{count}",
        String(failures.length),
      ));
    }
    setBulkSaving(false);
    setSelectedIds(new Set());
    refresh();
  }

  async function saveRowChoice(row: BankImportRow) {
    const operation = rowOperations[row.id] ?? row.operation;
    if (!operation) {
      setActionError(t("chooseMovementType"));
      return;
    }
    const categoryId = rowCategories[row.id] ?? row.category_id ?? null;
    const pair = getRowMatches(
      preview?.matches ?? [],
      row.id,
      "transfer_row",
    )[0];
    const existing = getRowMatches(
      preview?.matches ?? [],
      row.id,
      "existing_entry",
    )[0];
    const payload: {
      resolution: ImportResolution;
      operation: ImportOperation;
      category_id: string | null;
      counter_account_id?: string | null;
      paired_row_id?: string | null;
      refund_of_id?: string | null;
    } = {
      resolution: "create",
      operation,
      category_id:
        operation === "income" || operation === "expense" ? categoryId : null,
    };
    if (operation === "transfer") {
      payload.paired_row_id = pair?.candidate_row_id ?? null;
      payload.counter_account_id = rowCounterAccounts[row.id] || null;
    }
    if (operation === "refund") {
      payload.refund_of_id = existing?.candidate_entry_id ?? null;
    }
    await reviewRow(row.id, payload);
  }

  async function confirmImport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!workspaceId || !currentBatch || selectedIds.size === 0) {
      return;
    }
    const rowIds = [...selectedIds].sort();
    const fingerprint = `${currentBatch.id}:${rowIds.join(",")}`;
    if (confirmIdempotency.current?.fingerprint !== fingerprint) {
      confirmIdempotency.current = {
        fingerprint,
        key: createIdempotencyKey(),
      };
    }
    setConfirming(true);
    setActionError(null);
    try {
      await apiRequest<{ batch_id: string; journal_entry_ids: string[] }>(
        `/workspaces/${workspaceId}/bank-imports/${currentBatch.id}/confirm`,
        {
          method: "POST",
          headers: {
            "Idempotency-Key": confirmIdempotency.current.key,
          },
          body: { row_ids: rowIds },
        },
      );
      setConfirmed(true);
      setStep(3);
      setConfirmChecked(false);
      setSelectedIds(new Set());
      confirmIdempotency.current = null;
      refresh();
    } catch (error) {
      setActionError(errorMessage(error, t("importActionFailed")));
    } finally {
      setConfirming(false);
    }
  }

  function reopenBatch(batch: BankImportBatch) {
    setCurrentBatch(batch);
    setPageOffset(0);
    setSelectedIds(new Set());
    setCachedRows(new Map());
    setConfirmed(false);
    setConfirmChecked(false);
    setStep(2);
    setActiveTab("assistant");
    setActionError(null);
  }

  async function cancelBatch(batchId: string) {
    if (!workspaceId) {
      return;
    }
    setCancelling(true);
    setActionError(null);
    try {
      const cancelled = await apiRequest<BankImportBatch>(
        `/workspaces/${workspaceId}/bank-imports/${batchId}/cancel`,
        { method: "POST" },
      );
      if (currentBatch?.id === cancelled.id) {
        setCurrentBatch(cancelled);
        setPreviewState(null);
      }
      setCancelBatchId(null);
      refresh();
    } catch (error) {
      setActionError(errorMessage(error, t("importActionFailed")));
    } finally {
      setCancelling(false);
    }
  }

  async function createRule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!workspaceId) {
      return;
    }
    setRuleSaving(true);
    setActionError(null);
    try {
      await apiRequest<BankImportRule>(
        `/workspaces/${workspaceId}/bank-import-rules`,
        {
          method: "POST",
          body: {
            ...ruleDraft,
            priority: Number(ruleDraft.priority),
            enabled: true,
          },
        },
      );
      setRuleDraft(emptyRuleDraft);
      refresh();
    } catch (error) {
      setActionError(errorMessage(error, t("importActionFailed")));
    } finally {
      setRuleSaving(false);
    }
  }

  async function toggleRule(rule: BankImportRule) {
    if (!workspaceId) {
      return;
    }
    setActionError(null);
    try {
      await apiRequest<BankImportRule>(
        `/workspaces/${workspaceId}/bank-import-rules/${rule.id}`,
        { method: "PATCH", body: { enabled: !rule.enabled } },
      );
      refresh();
    } catch (error) {
      setActionError(errorMessage(error, t("importActionFailed")));
    }
  }

  function toggleRow(rowId: string) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(rowId)) {
        next.delete(rowId);
      } else {
        next.add(rowId);
      }
      return next;
    });
  }

  function toggleVisibleRows() {
    const visibleIds = visibleSelectableRows.map((row) => row.id);
    setSelectedIds((current) => {
      const next = new Set(current);
      const allSelected = visibleIds.every((id) => next.has(id));
      visibleIds.forEach((id) => {
        if (allSelected) {
          next.delete(id);
        } else {
          next.add(id);
        }
      });
      return next;
    });
  }

  const tabs: { id: TabId; label: string }[] = [
    { id: "assistant", label: t("importAssistant") },
    { id: "profiles", label: t("importProfiles") },
    { id: "rules", label: t("importRules") },
    { id: "history", label: t("importHistory") },
  ];

  const header = (
    <PageHeader
      title={t("imports")}
      description={t("importsSubtitle")}
    />
  );

  if (!workspaceId) {
    return (
      <div className="finance-page" tabIndex={0}>
        {header}
        <section className="surface finance-empty">
          <EmptyState
            compact
            description={t("noWorkspaceSelected")}
            icon="finance"
            title={t("selectWorkspace")}
          />
        </section>
      </div>
    );
  }

  return (
    <div className="finance-page" tabIndex={0}>
      {header}
      <nav aria-label={t("importNavigation")} className="import-tabs">
        {tabs.map((tab) => (
          <button
            aria-current={activeTab === tab.id ? "page" : undefined}
            className={activeTab === tab.id ? "is-active" : ""}
            key={tab.id}
            onClick={() => {
              setActiveTab(tab.id);
              setActionError(null);
            }}
            type="button"
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {catalogError && (
        <p className="form-error finance-alert" role="alert">
          {catalogError}
        </p>
      )}
      {actionError && (
        <p className="form-error finance-alert" role="alert">
          {actionError}
        </p>
      )}
      {loadingCatalog ? (
        <section aria-live="polite" className="surface finance-empty">
          <p>{t("loadingImports")}</p>
        </section>
      ) : null}
      {catalog && activeTab === "assistant" && (
        <div className="import-workspace">
          <ol aria-label={t("importAssistant")} className="import-steps">
            {[t("uploadStep"), t("configurationStep"), t("reviewStep"), t("confirmationStep")].map(
              (label, index) => (
                <li
                  aria-current={step === index ? "step" : undefined}
                  className={step === index ? "is-active" : ""}
                  key={label}
                >
                  <span>{index + 1}</span>
                  {label}
                </li>
              ),
            )}
          </ol>

          {step === 0 && (
            <section className="surface import-panel">
              <div className="import-panel__heading">
                <div>
                  <span className="eyebrow">{t("uploadStep")}</span>
                  <h2>{t("selectCsv")}</h2>
                </div>
                <span className="import-private-note">{t("importNotPostedYet")}</span>
              </div>
              <form
                className="import-form-grid"
                onSubmit={(event) => {
                  event.preventDefault();
                  setStep(1);
                }}
              >
                <label className="accounts-form__field">
                  <span>{t("selectCsv")}</span>
                  <input
                    accept=".csv,text/csv"
                    disabled={!canEdit}
                    onChange={(event) =>
                      chooseImportFile(event.target.files?.[0] ?? null)
                    }
                    required
                    type="file"
                  />
                </label>
                <label className="accounts-form__field">
                  <span>{t("chooseAccount")}</span>
                  <select
                    disabled={!canEdit}
                    onChange={(event) => {
                      setAccountId(event.target.value);
                      uploadIdempotency.current = null;
                    }}
                    required
                    value={accountId}
                  >
                    <option value="">{t("selectAccount")}</option>
                    {financialAccounts.map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.name}
                      </option>
                    ))}
                  </select>
                </label>
                {file && (
                  <p className="import-file-summary">
                    {file.name} · {(file.size / 1024).toFixed(1)} KB
                  </p>
                )}
                {csvInspecting && (
                  <p aria-live="polite" className="import-small-note">
                    {t("loadingCsvSample")}
                  </p>
                )}
                <div className="import-actions">
                  <button
                    className="primary-button"
                    disabled={
                      !canEdit ||
                      !file ||
                      file.size > maxCsvBytes ||
                      !accountId ||
                      csvInspecting ||
                      !csvInspection
                    }
                    type="submit"
                  >
                    {t("configurationStep")}
                  </button>
                </div>
              </form>
            </section>
          )}

          {step === 1 && (
            <section className="surface import-panel">
              <div className="import-panel__heading">
                <div>
                  <span className="eyebrow">{t("configurationStep")}</span>
                  <h2>{t("chooseProfile")}</h2>
                </div>
              </div>
              {!canEdit && (
                <p className="import-private-note">{t("importReadOnly")}</p>
              )}
              <div className="import-profile-choice">
                <label className="import-choice">
                  <input
                    checked={profileMode === "saved"}
                    disabled={!canEdit}
                    name="profile-mode"
                    onChange={() => setProfileMode("saved")}
                    type="radio"
                  />
                  <span>{t("chooseProfile")}</span>
                </label>
                <label className="import-choice">
                  <input
                    checked={profileMode === "new"}
                    disabled={!canEdit}
                    name="profile-mode"
                    onChange={chooseNewProfileMode}
                    type="radio"
                  />
                  <span>{t("newImportProfile")}</span>
                </label>
              </div>
              {profileMode === "saved" ? (
                catalog.profiles.length ? (
                  <label className="accounts-form__field import-profile-select">
                    <span>{t("chooseProfile")}</span>
                    <select
                      onChange={(event) => {
                        setProfileId(event.target.value);
                        uploadIdempotency.current = null;
                      }}
                      value={profileId}
                    >
                      {catalog.profiles.map((profile) => (
                        <option key={profile.id} value={profile.id}>
                          {profile.name}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <p className="import-empty-note">{t("noImportProfiles")}</p>
                )
              ) : (
                <form
                  className="import-form-grid"
                  onSubmit={(event) => void submitProfile(event)}
                >
                  <label className="accounts-form__field">
                    <span>{t("profileName")}</span>
                    <input
                      disabled={!canEdit}
                      maxLength={120}
                      onChange={(event) =>
                        setProfileDraft((draft) => ({
                          ...draft,
                          name: event.target.value,
                        }))
                      }
                      required
                      value={profileDraft.name}
                    />
                  </label>
                  <CsvColumnMappingFields
                    canEdit={canEdit}
                    draft={profileDraft}
                    headers={csvHeaders}
                    inspection={csvInspection}
                    onChange={setProfileDraft}
                    onDelimiterChange={changeProfileDelimiter}
                  />
                  <CsvSamplePreview
                    dataRows={csvDataRows}
                    headers={csvHeaders}
                  />
                  <div className="import-actions">
                    <button
                      className="secondary-button"
                      disabled={
                        !canEdit ||
                        profileSaving ||
                        !validNewProfileMapping ||
                        csvInspecting
                      }
                      type="submit"
                    >
                      {profileSaving ? t("saving") : t("createProfile")}
                    </button>
                  </div>
                </form>
              )}
              {profileMode === "new" && (
                <p className="import-small-note">{t("profileWillBeSaved")}</p>
              )}
              {profileMode === "saved" &&
                selectedProfile &&
                csvInspection?.suggestedDelimiter &&
                selectedProfile.delimiter !== csvInspection.suggestedDelimiter && (
                  <p className="import-warning" role="status">
                    {t("savedProfileDelimiterMismatch")
                      .replace(
                        "{suggested}",
                        describeDelimiter(csvInspection.suggestedDelimiter, t),
                      )
                      .replace(
                        "{saved}",
                        describeDelimiter(selectedProfile.delimiter, t),
                      )}
                  </p>
                )}
              {profileMode === "saved" && csvInspection && (
                <CsvSamplePreview
                  dataRows={csvDataRows}
                  headers={csvHeaders}
                />
              )}
              <div className="import-actions import-actions--split">
                <button
                  className="text-button"
                  onClick={() => setStep(0)}
                  type="button"
                >
                  {t("previous")}
                </button>
                <button
                  className="primary-button"
                  disabled={
                    !canEdit ||
                    uploading ||
                    !file ||
                    csvInspecting ||
                    !accountId ||
                    (profileMode === "saved" && !selectedProfile) ||
                    (profileMode === "new" && !validNewProfileMapping)
                  }
                  onClick={() => void beginImport()}
                  type="button"
                >
                  {uploading ? t("uploadingCsv") : t("startPreview")}
                </button>
              </div>
            </section>
          )}

          {step === 2 && currentBatch && isPendingBatch && (
            <section className="surface import-panel">
              <div className="import-panel__heading import-panel__heading--review">
                <div>
                  <span className="eyebrow">{t("reviewStep")}</span>
                  <h2>{preview?.filename ?? t("selectCsv")}</h2>
                  <p>
                    {preview?.total_rows ?? 0} {t("importRows")} ·{" "}
                    {t("importNotPostedYet")}
                  </p>
                </div>
                <div className="import-actions">
                  <button
                    className="secondary-button"
                    disabled={!canEdit || selectedCount === 0}
                    onClick={() => setStep(3)}
                    type="button"
                  >
                    {t("reviewSelection")} ({selectedCount})
                  </button>
                  <button
                    className="text-button"
                    onClick={() => setActiveTab("history")}
                    type="button"
                  >
                    {t("importHistory")}
                  </button>
                </div>
              </div>
              {catalog.profiles.find((item) => item.id === currentBatch.profile_id) && (
                <p className="import-small-note">
                  {t("chooseProfile")}:{" "}
                  {
                    catalog.profiles.find(
                      (item) => item.id === currentBatch.profile_id,
                    )?.name
                  }
                </p>
              )}
              <div className="import-bulk-bar">
                <label className="accounts-form__field">
                  <span>{t("selectRows")}</span>
                  <span className="import-check-label">
                    <input
                      checked={
                        visibleSelectableRows.length > 0 &&
                        visibleSelectableRows.every((row) =>
                          selectedIds.has(row.id),
                        )
                      }
                      onChange={toggleVisibleRows}
                      type="checkbox"
                    />
                    {t("selectAllVisible")}
                  </span>
                </label>
                <label className="accounts-form__field">
                  <span>{t("bulkCategory")}</span>
                  <select
                    disabled={!canEdit}
                    onChange={(event) => setBulkCategoryId(event.target.value)}
                    value={bulkCategoryId}
                  >
                    <option value="">{t("noCategoryOption")}</option>
                    {selectedCategories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name} · {t(category.kind)}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  className="secondary-button"
                  disabled={
                    !canEdit ||
                    bulkSaving ||
                    !bulkCategoryId ||
                    selectableRows.length === 0
                  }
                  onClick={() => void applyBulkCategory()}
                  type="button"
                >
                  {bulkSaving ? t("saving") : t("applyCategory")} (
                  {selectedCount})
                </button>
              </div>
              {previewLoading && (
                <p aria-live="polite" className="import-small-note">
                  {t("loadingImports")}
                </p>
              )}
              {preview && (
                <div className="import-table-scroll">
                  <table className="import-table">
                    <thead>
                      <tr>
                        <th>{t("selectRows")}</th>
                        <th>{t("date")}</th>
                        <th>{t("description")}</th>
                        <th>{t("amount")}</th>
                        <th>{t("movementType")}</th>
                        <th>{t("category")}</th>
                        <th>{t("validationStatus")}</th>
                        <th>{t("possibleDuplicates")}</th>
                        <th>{t("possibleTransfers")}</th>
                        <th>{t("manualReview")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.rows.map((row) => {
                        const operation =
                          rowOperations[row.id] ?? row.operation ?? null;
                        const eligibleRowCategories =
                          activeCategoriesForRow(operation);
                        const existingMatches = getRowMatches(
                          preview.matches,
                          row.id,
                          "existing_entry",
                        );
                        const duplicateMatches = getRowMatches(
                          preview.matches,
                          row.id,
                          "duplicate_row",
                        );
                        const transferMatches = getRowMatches(
                          preview.matches,
                          row.id,
                          "transfer_row",
                        );
                        const counterAccounts = financialAccounts.filter(
                          (account) => account.id !== currentBatch.account_id,
                        );
                        const selectable = isSelectableImportRow(row);
                        return (
                          <tr key={row.id}>
                            <td>
                              <input
                                aria-label={`${t("selectRows")} ${row.source_row_number}`}
                                checked={selectedIds.has(row.id)}
                                disabled={!canEdit || !selectable}
                                onChange={() => toggleRow(row.id)}
                                type="checkbox"
                              />
                            </td>
                            <td>{localDate(row.effective_date, locale)}</td>
                            <td className="import-description">
                              <span>{row.description || "—"}</span>
                              <small>
                                {t("sourceRow")} {row.source_row_number}
                              </small>
                              {row.issues.length > 0 && (
                                <small className="import-issue">
                                  {row.issues.join(", ")}
                                </small>
                              )}
                            </td>
                            <td className="import-amount">
                              {row.amount
                                ? formatImportedAmount(row.amount, locale)
                                : "—"}
                            </td>
                            <td>
                              <select
                                aria-label={`${t("movementType")} ${row.source_row_number}`}
                                disabled={!canEdit || !selectable}
                                onChange={(event) => {
                                  const value = event.target.value as
                                    | ImportOperation
                                    | "";
                                  const previousCategoryId =
                                    rowCategories[row.id] ?? row.category_id;
                                  const previousCategory = activeCategories.find(
                                    (category) =>
                                      category.id === previousCategoryId,
                                  );
                                  setRowOperations((current) => {
                                    const next = { ...current };
                                    if (value) {
                                      next[row.id] = value;
                                    } else {
                                      delete next[row.id];
                                    }
                                    return next;
                                  });
                                  if (
                                    (value === "income" &&
                                      previousCategory?.kind !== "income") ||
                                    (value === "expense" &&
                                      previousCategory?.kind !== "expense") ||
                                    (value !== "income" && value !== "expense")
                                  ) {
                                    setRowCategories((current) => {
                                      const next = { ...current };
                                      delete next[row.id];
                                      return next;
                                    });
                                  }
                                }}
                                value={operation ?? ""}
                              >
                                <option value="">{t("manualReview")}</option>
                                <option value="income">{t("income")}</option>
                                <option value="expense">{t("expense")}</option>
                                <option value="transfer">{t("transfer")}</option>
                                <option value="refund">{t("refund")}</option>
                              </select>
                            </td>
                            <td>
                              <select
                                aria-label={`${t("category")} ${row.source_row_number}`}
                                disabled={
                                  !canEdit ||
                                  !selectable ||
                                  !operation ||
                                  !["income", "expense"].includes(operation)
                                }
                                onChange={(event) =>
                                  setRowCategories((current) => ({
                                    ...current,
                                    [row.id]: event.target.value,
                                  }))
                                }
                                value={
                                  rowCategories[row.id] ?? row.category_id ?? ""
                                }
                              >
                                <option value="">{t("noCategoryOption")}</option>
                                {eligibleRowCategories.map((category) => (
                                  <option key={category.id} value={category.id}>
                                    {category.name}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td>
                              <span
                                className={`import-status import-status--${row.status}`}
                              >
                                {localizeStatus(row.status, t)}
                              </span>
                            </td>
                            <td>
                              {hasDuplicateWarning(preview.matches, row.id) ? (
                                <div className="import-match-actions">
                                  <span className="import-warning">
                                    {duplicateMatches.length}{" "}
                                    {t("matchesFound")}
                                  </span>
                                  {canEdit && selectable && (
                                    <button
                                      className="text-button"
                                      onClick={() =>
                                        void reviewRow(row.id, {
                                          resolution: "exclude",
                                        })
                                      }
                                      type="button"
                                    >
                                      {t("excludeRow")}
                                    </button>
                                  )}
                                </div>
                              ) : (
                                <span className="import-muted">
                                  {t("noMatchesFound")}
                                </span>
                              )}
                            </td>
                            <td>
                              {hasTransferSuggestion(preview.matches, row.id) ? (
                                <div className="import-match-actions">
                                  <span className="import-warning">
                                    {transferMatches.length}{" "}
                                    {t("matchesFound")}
                                  </span>
                                  {canEdit &&
                                    selectable &&
                                    transferMatches.map((match) => (
                                      <button
                                        className="text-button"
                                        key={match.id}
                                        onClick={() =>
                                          void reviewRow(row.id, {
                                            resolution: "create",
                                            operation: "transfer",
                                            paired_row_id:
                                              match.candidate_row_id,
                                          })
                                        }
                                        type="button"
                                      >
                                        {t("pairTransfer")}
                                      </button>
                                    ))}
                                </div>
                              ) : (
                                <span className="import-muted">
                                  {t("noMatchesFound")}
                                </span>
                              )}
                            </td>
                            <td className="import-review-actions">
                              {operation === "transfer" && (
                                <label className="import-inline-field">
                                  <span>{t("toAccount")}</span>
                                  <select
                                    aria-label={`${t("toAccount")} ${row.source_row_number}`}
                                    disabled={!canEdit}
                                    onChange={(event) =>
                                      setRowCounterAccounts((current) => ({
                                        ...current,
                                        [row.id]: event.target.value,
                                      }))
                                    }
                                    value={rowCounterAccounts[row.id] ?? ""}
                                  >
                                    <option value="">{t("selectAccount")}</option>
                                    {counterAccounts.map((account) => (
                                      <option key={account.id} value={account.id}>
                                        {account.name}
                                      </option>
                                    ))}
                                  </select>
                                </label>
                              )}
                              {operation === "refund" && (
                                <span className="import-muted">
                                  {existingMatches.length
                                    ? t("chooseExistingMatch")
                                    : t("noMatchesFound")}
                                </span>
                              )}
                              {canEdit && selectable && (
                                <button
                                  className="text-button"
                                  disabled={
                                    !operation ||
                                    (operation === "transfer" &&
                                      !rowCounterAccounts[row.id] &&
                                      !transferMatches.length) ||
                                    (operation === "refund" &&
                                      !existingMatches.length)
                                  }
                                  onClick={() => void saveRowChoice(row)}
                                  type="button"
                                >
                                  {t("saveRow")}
                                </button>
                              )}
                              {canEdit && selectable && (
                                <div className="import-match-actions">
                                  {existingMatches.map((match) => (
                                    <button
                                      className="text-button"
                                      key={match.id}
                                      onClick={() =>
                                        void reviewRow(row.id, {
                                          resolution: "link_existing",
                                          operation:
                                            rowOperations[row.id] ??
                                            row.operation ??
                                            undefined,
                                          matched_entry_id:
                                            match.candidate_entry_id,
                                        })
                                      }
                                      type="button"
                                    >
                                      {t("reconcile")}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              {preview && preview.total_rows === 0 && (
                <p className="import-empty-note">{t("noImportRows")}</p>
              )}
              <div aria-label={t("entriesPagination")} className="import-pagination">
                <button
                  className="text-button"
                  disabled={pageOffset === 0 || previewLoading}
                  onClick={() =>
                    setPageOffset((offset) => Math.max(0, offset - pageSize))
                  }
                  type="button"
                >
                  {t("previous")}
                </button>
                <span>{pageLabel}</span>
                <button
                  className="text-button"
                  disabled={
                    !preview || pageOffset + pageSize >= preview.total_rows
                  }
                  onClick={() => setPageOffset((offset) => offset + pageSize)}
                  type="button"
                >
                  {t("next")}
                </button>
              </div>
            </section>
          )}

          {step === 3 && currentBatch && !confirmed && (
            <section className="surface import-panel import-confirm-panel">
              <div className="import-panel__heading">
                <div>
                  <span className="eyebrow">{t("confirmationStep")}</span>
                  <h2>{t("confirmImportTitle")}</h2>
                  <p>{t("confirmImportDescription")}</p>
                </div>
                <span className="import-confirm-count">
                  {selectedCount} {t("selectedRows")}
                </span>
              </div>
              <ul className="import-confirm-list">
                {selectableRows.map((row) => (
                  <li key={row.id}>
                    <span>{row.description}</span>
                    <span>
                      {row.amount
                        ? formatImportedAmount(row.amount, locale)
                        : "—"}
                    </span>
                    <span>{t(rowOperations[row.id] ?? row.operation ?? "pending")}</span>
                  </li>
                ))}
              </ul>
              <form onSubmit={(event) => void confirmImport(event)}>
                <label className="import-confirm-consent">
                  <input
                    checked={confirmChecked}
                    disabled={!canEdit || selectedCount === 0}
                    onChange={(event) => setConfirmChecked(event.target.checked)}
                    required
                    type="checkbox"
                  />
                  <span>{t("explicitConfirmation")}</span>
                </label>
                <div className="import-actions import-actions--split">
                  <button
                    className="text-button"
                    onClick={() => setStep(2)}
                    type="button"
                  >
                    {t("reviewStep")}
                  </button>
                  <button
                    className="primary-button"
                    disabled={
                      !canEdit || !confirmChecked || selectedCount === 0 || confirming
                    }
                    type="submit"
                  >
                    {confirming ? t("confirmingImport") : t("confirmSelected")}
                  </button>
                </div>
              </form>
            </section>
          )}

          {step === 3 && confirmed && (
            <section className="surface import-panel import-success" role="status">
              <span className="import-success__mark" aria-hidden="true">
                ✓
              </span>
              <h2>{t("importConfirmed")}</h2>
              <p>{t("importLedgerRefresh")}</p>
              <button
                className="primary-button"
                onClick={() => {
                  setCurrentBatch(null);
                  setPreviewState(null);
                  setStep(0);
                  setFile(null);
                  setActiveTab("history");
                  refresh();
                }}
                type="button"
              >
                {t("importHistory")}
              </button>
            </section>
          )}

          {currentBatch &&
            !isPendingBatch &&
            !confirmed && (
              <section className="surface import-panel">
                <p>{t("batchUnavailable")}</p>
                <button
                  className="secondary-button"
                  onClick={() => {
                    setCurrentBatch(null);
                    setStep(0);
                  }}
                  type="button"
                >
                  {t("startPreview")}
                </button>
              </section>
            )}
        </div>
      )}

      {catalog && activeTab === "profiles" && (
        <div className="import-management-grid">
          <section className="surface import-panel">
            <div className="import-panel__heading">
              <div>
                <span className="eyebrow">{t("importProfiles")}</span>
                <h2>{t("newImportProfile")}</h2>
              </div>
            </div>
            {!canEdit && <p className="import-private-note">{t("importReadOnly")}</p>}
            <ProfileForm
              canEdit={canEdit}
              draft={profileDraft}
              onChange={setProfileDraft}
              onSubmit={(event) => void submitProfile(event)}
              saving={profileSaving}
              submitLabel={t("createProfile")}
            />
          </section>
          <section className="surface import-panel">
            <div className="import-panel__heading">
              <div>
                <span className="eyebrow">{t("importProfiles")}</span>
                <h2>{t("chooseProfile")}</h2>
              </div>
              <span className="import-count">{catalog.profiles.length}</span>
            </div>
            {catalog.profiles.length ? (
              <ul className="import-profile-list">
                {catalog.profiles.map((profile) => (
                  <li key={profile.id}>
                    <div>
                      <strong>{profile.name}</strong>
                      <span>
                        {profile.date_column} · {profile.description_column} ·{" "}
                        {profile.amount_column ??
                          `${profile.debit_column} / ${profile.credit_column}`}
                      </span>
                    </div>
                    <button
                      className="text-button"
                      onClick={() => {
                        setProfileId(profile.id);
                        setProfileMode("saved");
                        setActiveTab("assistant");
                        setStep(0);
                      }}
                      type="button"
                    >
                      {t("chooseProfile")}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="import-empty-note">{t("noImportProfiles")}</p>
            )}
          </section>
        </div>
      )}

      {catalog && activeTab === "rules" && (
        <div className="import-management-grid">
          <section className="surface import-panel">
            <div className="import-panel__heading">
              <div>
                <span className="eyebrow">{t("importRules")}</span>
                <h2>{t("createRule")}</h2>
              </div>
            </div>
            {!canEdit && <p className="import-private-note">{t("importReadOnly")}</p>}
            <form className="import-form-grid" onSubmit={(event) => void createRule(event)}>
              <label className="accounts-form__field">
                <span>{t("ruleName")}</span>
                <input
                  disabled={!canEdit}
                  maxLength={120}
                  onChange={(event) =>
                    setRuleDraft((draft) => ({
                      ...draft,
                      name: event.target.value,
                    }))
                  }
                  required
                  value={ruleDraft.name}
                />
              </label>
              <label className="accounts-form__field">
                <span>{t("matchValue")}</span>
                <input
                  disabled={!canEdit}
                  maxLength={255}
                  onChange={(event) =>
                    setRuleDraft((draft) => ({
                      ...draft,
                      match_value: event.target.value,
                    }))
                  }
                  required
                  value={ruleDraft.match_value}
                />
              </label>
              <label className="accounts-form__field">
                <span>{t("matchMode")}</span>
                <select
                  disabled={!canEdit}
                  onChange={(event) =>
                    setRuleDraft((draft) => ({
                      ...draft,
                      match_mode: event.target.value as RuleDraft["match_mode"],
                    }))
                  }
                  value={ruleDraft.match_mode}
                >
                  <option value="contains">{t("containsMatch")}</option>
                  <option value="prefix">{t("prefixMatch")}</option>
                  <option value="exact">{t("exactMatch")}</option>
                </select>
              </label>
              <label className="accounts-form__field">
                <span>{t("ruleOperation")}</span>
                <select
                  disabled={!canEdit}
                  onChange={(event) => {
                    const operation = event.target.value as RuleDraft["operation"];
                    setRuleDraft((draft) => ({
                      ...draft,
                      operation,
                      category_id: "",
                    }));
                  }}
                  value={ruleDraft.operation}
                >
                  <option value="income">{t("income")}</option>
                  <option value="expense">{t("expense")}</option>
                </select>
              </label>
              <label className="accounts-form__field">
                <span>{t("ruleCategory")}</span>
                <select
                  disabled={!canEdit}
                  onChange={(event) =>
                    setRuleDraft((draft) => ({
                      ...draft,
                      category_id: event.target.value,
                    }))
                  }
                  required
                  value={ruleDraft.category_id}
                >
                  <option value="">{t("noCategoryOption")}</option>
                  {activeCategories
                    .filter((category) => category.kind === ruleDraft.operation)
                    .map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                </select>
              </label>
              <label className="accounts-form__field">
                <span>{t("priority")}</span>
                <input
                  disabled={!canEdit}
                  max={32767}
                  min={-32768}
                  onChange={(event) =>
                    setRuleDraft((draft) => ({
                      ...draft,
                      priority: Number(event.target.value),
                    }))
                  }
                  type="number"
                  value={ruleDraft.priority}
                />
              </label>
              <div className="import-actions">
                <button
                  className="primary-button"
                  disabled={!canEdit || ruleSaving}
                  type="submit"
                >
                  {ruleSaving ? t("saving") : t("saveRule")}
                </button>
              </div>
            </form>
          </section>
          <section className="surface import-panel">
            <div className="import-panel__heading">
              <div>
                <span className="eyebrow">{t("importRules")}</span>
                <h2>{t("importRules")}</h2>
              </div>
              <span className="import-count">{catalog.rules.length}</span>
            </div>
            {catalog.rules.length ? (
              <ul className="import-profile-list">
                {catalog.rules.map((rule) => (
                  <li key={rule.id}>
                    <div>
                      <strong>{rule.name}</strong>
                      <span>
                        {t(rule.operation)} · {rule.match_mode}: {rule.match_value}
                      </span>
                      <span>
                        {t("ruleCategory")}:{" "}
                        {allCategories.find(
                          (category) => category.id === rule.category_id,
                        )?.name ?? "—"}
                      </span>
                    </div>
                    <button
                      aria-pressed={rule.enabled}
                      className={`import-toggle ${rule.enabled ? "is-enabled" : ""}`}
                      disabled={!canEdit}
                      onClick={() => void toggleRule(rule)}
                      type="button"
                    >
                      {rule.enabled ? t("enabled") : t("disabled")}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="import-empty-note">{t("noRules")}</p>
            )}
          </section>
        </div>
      )}

      {catalog && activeTab === "history" && (
        <section className="surface import-panel">
          <div className="import-panel__heading">
            <div>
              <span className="eyebrow">{t("importHistory")}</span>
              <h2>{t("importHistory")}</h2>
              <p>{catalog.historyTotal} {t("importBatches")}</p>
            </div>
            <button
              className="primary-button"
              onClick={() => {
                setActiveTab("assistant");
                setStep(0);
                setCurrentBatch(null);
                setFile(null);
              }}
              type="button"
            >
              {t("startPreview")}
            </button>
          </div>
          {pendingHistory.length > 0 && (
            <div className="import-pending-banner" role="status">
              <strong>{t("pendingImportsTitle")}</strong>
              <span>
                {pendingHistory.length} · {t("noImportHistoryDescription")}
              </span>
            </div>
          )}
          {catalog.history.length ? (
            <div className="import-table-scroll">
              <table className="import-history-table">
                <thead>
                  <tr>
                    <th>{t("importFilename")}</th>
                    <th>{t("chooseAccount")}</th>
                    <th>{t("importRows")}</th>
                    <th>{t("validationStatus")}</th>
                    <th>{t("date")}</th>
                    <th>{t("manualReview")}</th>
                  </tr>
                </thead>
                <tbody>
                  {catalog.history.map((item) => {
                    const pending =
                      item.status === "preview" ||
                      item.status === "partially_confirmed";
                    const account = catalog.accounts.find(
                      (record) => record.id === item.account_id,
                    );
                    return (
                      <tr key={item.id}>
                        <td>{item.filename}</td>
                        <td>{account?.name ?? "—"}</td>
                        <td>{item.total_rows}</td>
                        <td>
                          <span
                            className={`import-status import-status--${item.status}`}
                          >
                            {localizeStatus(item.status, t)}
                          </span>
                        </td>
                        <td>
                          {new Intl.DateTimeFormat(
                            locale === "es" ? "es-ES" : "en-US",
                            { dateStyle: "medium" },
                          ).format(new Date(item.created_at))}
                        </td>
                        <td className="import-review-actions">
                          {pending && (
                            <>
                              <button
                                className="text-button"
                                onClick={() => reopenBatch(item)}
                                type="button"
                              >
                                {t("continueImport")}
                              </button>
                              {canEdit && (
                                <button
                                  className="text-button import-danger"
                                  onClick={() => setCancelBatchId(item.id)}
                                  type="button"
                                >
                                  {t("cancelImport")}
                                </button>
                              )}
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="import-history-empty">
              <EmptyState
                compact
                description={t("noImportHistoryDescription")}
                icon="finance"
                title={t("noImportHistory")}
              />
            </div>
          )}
        </section>
      )}

      {cancelBatchId && (
        <div aria-labelledby="cancel-import-title" className="import-confirm-overlay">
          <section aria-modal="true" className="surface import-cancel-dialog" role="dialog">
            <h2 id="cancel-import-title">{t("cancelImport")}</h2>
            <p>{t("cancelImportConfirm")}</p>
            <div className="import-actions import-actions--split">
              <button
                className="text-button"
                disabled={cancelling}
                onClick={() => setCancelBatchId(null)}
                type="button"
              >
                {t("keepImport")}
              </button>
              <button
                className="primary-button import-danger-button"
                disabled={cancelling}
                onClick={() => void cancelBatch(cancelBatchId)}
                type="button"
              >
                {cancelling ? t("saving") : t("confirmCancellation")}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function ProfileForm({
  canEdit,
  draft,
  onChange,
  onSubmit,
  saving,
  submitLabel,
}: {
  canEdit: boolean;
  draft: ImportProfileDraft;
  onChange: (draft: ImportProfileDraft) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  saving: boolean;
  submitLabel: string;
}) {
  const { t } = useI18n();
  const [inspection, setInspection] = useState<CsvInspection | null>(null);
  const [sampleReading, setSampleReading] = useState(false);
  const [sampleError, setSampleError] = useState<string | null>(null);
  const sampleRequest = useRef(0);
  const sampleDelimiter =
    draft.delimiter || inspection?.suggestedDelimiter || ",";
  const sampleRows = inspection
    ? parseCsvSample(inspection.sampleText, sampleDelimiter)
    : [];
  const headers = (sampleRows[0] ?? []).map((header) => header.trim());

  function chooseSampleFile(file: File | null) {
    const requestId = sampleRequest.current + 1;
    sampleRequest.current = requestId;
    setInspection(null);
    setSampleError(null);
    setSampleReading(Boolean(file));
    onChange({ ...draft, delimiterConfirmed: false });
    if (!file) {
      return;
    }
    if (file.size > maxCsvBytes) {
      setSampleReading(false);
      setSampleError(t("csvSampleTooLarge"));
      return;
    }
    void file
      .text()
      .then((contents) => {
        if (sampleRequest.current !== requestId) {
          return;
        }
        const nextInspection = inspectCsvText(contents);
        const delimiter =
          nextInspection.suggestedDelimiter ?? draft.delimiter;
        const nextHeaders =
          parseCsvSample(nextInspection.sampleText, delimiter)[0]?.map(
            (header) => header.trim(),
          ) ?? [];
        setInspection(nextInspection);
        onChange(
          applyCsvSuggestions(
            { ...draft, delimiterConfirmed: false },
            nextHeaders,
            nextInspection.suggestedDelimiter ?? undefined,
          ),
        );
      })
      .catch(() => {
        if (sampleRequest.current === requestId) {
          setSampleError(t("csvSampleReadFailed"));
        }
      })
      .finally(() => {
        if (sampleRequest.current === requestId) {
          setSampleReading(false);
        }
      });
  }

  function changeDelimiter(delimiter: string) {
    const nextHeaders =
      inspection
        ? parseCsvSample(inspection.sampleText, delimiter)[0]?.map((header) =>
            header.trim(),
          ) ?? []
        : headers;
    onChange(
      applyCsvSuggestions(
        { ...draft, delimiter, delimiterConfirmed: false },
        nextHeaders,
      ),
    );
  }

  return (
    <form className="import-form-grid" onSubmit={onSubmit}>
      <label className="accounts-form__field">
        <span>{t("profileName")}</span>
        <input
          maxLength={120}
          onChange={(event) => onChange({ ...draft, name: event.target.value })}
          required
          value={draft.name}
        />
      </label>
      <label className="accounts-form__field">
        <span>{t("csvSampleFile")}</span>
        <input
          accept=".csv,text/csv"
          disabled={!canEdit || sampleReading}
          onChange={(event) =>
            chooseSampleFile(event.target.files?.[0] ?? null)
          }
          required
          type="file"
        />
      </label>
      {sampleReading && (
        <p aria-live="polite" className="import-small-note">
          {t("loadingCsvSample")}
        </p>
      )}
      {sampleError && (
        <p className="form-error" role="alert">
          {sampleError}
        </p>
      )}
      <CsvColumnMappingFields
        canEdit={canEdit}
        draft={draft}
        headers={headers}
        inspection={inspection}
        onChange={onChange}
        onDelimiterChange={changeDelimiter}
      />
      <CsvSamplePreview dataRows={sampleRows.slice(1, 6)} headers={headers} />
      <div className="import-actions">
        <button
          className="primary-button"
          disabled={
            !canEdit ||
            saving ||
            sampleReading ||
            !headers.length ||
            !hasValidProfileMapping(draft, headers)
          }
          type="submit"
        >
          {saving ? t("saving") : submitLabel}
        </button>
      </div>
    </form>
  );
}

function hasValidProfileMapping(
  draft: ImportProfileDraft,
  headers: string[],
): boolean {
  return (
    headers.includes(draft.date_column) &&
    headers.includes(draft.description_column) &&
    (draft.separateAmounts
      ? headers.includes(draft.debit_column) &&
        headers.includes(draft.credit_column)
      : headers.includes(draft.amount_column)) &&
    draft.delimiterConfirmed
  );
}

function CsvColumnMappingFields({
  canEdit,
  draft,
  headers,
  inspection,
  onChange,
  onDelimiterChange,
}: {
  canEdit: boolean;
  draft: ImportProfileDraft;
  headers: string[];
  inspection: CsvInspection | null;
  onChange: (draft: ImportProfileDraft) => void;
  onDelimiterChange: (delimiter: string) => void;
}) {
  const { t } = useI18n();
  const dateFormats: { value: string; label: TranslationKey }[] = [
    { value: "%Y-%m-%d", label: "dateFormatYearMonthDay" },
    { value: "%d/%m/%Y", label: "dateFormatDayMonthYearSlash" },
    { value: "%m/%d/%Y", label: "dateFormatMonthDayYearSlash" },
    { value: "%d-%m-%Y", label: "dateFormatDayMonthYearDash" },
    { value: "%Y/%m/%d", label: "dateFormatYearMonthDaySlash" },
  ];
  const delimiterOptions: {
    value: string;
    label: TranslationKey;
  }[] = [
    { value: ",", label: "commaDelimiter" },
    { value: ";", label: "semicolonDelimiter" },
    { value: "\t", label: "tabDelimiter" },
    { value: "|", label: "pipeDelimiter" },
  ];
  const renderColumnOptions = () => (
    <>
      <option value="">{t("chooseColumn")}</option>
      {headers.map((header, index) => (
        <option key={`${header}-${index}`} value={header}>
          {header || `(${t("csvNoHeaders")})`}
        </option>
      ))}
    </>
  );
  const updateColumn = (
    key:
      | "date_column"
      | "description_column"
      | "external_id_column"
      | "amount_column"
      | "debit_column"
      | "credit_column",
    value: string,
  ) => onChange({ ...draft, [key]: value });

  return (
    <div className="import-csv-settings">
      <div className="import-form-grid">
        <label className="accounts-form__field">
          <span>{t("dateColumn")}</span>
          <select
            disabled={!canEdit}
            onChange={(event) => updateColumn("date_column", event.target.value)}
            required
            value={draft.date_column}
          >
            {renderColumnOptions()}
          </select>
        </label>
        <label className="accounts-form__field">
          <span>{t("descriptionColumn")}</span>
          <select
            disabled={!canEdit}
            onChange={(event) =>
              updateColumn("description_column", event.target.value)
            }
            required
            value={draft.description_column}
          >
            {renderColumnOptions()}
          </select>
        </label>
        <label className="accounts-form__field">
          <span>{t("externalIdColumn")}</span>
          <select
            disabled={!canEdit}
            onChange={(event) =>
              updateColumn("external_id_column", event.target.value)
            }
            value={draft.external_id_column}
          >
            {renderColumnOptions()}
          </select>
        </label>
        <label className="import-choice import-choice--toggle">
          <input
            checked={draft.separateAmounts}
            disabled={!canEdit}
            onChange={(event) =>
              onChange({
                ...draft,
                separateAmounts: event.target.checked,
                amount_column: "",
                debit_column: "",
                credit_column: "",
              })
            }
            type="checkbox"
          />
          <span>{t("debitAndCredit")}</span>
        </label>
        {draft.separateAmounts ? (
          <>
            <label className="accounts-form__field">
              <span>{t("debitColumn")}</span>
              <select
                disabled={!canEdit}
                onChange={(event) =>
                  updateColumn("debit_column", event.target.value)
                }
                required
                value={draft.debit_column}
              >
                {renderColumnOptions()}
              </select>
            </label>
            <label className="accounts-form__field">
              <span>{t("creditColumn")}</span>
              <select
                disabled={!canEdit}
                onChange={(event) =>
                  updateColumn("credit_column", event.target.value)
                }
                required
                value={draft.credit_column}
              >
                {renderColumnOptions()}
              </select>
            </label>
          </>
        ) : (
          <label className="accounts-form__field">
            <span>{t("amountColumn")}</span>
            <select
              disabled={!canEdit}
              onChange={(event) =>
                updateColumn("amount_column", event.target.value)
              }
              required
              value={draft.amount_column}
            >
              {renderColumnOptions()}
            </select>
          </label>
        )}
        <label className="accounts-form__field">
          <span>{t("dateFormat")}</span>
          <select
            disabled={!canEdit}
            onChange={(event) =>
              onChange({ ...draft, date_format: event.target.value })
            }
            required
            value={draft.date_format}
          >
            {dateFormats.map((format) => (
              <option key={format.value} value={format.value}>
                {t(format.label)}
              </option>
            ))}
          </select>
        </label>
        <label className="accounts-form__field">
          <span>{t("csvDelimiter")}</span>
          <select
            disabled={!canEdit}
            onChange={(event) => onDelimiterChange(event.target.value)}
            required
            value={draft.delimiter}
          >
            {delimiterOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {t(option.label)} (
                {option.value === "\t" ? "TAB" : option.value})
              </option>
            ))}
          </select>
          <small className="import-small-note">
            {inspection?.suggestedDelimiter
              ? t("csvDelimiterSuggested").replace(
                  "{delimiter}",
                  describeDelimiter(inspection.suggestedDelimiter, t),
                )
              : t("csvDelimiterUnclear")}
          </small>
        </label>
        <label className="import-check-label import-delimiter-confirm">
          <input
              checked={draft.delimiterConfirmed}
              disabled={!canEdit}
              onChange={(event) =>
                onChange({
                  ...draft,
                  delimiterConfirmed: event.target.checked,
                })
              }
              type="checkbox"
          />
          <span>{t("confirmCsvDelimiter")}</span>
        </label>
      </div>
      <details className="import-advanced">
        <summary>{t("advancedCsvSettings")}</summary>
        <div className="import-form-grid">
          <label className="accounts-form__field">
            <span>{t("decimalSeparator")}</span>
            <input
              disabled={!canEdit}
              maxLength={1}
              onChange={(event) =>
                onChange({ ...draft, decimal_separator: event.target.value })
              }
              required
              value={draft.decimal_separator}
            />
          </label>
          <label className="accounts-form__field">
            <span>{t("groupSeparator")}</span>
            <input
              disabled={!canEdit}
              maxLength={1}
              onChange={(event) =>
                onChange({ ...draft, group_separator: event.target.value })
              }
              value={draft.group_separator}
            />
          </label>
        </div>
      </details>
    </div>
  );
}

function CsvSamplePreview({
  dataRows,
  headers,
}: {
  dataRows: string[][];
  headers: string[];
}) {
  const { t } = useI18n();
  return (
    <section aria-label={t("csvPreview")} className="import-csv-preview">
      <div className="import-csv-preview__heading">
        <h3>{t("csvPreview")}</h3>
        <span>{dataRows.length} / 5</span>
      </div>
      {headers.length === 0 ? (
        <p className="import-empty-note" role="status">
          {t("csvNoHeaders")}
        </p>
      ) : (
        <div className="import-table-scroll">
          <table className="import-csv-sample-table">
            <thead>
              <tr>
                {headers.map((header, index) => (
                  <th key={`${header}-${index}`}>{header}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {dataRows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {headers.map((header, index) => (
                    <td key={`${header}-${index}`}>{row[index] ?? ""}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
