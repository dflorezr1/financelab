import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";

import { apiRequest } from "../auth/apiClient.ts";
import { useAuth } from "../auth/useAuth.ts";
import { EmptyState } from "../../shared/EmptyState.tsx";
import { PageHeader } from "../../shared/PageHeader.tsx";
import { useI18n } from "../../shared/useI18n.ts";
import { usePersonalFinanceRefresh } from "./personalFinanceRefresh.ts";
import {
  canManageAccounts,
  canRecordOpeningBalance,
  formatExactMoney,
  groupAccountsByType,
  hasAccounts,
} from "./accountPresentation.ts";
import type {
  AccountRecord,
  AccountSubtype,
  AccountType,
} from "./accountPresentation.ts";

type AccountSummary = {
  workspace_id: string;
  currency_code: string;
  currency_minor_unit: number;
  assets: string;
  liabilities: string;
  net_worth: string;
  balances: {
    account_id: string;
    balance: string;
    has_opening_balance: boolean;
  }[];
};

type LoadedAccounts = {
  refreshKey: number;
  accounts: AccountRecord[];
  summary: AccountSummary | null;
  error: string | null;
};

type AccountFormMode =
  | { kind: "create" }
  | { kind: "edit"; account: AccountRecord }
  | { kind: "opening"; account: AccountRecord };

type AccountTypeSection = {
  type: AccountType;
  title:
    | "assetAccounts"
    | "liabilityAccounts"
    | "equityAccounts"
    | "incomeAccounts"
    | "expenseAccounts";
};

const accountSections: AccountTypeSection[] = [
  { type: "asset", title: "assetAccounts" },
  { type: "liability", title: "liabilityAccounts" },
  { type: "equity", title: "equityAccounts" },
  { type: "income", title: "incomeAccounts" },
  { type: "expense", title: "expenseAccounts" },
];

const subtypeOptions: Record<AccountType, AccountSubtype[]> = {
  asset: ["cash", "checking", "savings", "brokerage", "other"],
  liability: ["credit_card", "loan", "mortgage", "other"],
  equity: ["other"],
  income: ["other"],
  expense: ["other"],
};

function localDate(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

async function loadAccounts(
  workspaceId: string,
  signal: AbortSignal,
): Promise<AccountRecord[]> {
  const accounts: AccountRecord[] = [];
  let offset = 0;
  while (true) {
    const page = await apiRequest<AccountRecord[]>(
      `/workspaces/${workspaceId}/accounts?limit=500&offset=${offset}`,
      { signal },
    );
    accounts.push(...page);
    if (page.length < 500) {
      return accounts;
    }
    offset += page.length;
  }
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function AccountsPage() {
  const { activeWorkspaceId, workspaces } = useAuth();
  const activeWorkspace = workspaces.find(
    (workspace) => workspace.id === activeWorkspaceId,
  );

  return (
    <AccountsWorkspace
      canEdit={canManageAccounts(activeWorkspace?.role ?? null)}
      key={activeWorkspaceId ?? "no-workspace"}
      workspaceId={activeWorkspaceId}
    />
  );
}

function AccountsWorkspace({
  canEdit,
  workspaceId,
}: {
  canEdit: boolean;
  workspaceId: string | null;
}) {
  const { locale, t } = useI18n();
  const { refreshKey, refresh } = usePersonalFinanceRefresh();
  const [loadedAccounts, setLoadedAccounts] = useState<LoadedAccounts | null>(
    null,
  );
  const [actionError, setActionError] = useState<string | null>(null);
  const [formMode, setFormMode] = useState<AccountFormMode | null>(null);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
  const [accountType, setAccountType] = useState<AccountType>("asset");
  const [accountSubtype, setAccountSubtype] = useState<AccountSubtype | "">("");
  const [institution, setInstitution] = useState("");
  const [amount, setAmount] = useState("");
  const [effectiveDate, setEffectiveDate] = useState(localDate);
  const openingIdempotency = useRef<{ fingerprint: string; key: string } | null>(
    null,
  );

  const currentData =
    loadedAccounts?.refreshKey === refreshKey ? loadedAccounts : null;
  const summary = currentData?.summary ?? null;
  const loadError = currentData?.error ?? null;
  const loading = workspaceId !== null && currentData === null;

  useEffect(() => {
    if (!workspaceId) {
      return;
    }

    const controller = new AbortController();
    void Promise.all([
      loadAccounts(workspaceId, controller.signal),
      apiRequest<AccountSummary>(
        `/workspaces/${workspaceId}/accounts/summary`,
        { signal: controller.signal },
      ),
    ])
      .then(([nextAccounts, nextSummary]) => {
        setLoadedAccounts({
          refreshKey,
          accounts: nextAccounts,
          summary: nextSummary,
          error: null,
        });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setLoadedAccounts({
            refreshKey,
            accounts: [],
            summary: null,
            error: errorMessage(error, t("accountsLoadFailed")),
          });
        }
      });

    return () => controller.abort();
  }, [refreshKey, t, workspaceId]);

  const accountsByType = useMemo(
    () => groupAccountsByType(currentData?.accounts ?? []),
    [currentData],
  );
  const balances = useMemo(
    () => new Map(summary?.balances.map((item) => [item.account_id, item])),
    [summary],
  );

  function resetForm() {
    setFormMode(null);
    setName("");
    setAccountType("asset");
    setAccountSubtype("");
    setInstitution("");
    setAmount("");
    setEffectiveDate(localDate());
    setActionError(null);
    openingIdempotency.current = null;
  }

  function beginCreate() {
    setName("");
    setAccountType("asset");
    setAccountSubtype("");
    setInstitution("");
    setActionError(null);
    setFormMode({ kind: "create" });
  }

  function beginEdit(account: AccountRecord) {
    setName(account.name);
    setInstitution(account.institution ?? "");
    setActionError(null);
    setFormMode({ kind: "edit", account });
  }

  function beginOpeningBalance(account: AccountRecord) {
    setAmount("");
    setEffectiveDate(localDate());
    setActionError(null);
    openingIdempotency.current = null;
    setFormMode({ kind: "opening", account });
  }

  async function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!workspaceId || !formMode) {
      return;
    }
    setSaving(true);
    setActionError(null);
    try {
      const base = `/workspaces/${workspaceId}/accounts`;
      if (formMode.kind === "create") {
        await apiRequest<AccountRecord>(base, {
          method: "POST",
          body: {
            name,
            account_type: accountType,
            account_subtype: accountSubtype || null,
            institution: institution.trim() || null,
          },
        });
      } else if (formMode.kind === "edit") {
        await apiRequest<AccountRecord>(`${base}/${formMode.account.id}`, {
          method: "PATCH",
          body: {
            name,
            institution: institution.trim() || null,
          },
        });
      } else {
        const body = {
          account_id: formMode.account.id,
          effective_date: effectiveDate,
          amount,
        };
        const fingerprint = JSON.stringify(body);
        if (openingIdempotency.current?.fingerprint !== fingerprint) {
          openingIdempotency.current = {
            fingerprint,
            key: crypto.randomUUID(),
          };
        }
        const idempotencyKey = openingIdempotency.current.key;
        await apiRequest(`/workspaces/${workspaceId}/opening-balances`, {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body,
        });
      }
      resetForm();
      refresh();
    } catch (error) {
      setActionError(errorMessage(error, t("accountActionFailed")));
    } finally {
      setSaving(false);
    }
  }

  async function archiveAccount(account: AccountRecord) {
    if (!workspaceId) {
      return;
    }
    setActionError(null);
    try {
      await apiRequest(
        `/workspaces/${workspaceId}/accounts/${account.id}/archive`,
        { method: "POST" },
      );
      refresh();
    } catch (error) {
      setActionError(errorMessage(error, t("accountActionFailed")));
    }
  }

  const formTitle =
    formMode?.kind === "create"
      ? t("newAccount")
      : formMode?.kind === "edit"
        ? t("editAccount")
        : t("recordOpeningBalance");

  return (
    <div className="accounts-page">
      <PageHeader
        title={t("personalFinance")}
        description={t("accountsSubtitle")}
        actions={
          canEdit && workspaceId ? (
            <button className="primary-button" onClick={beginCreate} type="button">
              {t("newAccount")}
            </button>
          ) : null
        }
      />

      {!workspaceId ? (
        <section className="surface accounts-empty">
          <EmptyState
            compact
            description={t("noWorkspaceSelected")}
            icon="finance"
            title={t("selectWorkspace")}
          />
        </section>
      ) : (
        <>
          {loadError && (
            <p className="form-error accounts-alert" role="alert">
              {loadError}
            </p>
          )}
          {actionError && (
            <p className="form-error accounts-alert" role="alert">
              {actionError}
            </p>
          )}
          {summary && (
            <section aria-label={t("accountOverview")} className="accounts-summary">
              {(
                [
                  ["assets", summary.assets],
                  ["liabilities", summary.liabilities],
                  ["netWorth", summary.net_worth],
                ] as const
              ).map(([label, value]) => (
                <article className="surface accounts-summary__card" key={label}>
                  <p>{t(label)}</p>
                  <strong>
                    {formatExactMoney(
                      value,
                      summary.currency_code,
                      locale,
                      summary.currency_minor_unit,
                    )}
                  </strong>
                </article>
              ))}
            </section>
          )}

          {formMode && (
            <section className="surface accounts-form">
              <div className="accounts-form__heading">
                <h2>{formTitle}</h2>
                <button className="text-button" onClick={resetForm} type="button">
                  {t("cancel")}
                </button>
              </div>
              <form onSubmit={(event) => void submitForm(event)}>
                {formMode.kind === "opening" ? (
                  <>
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
                      <span>{t("amount")}</span>
                      <input
                        autoComplete="off"
                        inputMode="decimal"
                        onChange={(event) => setAmount(event.target.value)}
                        pattern="(0|[1-9][0-9]*)(\.[0-9]{1,8})?"
                        required
                        value={amount}
                      />
                    </label>
                  </>
                ) : (
                  <>
                    <label className="accounts-form__field">
                      <span>{t("accountName")}</span>
                      <input
                        autoComplete="off"
                        maxLength={120}
                        onChange={(event) => setName(event.target.value)}
                        required
                        value={name}
                      />
                    </label>
                    {formMode.kind === "create" && (
                      <>
                        <label className="accounts-form__field">
                          <span>{t("accountTypeLabel")}</span>
                          <select
                            onChange={(event) => {
                              setAccountType(event.target.value as AccountType);
                              setAccountSubtype("");
                            }}
                            value={accountType}
                          >
                            {accountSections.map(({ type }) => (
                              <option key={type} value={type}>
                                {t(type)}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="accounts-form__field">
                          <span>{t("accountSubtype")}</span>
                          <select
                            onChange={(event) =>
                              setAccountSubtype(
                                event.target.value as AccountSubtype | "",
                              )
                            }
                            value={accountSubtype}
                          >
                            <option value="">{t("none")}</option>
                            {subtypeOptions[accountType].map((subtype) => (
                              <option key={subtype} value={subtype}>
                                {t(subtype)}
                              </option>
                            ))}
                          </select>
                        </label>
                      </>
                    )}
                    <label className="accounts-form__field">
                      <span>{t("institution")}</span>
                      <input
                        autoComplete="off"
                        maxLength={160}
                        onChange={(event) => setInstitution(event.target.value)}
                        value={institution}
                      />
                    </label>
                  </>
                )}
                {actionError && (
                  <p className="form-error" role="alert">
                    {actionError}
                  </p>
                )}
                <div className="accounts-form__actions">
                  <button
                    className="primary-button"
                    disabled={saving}
                    type="submit"
                  >
                    {saving ? t("saving") : t("save")}
                  </button>
                </div>
              </form>
            </section>
          )}

          {loading ? (
            <section aria-live="polite" className="surface accounts-empty">
              <p>{t("loadingAccounts")}</p>
            </section>
          ) : loadError ? null : !hasAccounts(accountsByType) ? (
            <section className="surface accounts-empty">
              <EmptyState
                compact
                description={t("noAccountsDescription")}
                icon="finance"
                title={t("noAccounts")}
              />
            </section>
          ) : (
            <div className="accounts-sections">
              {accountSections.map(({ type, title }) => {
                const rows = accountsByType[type];
                if (rows.length === 0) {
                  return null;
                }
                return (
                  <section className="surface accounts-group" key={type}>
                    <div className="accounts-group__heading">
                      <h2>{t(title)}</h2>
                      <span>{rows.length}</span>
                    </div>
                    {type === "liability" && (
                      <p className="accounts-group__note">
                        {t("liabilityBalanceHint")}
                      </p>
                    )}
                    <div className="accounts-group__list">
                      {rows.map((account) => {
                        const openingAccount =
                          account.account_subtype === "opening_balance";
                        const accountBalance = balances.get(account.id);
                        const balance = accountBalance?.balance ?? "0";
                        const canOfferOpeningBalance = canRecordOpeningBalance(
                          account,
                          canEdit,
                          accountBalance?.has_opening_balance ?? false,
                        );
                        return (
                          <article
                            className={`accounts-row${account.account_type === "liability" ? " accounts-row--liability" : ""}`}
                            key={account.id}
                          >
                            <div className="accounts-row__main">
                              <div>
                                <h3>{account.name}</h3>
                                <p>
                                  {account.institution ||
                                    (account.account_subtype
                                      ? t(account.account_subtype)
                                      : t("account"))}
                                </p>
                              </div>
                              {account.archived && (
                                <span className="accounts-row__badge">
                                  {t("archived")}
                                </span>
                              )}
                            </div>
                            <strong className="accounts-row__balance">
                              {formatExactMoney(
                                balance,
                                summary?.currency_code ?? "",
                                locale,
                                summary?.currency_minor_unit ?? 2,
                              )}
                            </strong>
                            {canEdit && !account.archived && !openingAccount && (
                              <details className="accounts-row__menu">
                                <summary>{t("accountActions")}</summary>
                                <div className="accounts-row__menu-items">
                                  {canOfferOpeningBalance && (
                                    <button
                                      className="text-button"
                                      onClick={(event) => {
                                        event.currentTarget
                                          .closest("details")
                                          ?.removeAttribute("open");
                                        beginOpeningBalance(account);
                                      }}
                                      type="button"
                                    >
                                      {t("openingBalance")}
                                    </button>
                                  )}
                                  <button
                                    className="text-button"
                                    onClick={(event) => {
                                      event.currentTarget
                                        .closest("details")
                                        ?.removeAttribute("open");
                                      beginEdit(account);
                                    }}
                                    type="button"
                                  >
                                    {t("edit")}
                                  </button>
                                  <button
                                    className="text-button accounts-row__archive"
                                    onClick={(event) => {
                                      event.currentTarget
                                        .closest("details")
                                        ?.removeAttribute("open");
                                      void archiveAccount(account);
                                    }}
                                    type="button"
                                  >
                                    {t("archive")}
                                  </button>
                                </div>
                              </details>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
