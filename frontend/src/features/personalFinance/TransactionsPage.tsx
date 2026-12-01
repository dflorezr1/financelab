import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";

import { apiRequest } from "../auth/apiClient.ts";
import { useAuth } from "../auth/useAuth.ts";
import { EmptyState } from "../../shared/EmptyState.tsx";
import { PageHeader } from "../../shared/PageHeader.tsx";
import { useI18n } from "../../shared/useI18n.ts";
import {
  canManageAccounts,
  formatExactMoney,
  type AccountRecord,
} from "./accountPresentation.ts";
import {
  buildEntriesQuery,
  type EntryType,
} from "./transactionsPresentation.ts";
import { usePersonalFinanceRefresh } from "./personalFinanceRefresh.ts";

type TransactionKind = "income" | "expense" | "transfer";

type CategoryRecord = {
  id: string;
  workspace_id: string;
  name: string;
  kind: "income" | "expense";
  archived: boolean;
  created_at: string;
  updated_at: string;
};

type PostingRecord = {
  id: string;
  account_id: string;
  account_type: AccountRecord["account_type"];
  category_id: string | null;
  currency_id: string;
  amount: string;
};

type JournalEntryRecord = {
  id: string;
  workspace_id: string;
  effective_date: string;
  description: string;
  postings: PostingRecord[];
  reversal_of_id: string | null;
  has_reversal: boolean;
  opening_account_id: string | null;
  idempotency_key: string;
  created_at: string;
};

type AccountSummary = {
  workspace_id: string;
  currency_code: string;
  currency_minor_unit: number;
  assets: string;
  liabilities: string;
  net_worth: string;
  balances: { account_id: string; balance: string; has_opening_balance: boolean }[];
};

type LoadedData = {
  key: string;
  accounts: AccountRecord[];
  categories: CategoryRecord[];
  entries: JournalEntryRecord[];
  summary: AccountSummary;
};

const pageSize = 25;

function localDate(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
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

export function TransactionsPage() {
  const { activeWorkspaceId, workspaces } = useAuth();
  const activeWorkspace = workspaces.find(
    (workspace) => workspace.id === activeWorkspaceId,
  );
  return (
    <TransactionsWorkspace
      canEdit={canManageAccounts(activeWorkspace?.role ?? null)}
      key={activeWorkspaceId ?? "no-workspace"}
      workspaceId={activeWorkspaceId}
    />
  );
}

function TransactionsWorkspace({
  canEdit,
  workspaceId,
}: {
  canEdit: boolean;
  workspaceId: string | null;
}) {
  const { locale, t } = useI18n();
  const { refreshKey, refresh } = usePersonalFinanceRefresh();
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [accountFilter, setAccountFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState<EntryType | "">("");
  const [offset, setOffset] = useState(0);
  const [loaded, setLoaded] = useState<LoadedData | null>(null);
  const [loadFailure, setLoadFailure] = useState<{
    key: string;
    message: string;
  } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [transactionKind, setTransactionKind] =
    useState<TransactionKind>("expense");
  const [reversalTarget, setReversalTarget] =
    useState<JournalEntryRecord | null>(null);
  const [description, setDescription] = useState("");
  const [effectiveDate, setEffectiveDate] = useState(localDate);
  const [amount, setAmount] = useState("");
  const [sourceAccountId, setSourceAccountId] = useState("");
  const [destinationAccountId, setDestinationAccountId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [saving, setSaving] = useState(false);
  const idempotency = useRef<{ fingerprint: string; key: string } | null>(null);

  const query = useMemo(() => {
    return buildEntriesQuery({
      limit: pageSize + 1,
      offset,
      dateFrom,
      dateTo,
      accountId: accountFilter,
      categoryId: categoryFilter,
      entryType: typeFilter,
    });
  }, [accountFilter, categoryFilter, dateFrom, dateTo, offset, typeFilter]);
  const dataKey = `${workspaceId ?? ""}:${refreshKey}:${query}`;
  const data = loaded?.key === dataKey ? loaded : null;
  const loadError =
    loadFailure?.key === dataKey ? loadFailure.message : null;

  useEffect(() => {
    if (!workspaceId) {
      return;
    }
    const controller = new AbortController();
    const base = `/workspaces/${workspaceId}`;
    void Promise.all([
      loadPages<AccountRecord>(`${base}/accounts`, controller.signal),
      loadPages<CategoryRecord>(`${base}/categories`, controller.signal),
      apiRequest<JournalEntryRecord[]>(`${base}/entries?${query}`, {
        signal: controller.signal,
      }),
      apiRequest<AccountSummary>(`${base}/accounts/summary`, {
        signal: controller.signal,
      }),
    ])
      .then(([accounts, categories, entries, summary]) => {
        setLoaded({ key: dataKey, accounts, categories, entries, summary });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setLoaded(null);
          setLoadFailure({
            key: dataKey,
            message: errorMessage(error, t("transactionsLoadFailed")),
          });
        }
      });
    return () => controller.abort();
  }, [dataKey, query, t, workspaceId]);

  const activeAccounts = (data?.accounts ?? []).filter(
    (account) => !account.archived && account.account_subtype !== "opening_balance",
  );
  const balanceSheetAccounts = activeAccounts.filter(
    (account) =>
      account.account_type === "asset" || account.account_type === "liability",
  );
  const activeCategories = (data?.categories ?? []).filter(
    (category) => !category.archived,
  );
  const accountsById = useMemo(
    () => new Map((data?.accounts ?? []).map((account) => [account.id, account])),
    [data?.accounts],
  );
  const categoriesById = useMemo(
    () =>
      new Map(
        (data?.categories ?? []).map((category) => [category.id, category]),
      ),
    [data?.categories],
  );
  const eligibleCategories = activeCategories.filter(
    (category) => category.kind === transactionKind,
  );
  const hasMore = (data?.entries.length ?? 0) > pageSize;
  const loading = workspaceId !== null && data === null && loadError === null;

  function closeForm() {
    setFormOpen(false);
    setReversalTarget(null);
    setDescription("");
    setAmount("");
    setEffectiveDate(localDate());
    setSourceAccountId("");
    setDestinationAccountId("");
    setCategoryId("");
    setActionError(null);
    idempotency.current = null;
  }

  function openTransactionForm() {
    setReversalTarget(null);
    setTransactionKind("expense");
    setDescription("");
    setAmount("");
    setEffectiveDate(localDate());
    setSourceAccountId("");
    setDestinationAccountId("");
    setCategoryId("");
    setActionError(null);
    idempotency.current = null;
    setFormOpen(true);
  }

  function openReversalForm(entry: JournalEntryRecord) {
    setReversalTarget(entry);
    setDescription(`${t("reversalPrefix")}: ${entry.description}`);
    setEffectiveDate(localDate());
    setActionError(null);
    idempotency.current = null;
    setFormOpen(true);
  }

  async function submitEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!workspaceId) {
      return;
    }

    let path: string;
    let body: Record<string, string | null>;
    if (reversalTarget) {
      path = `/workspaces/${workspaceId}/reversals`;
      body = {
        entry_id: reversalTarget.id,
        effective_date: effectiveDate,
        description,
      };
    } else if (transactionKind === "income") {
      path = `/workspaces/${workspaceId}/income`;
      body = {
        effective_date: effectiveDate,
        description,
        receiving_account_id: sourceAccountId,
        amount,
        category_id: categoryId || null,
      };
    } else if (transactionKind === "expense") {
      path = `/workspaces/${workspaceId}/expenses`;
      body = {
        effective_date: effectiveDate,
        description,
        funding_account_id: sourceAccountId,
        amount,
        category_id: categoryId || null,
      };
    } else {
      path = `/workspaces/${workspaceId}/transfers`;
      body = {
        effective_date: effectiveDate,
        description,
        source_account_id: sourceAccountId,
        destination_account_id: destinationAccountId,
        amount,
      };
    }

    const fingerprint = `${path}:${JSON.stringify(body)}`;
    if (idempotency.current?.fingerprint !== fingerprint) {
      idempotency.current = {
        fingerprint,
        key: crypto.randomUUID(),
      };
    }
    const idempotencyKey = idempotency.current.key;
    setSaving(true);
    setActionError(null);
    try {
      await apiRequest<JournalEntryRecord>(path, {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body,
      });
      closeForm();
      setOffset(0);
      refresh();
    } catch (error) {
      setActionError(errorMessage(error, t("transactionActionFailed")));
    } finally {
      setSaving(false);
    }
  }

  const pageHeader = (
    <PageHeader
      title={t("transactions")}
      description={t("transactionsSubtitle")}
      actions={
        canEdit && workspaceId ? (
          <button
            className="primary-button"
            onClick={openTransactionForm}
            type="button"
          >
            {t("newTransaction")}
          </button>
        ) : null
      }
    />
  );

  if (!workspaceId) {
    return (
      <div className="finance-page">
        {pageHeader}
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
    <div className="finance-page">
      {pageHeader}
      {loadError && (
        <p className="form-error finance-alert" role="alert">
          {loadError}
        </p>
      )}
      {actionError && (
        <p className="form-error finance-alert" role="alert">
          {actionError}
        </p>
      )}
      {data && (
        <section aria-label={t("accountOverview")} className="accounts-summary">
          {(
            [
              ["assets", data.summary.assets],
              ["liabilities", data.summary.liabilities],
              ["netWorth", data.summary.net_worth],
            ] as const
          ).map(([label, value]) => (
            <article className="surface accounts-summary__card" key={label}>
              <p>{t(label)}</p>
              <strong>
                {formatExactMoney(
                  value,
                  data.summary.currency_code,
                  locale,
                  data.summary.currency_minor_unit,
                )}
              </strong>
            </article>
          ))}
        </section>
      )}

      {formOpen && (
        <section className="surface finance-form">
          <div className="accounts-form__heading">
            <h2>{reversalTarget ? t("reverseTransaction") : t("newTransaction")}</h2>
            <button className="text-button" onClick={closeForm} type="button">
              {t("cancel")}
            </button>
          </div>
          <form onSubmit={(event) => void submitEntry(event)}>
            {!reversalTarget && (
              <label className="accounts-form__field">
                <span>{t("transactionType")}</span>
                <select
                  onChange={(event) => {
                    setTransactionKind(event.target.value as TransactionKind);
                    setSourceAccountId("");
                    setDestinationAccountId("");
                    setCategoryId("");
                    idempotency.current = null;
                  }}
                  value={transactionKind}
                >
                  <option value="income">{t("income")}</option>
                  <option value="expense">{t("expense")}</option>
                  <option value="transfer">{t("transfer")}</option>
                </select>
              </label>
            )}
            <label className="accounts-form__field">
              <span>{t("effectiveDate")}</span>
              <input
                onChange={(event) => setEffectiveDate(event.target.value)}
                required
                type="date"
                value={effectiveDate}
              />
            </label>
            <label className="accounts-form__field">
              <span>{t("description")}</span>
              <input
                autoComplete="off"
                maxLength={240}
                onChange={(event) => setDescription(event.target.value)}
                required
                value={description}
              />
            </label>
            {!reversalTarget && (
              <>
                {transactionKind !== "transfer" && (
                  <label className="accounts-form__field">
                    <span>
                      {transactionKind === "income"
                        ? t("receivingAccount")
                        : t("fromAccount")}
                    </span>
                    <select
                      onChange={(event) => {
                        setSourceAccountId(event.target.value);
                        setDestinationAccountId("");
                      }}
                      required
                      value={sourceAccountId}
                    >
                      <option value="">{t("selectAccount")}</option>
                      {balanceSheetAccounts.map((account) => (
                        <option key={account.id} value={account.id}>
                          {account.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {transactionKind === "transfer" && (
                  <label className="accounts-form__field">
                    <span>{t("fromAccount")}</span>
                    <select
                      onChange={(event) => {
                        setSourceAccountId(event.target.value);
                        setDestinationAccountId("");
                      }}
                      required
                      value={sourceAccountId}
                    >
                      <option value="">{t("selectAccount")}</option>
                      {balanceSheetAccounts.map((account) => (
                        <option key={account.id} value={account.id}>
                          {account.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {transactionKind === "transfer" && (
                  <label className="accounts-form__field">
                    <span>{t("toAccount")}</span>
                    <select
                      onChange={(event) =>
                        setDestinationAccountId(event.target.value)
                      }
                      required
                      value={destinationAccountId}
                    >
                      <option value="">{t("selectAccount")}</option>
                      {balanceSheetAccounts
                        .filter((account) => account.id !== sourceAccountId)
                        .map((account) => (
                          <option key={account.id} value={account.id}>
                            {account.name}
                          </option>
                        ))}
                    </select>
                  </label>
                )}
                {transactionKind !== "transfer" && (
                  <label className="accounts-form__field">
                    <span>{t("category")}</span>
                    <select
                      onChange={(event) => setCategoryId(event.target.value)}
                      value={categoryId}
                    >
                      <option value="">{t("noCategory")}</option>
                      {eligibleCategories.map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label className="accounts-form__field">
                  <span>{t("amount")}</span>
                  <input
                    autoComplete="off"
                    inputMode="decimal"
                    onChange={(event) => setAmount(event.target.value)}
                    pattern="(0|[1-9][0-9]*)(\\.[0-9]{1,8})?"
                    required
                    value={amount}
                  />
                </label>
              </>
            )}
            {actionError && (
              <p className="form-error" role="alert">
                {actionError}
              </p>
            )}
            {!reversalTarget &&
              ((transactionKind === "income" &&
                !balanceSheetAccounts.length) ||
                (transactionKind === "expense" &&
                  !balanceSheetAccounts.length) ||
                (transactionKind === "transfer" &&
                  balanceSheetAccounts.length < 2)) && (
                <p className="finance-form__hint">{t("transactionAccountsRequired")}</p>
              )}
            <div className="accounts-form__actions">
              <button
                className="primary-button"
                disabled={
                  saving ||
                  (transactionKind === "income" &&
                    !balanceSheetAccounts.length) ||
                  (transactionKind === "expense" &&
                    !balanceSheetAccounts.length) ||
                  (transactionKind === "transfer" && balanceSheetAccounts.length < 2)
                }
                type="submit"
              >
                {saving ? t("saving") : t("save")}
              </button>
            </div>
          </form>
        </section>
      )}

      <section aria-label={t("transactionFilters")} className="surface finance-filters">
        <label className="accounts-form__field">
          <span>{t("dateFrom")}</span>
          <input
            onChange={(event) => {
              setDateFrom(event.target.value);
              setOffset(0);
            }}
            type="date"
            value={dateFrom}
          />
        </label>
        <label className="accounts-form__field">
          <span>{t("dateTo")}</span>
          <input
            onChange={(event) => {
              setDateTo(event.target.value);
              setOffset(0);
            }}
            type="date"
            value={dateTo}
          />
        </label>
        <label className="accounts-form__field">
          <span>{t("account")}</span>
          <select
            onChange={(event) => {
              setAccountFilter(event.target.value);
              setOffset(0);
            }}
            value={accountFilter}
          >
            <option value="">{t("allAccounts")}</option>
            {(data?.accounts ?? []).map((account) => (
              <option key={account.id} value={account.id}>
                {account.name}
              </option>
            ))}
          </select>
        </label>
        <label className="accounts-form__field">
          <span>{t("category")}</span>
          <select
            onChange={(event) => {
              setCategoryFilter(event.target.value);
              setOffset(0);
            }}
            value={categoryFilter}
          >
            <option value="">{t("allCategories")}</option>
            {activeCategories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </label>
        <label className="accounts-form__field">
          <span>{t("transactionType")}</span>
          <select
            onChange={(event) => {
              setTypeFilter(event.target.value as EntryType | "");
              setOffset(0);
            }}
            value={typeFilter}
          >
            <option value="">{t("allTypes")}</option>
            {(["income", "expense", "transfer", "opening_balance", "reversal"] as const).map(
              (entryType) => (
                <option key={entryType} value={entryType}>
                  {t(entryType)}
                </option>
              ),
            )}
          </select>
        </label>
      </section>

      {loading ? (
        <section aria-live="polite" className="surface finance-empty">
          <p>{t("loadingTransactions")}</p>
        </section>
      ) : loadError ? null : data?.entries.length === 0 ? (
        <section className="surface finance-empty">
          <EmptyState
            compact
            description={t("noTransactionsDescription")}
            icon="finance"
            title={t("noTransactions")}
          />
        </section>
      ) : (
        <section aria-label={t("transactions")} className="surface finance-entries">
          {data?.entries.slice(0, pageSize).map((entry) => (
            <article className="finance-entry" key={entry.id}>
              <div className="finance-entry__heading">
                <div>
                  <div className="finance-entry__badges">
                    {entry.reversal_of_id && (
                      <span className="finance-entry__badge">
                        {t("reversal")}
                      </span>
                    )}
                    {entry.opening_account_id && (
                      <span className="finance-entry__badge">
                        {t("opening_balance")}
                      </span>
                    )}
                    {entry.has_reversal && (
                      <span className="finance-entry__badge">
                        {t("reversed")}
                      </span>
                    )}
                  </div>
                  <h2>{entry.description}</h2>
                  <time dateTime={entry.effective_date}>
                    {new Date(`${entry.effective_date}T00:00:00Z`).toLocaleDateString(
                      locale === "es" ? "es-ES" : "en-US",
                      { timeZone: "UTC" },
                    )}
                  </time>
                </div>
                {canEdit && !entry.reversal_of_id && !entry.has_reversal && (
                  <button
                    className="text-button"
                    onClick={() => openReversalForm(entry)}
                    type="button"
                  >
                    {t("reverse")}
                  </button>
                )}
              </div>
              <ul className="finance-entry__postings">
                {entry.postings.map((posting) => {
                  const account = accountsById.get(posting.account_id);
                  const category = posting.category_id
                    ? categoriesById.get(posting.category_id)
                    : null;
                  return (
                    <li key={posting.id}>
                      <span>
                        {account?.name ?? t(posting.account_type)}
                        {category ? ` · ${category.name}` : ""}
                      </span>
                      <strong>
                        {formatExactMoney(
                          posting.amount,
                          data.summary.currency_code,
                          locale,
                          data.summary.currency_minor_unit,
                        )}
                      </strong>
                    </li>
                  );
                })}
              </ul>
            </article>
          ))}
        </section>
      )}
      {data && data.entries.length > 0 && (
        <nav aria-label={t("entriesPagination")} className="finance-pagination">
          <button
            className="secondary-button"
            disabled={offset === 0 || loading}
            onClick={() => setOffset((current) => Math.max(0, current - pageSize))}
            type="button"
          >
            {t("previous")}
          </button>
          <span>
            {t("page")} {offset / pageSize + 1}
          </span>
          <button
            className="secondary-button"
            disabled={!hasMore || loading}
            onClick={() => setOffset((current) => current + pageSize)}
            type="button"
          >
            {t("next")}
          </button>
        </nav>
      )}
    </div>
  );
}
