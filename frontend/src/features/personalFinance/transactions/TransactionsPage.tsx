import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { apiRequest } from "../../auth/apiClient.ts";
import { useAuth } from "../../auth/useAuth.ts";
import { EmptyState } from "../../../shared/EmptyState.tsx";
import { Icon } from "../../../shared/Icons.tsx";
import { PageHeader } from "../../../shared/PageHeader.tsx";
import { useI18n } from "../../../shared/useI18n.ts";
import {
  canManageAccounts,
  formatExactMoney,
  type AccountRecord,
} from "../shared/presentation/accountPresentation.ts";
import {
  buildEntriesQuery,
  normalizeTransactionAmount,
  type EntryType,
} from "./transactionsPresentation.ts";
import { useAmountVisibility } from "../shared/hooks/amountVisibility.tsx";
import { usePersonalFinanceRefresh } from "../shared/hooks/personalFinanceRefresh.ts";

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

function movementIcon(
  entry: JournalEntryRecord,
): "income" | "expense" | "transfer" {
  if (entry.reversal_of_id) {
    return "transfer";
  }
  if (entry.postings.some((posting) => posting.account_type === "income")) {
    return "income";
  }
  if (entry.postings.some((posting) => posting.account_type === "expense")) {
    return "expense";
  }
  return "transfer";
}

function movementAmount(entry: JournalEntryRecord): string {
  const posting =
    entry.postings.find(
      (item) =>
        item.account_type === "income" || item.account_type === "expense",
    ) ??
    entry.postings.find(
      (item) =>
        item.account_type === "asset" || item.account_type === "liability",
    );
  return posting?.amount.replace(/^-/, "") ?? "0";
}

function signedMovementAmount(
  amount: string,
  kind: "income" | "expense" | "transfer",
): string {
  const magnitude = amount.replace(/^-/, "");
  return kind === "expense" ? `-${magnitude}` : magnitude;
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function isMobileViewport(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(max-width: 820px)").matches
  );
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
  const location = useLocation();
  const navigate = useNavigate();
  const { locale, t } = useI18n();
  const { amountsHidden } = useAmountVisibility();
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
  const quickAddRequested = new URLSearchParams(location.search).get("new") === "1";
  const [formOpen, setFormOpen] = useState(
    () => canEdit && (isMobileViewport() || quickAddRequested),
  );
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [transactionKind, setTransactionKind] =
    useState<TransactionKind>("income");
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

  useEffect(() => {
    if (!quickAddRequested) {
      return;
    }
    const search = new URLSearchParams(location.search);
    search.delete("new");
    navigate(
      { pathname: location.pathname, search: search.toString() },
      { replace: true },
    );
  }, [location.pathname, location.search, navigate, quickAddRequested]);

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
        amount: normalizeTransactionAmount(amount),
        category_id: categoryId || null,
      };
    } else if (transactionKind === "expense") {
      path = `/workspaces/${workspaceId}/expenses`;
      body = {
        effective_date: effectiveDate,
        description,
        funding_account_id: sourceAccountId,
        amount: normalizeTransactionAmount(amount),
        category_id: categoryId || null,
      };
    } else {
      path = `/workspaces/${workspaceId}/transfers`;
      body = {
        effective_date: effectiveDate,
        description,
        source_account_id: sourceAccountId,
        destination_account_id: destinationAccountId,
        amount: normalizeTransactionAmount(amount),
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
      <div className="finance-page" tabIndex={0}>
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
    <div className={`finance-page${formOpen ? " finance-page--form-open" : ""}`} tabIndex={0}>
      {pageHeader}
      {loadError && (
        <p className="form-error finance-alert" role="alert">
          {loadError}
        </p>
      )}
      {actionError && !formOpen && (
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
                {amountsHidden
                  ? "••••"
                  : formatExactMoney(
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
        <section className="finance-form transaction-form">
          <div className="accounts-form__heading">
            <h1>{reversalTarget ? t("reverseTransaction") : t("newMovementTitle")}</h1>
            <button className="text-button" onClick={closeForm} type="button">
              {reversalTarget ? t("cancel") : t("viewMovements")}
            </button>
          </div>
          <form onSubmit={(event) => void submitEntry(event)}>
            {!reversalTarget && (
              <div
                aria-label={t("transactionType")}
                className="transaction-type-switch"
                role="group"
              >
                {(
                  [
                    ["income", "income", "income"],
                    ["expense", "expense", "expense"],
                    ["transfer", "movementTransfer", "transfer"],
                  ] as const
                ).map(([kind, label, icon]) => (
                  <button
                    aria-pressed={transactionKind === kind}
                    className={
                      transactionKind === kind
                        ? "transaction-type-switch__option transaction-type-switch__option--active"
                        : "transaction-type-switch__option"
                    }
                    key={kind}
                    onClick={() => {
                      setTransactionKind(kind);
                      setSourceAccountId("");
                      setDestinationAccountId("");
                      setCategoryId("");
                      idempotency.current = null;
                    }}
                    type="button"
                  >
                    <Icon name={icon} />
                    <span>{t(label)}</span>
                  </button>
                ))}
              </div>
            )}
            {!reversalTarget && (
              <label className="accounts-form__field transaction-amount-field">
                <span>{t("amount")}</span>
                <input
                  autoComplete="off"
                  inputMode="decimal"
                  onChange={(event) => setAmount(event.target.value)}
                  pattern="(0|[1-9][0-9]*)([.,][0-9]{1,8})?"
                  placeholder={locale === "es" ? "0,00 €" : "€0.00"}
                  required
                  value={amount}
                />
              </label>
            )}
            {!reversalTarget && (
              <>
                <label className="transaction-control transaction-control--select">
                  <Icon name="account" />
                  <select
                    aria-label={transactionKind === "transfer" ? t("fromAccount") : t("account")}
                    onChange={(event) => {
                      setSourceAccountId(event.target.value);
                      setDestinationAccountId("");
                    }}
                    required
                    value={sourceAccountId}
                  >
                    <option value="">
                      {transactionKind === "transfer" ? t("fromAccount") : t("account")}
                    </option>
                    {balanceSheetAccounts.map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.name}
                      </option>
                    ))}
                  </select>
                </label>
                {transactionKind === "transfer" && (
                  <label className="transaction-control transaction-control--select">
                    <Icon name="account" />
                    <select
                      aria-label={t("toAccount")}
                      onChange={(event) =>
                        setDestinationAccountId(event.target.value)
                      }
                      required
                      value={destinationAccountId}
                    >
                      <option value="">{t("toAccount")}</option>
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
                  <label className="transaction-control transaction-control--select">
                    <Icon name="tag" />
                    <select
                      aria-label={t("category")}
                      onChange={(event) => setCategoryId(event.target.value)}
                      value={categoryId}
                    >
                      <option value="">{t("category")}</option>
                      {eligibleCategories.map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </>
            )}
            <label className="transaction-control transaction-control--concept">
              <Icon name="edit" />
              <input
                aria-label={t("movementConcept")}
                autoComplete="off"
                maxLength={240}
                onChange={(event) => setDescription(event.target.value)}
                placeholder={t("movementConcept")}
                required
                value={description}
              />
            </label>
            <label className="transaction-control transaction-control--date">
              <Icon name="calendar" />
              <span>{t("date")}</span>
              <input
                aria-label={t("effectiveDate")}
                onChange={(event) => setEffectiveDate(event.target.value)}
                required
                type="date"
                value={effectiveDate}
              />
            </label>
            {actionError && (
              <p className="form-error" role="alert">
                {actionError}
              </p>
            )}
            {!reversalTarget && data &&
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
                  (!reversalTarget &&
                    (transactionKind === "transfer"
                      ? balanceSheetAccounts.length < 2
                      : !balanceSheetAccounts.length))
                }
                type="submit"
              >
                {saving ? t("saving") : t("saveMovement")}
              </button>
            </div>
          </form>
        </section>
      )}

      <div className="finance-recent-toolbar">
        <h2>{t("recentMovements")}</h2>
        <button
          aria-controls="transaction-filters"
          aria-expanded={filtersOpen}
          className="finance-filter-toggle"
          onClick={() => setFiltersOpen((open) => !open)}
          type="button"
        >
          <Icon name="settings" />
          <span>{t("transactionFilters")}</span>
        </button>
      </div>
      <section
        aria-label={t("transactionFilters")}
        className={`surface finance-filters${filtersOpen ? " finance-filters--open" : ""}`}
        id="transaction-filters"
      >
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
          {data?.entries.slice(0, pageSize).map((entry) => {
            const kind = movementIcon(entry);
            return (
              <article className={`finance-entry finance-entry--${kind}`} key={entry.id}>
                <div className="finance-entry__heading">
                  <span className={`finance-entry__icon finance-entry__icon--${kind}`}>
                    <Icon name={kind} />
                  </span>
                  <div className="finance-entry__main">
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
                  <strong className={`finance-entry__amount finance-entry__amount--${kind}`}>
                    {amountsHidden
                      ? "••••"
                      : formatExactMoney(
                          signedMovementAmount(movementAmount(entry), kind),
                          data.summary.currency_code,
                          locale,
                          data.summary.currency_minor_unit,
                        )}
                  </strong>
                  {canEdit && !entry.reversal_of_id && !entry.has_reversal && (
                    <button
                      className="text-button finance-entry__reverse"
                      onClick={() => openReversalForm(entry)}
                      type="button"
                    >
                      {t("reverse")}
                    </button>
                  )}
                </div>
                <details className="finance-entry__details">
                  <summary>
                    {t("movementDetails")}
                    <Icon name="chevron" />
                  </summary>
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
                            {amountsHidden
                              ? "••••"
                              : formatExactMoney(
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
                </details>
              </article>
            );
          })}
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
