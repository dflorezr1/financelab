import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useLocation } from "react-router-dom";

import { apiRequest } from "../../auth/apiClient.ts";
import { useAuth } from "../../auth/useAuth.ts";
import { EmptyState } from "../../../shared/EmptyState.tsx";
import { PageHeader } from "../../../shared/PageHeader.tsx";
import { useI18n } from "../../../shared/useI18n.ts";
import { BankPicker } from "./BankPicker.tsx";
import { usePersonalFinanceRefresh } from "../shared/hooks/personalFinanceRefresh.ts";
import { loadAccountOverview } from "./accountsApi.ts";
import type { AccountSummary } from "./accountsApi.ts";
import {
  canManageAccounts,
  canRecordOpeningBalance,
  formatExactMoney,
  groupAccountsByType,
  hasAccounts,
} from "../shared/presentation/accountPresentation.ts";
import type {
  AccountRecord,
  AccountType,
} from "../shared/presentation/accountPresentation.ts";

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


function localDate(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function AccountsPage() {
  const { activeWorkspaceId, workspaces } = useAuth();
  const { state } = useLocation();
  const activeWorkspace = workspaces.find(
    (workspace) => workspace.id === activeWorkspaceId,
  );
  const openNewAccount =
    typeof state === "object" &&
    state !== null &&
    "openNewAccount" in state &&
    state.openNewAccount === true;

  return (
    <AccountsWorkspace
      canEdit={canManageAccounts(activeWorkspace?.role ?? null)}
      key={activeWorkspaceId ?? "no-workspace"}
      openNewAccount={openNewAccount}
      workspaceId={activeWorkspaceId}
    />
  );
}

function AccountsWorkspace({
  canEdit,
  openNewAccount,
  workspaceId,
}: {
  canEdit: boolean;
  openNewAccount: boolean;
  workspaceId: string | null;
}) {
  const location = useLocation();
  const { locale, t } = useI18n();
  const { refreshKey, refresh } = usePersonalFinanceRefresh();
  const [loadedAccounts, setLoadedAccounts] = useState<LoadedAccounts | null>(
    null,
  );
  const [actionError, setActionError] = useState<string | null>(null);
  const [formMode, setFormMode] = useState<AccountFormMode | null>(() =>
    canEdit && openNewAccount ? { kind: "create" } : null,
  );
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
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
    void loadAccountOverview(workspaceId, controller.signal)
      .then(({ accounts, summary: nextSummary }) => {
        setLoadedAccounts({
          refreshKey,
          accounts,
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

  useEffect(() => {
    if (!currentData || !location.hash) {
      return;
    }
    const accountRow = document.getElementById(location.hash.slice(1));
    if (accountRow) {
      accountRow.focus();
      accountRow.scrollIntoView({ block: "center" });
    }
  }, [currentData, location.hash]);

  function resetForm() {
    setFormMode(null);
    setName("");
    setInstitution("");
    setAmount("");
    setEffectiveDate(localDate());
    setActionError(null);
    openingIdempotency.current = null;
  }

  function beginCreate() {
    setName("");
    setInstitution("");
    setAmount("");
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
        const created = await apiRequest<AccountRecord>(base, {
          method: "POST",
          body: {
            name,
            account_type: "asset",
            account_subtype: null,
            institution: institution.trim() || null,
          },
        });
        const capital = amount.trim().replace(",", ".");
        if (capital && Number(capital) > 0) {
          await apiRequest(`/workspaces/${workspaceId}/opening-balances`, {
            method: "POST",
            headers: { "Idempotency-Key": crypto.randomUUID() },
            body: {
              account_id: created.id,
              effective_date: effectiveDate,
              amount: capital,
            },
          });
        }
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
    <div className="accounts-page" tabIndex={0}>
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
            <div
              className="budget-dialog-backdrop"
              onClick={(event) => {
                if (event.target === event.currentTarget && !saving) {
                  resetForm();
                }
              }}
            >
            <section
              aria-label={formTitle}
              aria-modal="true"
              className="surface accounts-form accounts-dialog"
              role="dialog"
            >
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
                      <label className="accounts-form__field">
                        <span>{t("initialCapital")}</span>
                        <input
                          autoComplete="off"
                          inputMode="decimal"
                          onChange={(event) => setAmount(event.target.value)}
                          pattern="(0|[1-9][0-9]*)([.,][0-9]{1,8})?"
                          placeholder="0"
                          value={amount}
                        />
                      </label>
                    )}
                    <BankPicker onChange={setInstitution} value={institution} />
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
            </div>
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
                            id={`account-${account.id}`}
                            key={account.id}
                            tabIndex={-1}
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
