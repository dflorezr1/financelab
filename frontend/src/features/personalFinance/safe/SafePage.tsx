import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { useAuth } from "../../auth/useAuth.ts";
import { apiRequest } from "../../auth/apiClient.ts";
import { Icon } from "../../../shared/Icons.tsx";
import type { TranslationKey } from "../../../shared/i18nContext.ts";
import { useI18n } from "../../../shared/useI18n.ts";
import { useAmountVisibility } from "../shared/hooks/amountVisibility.tsx";
import {
  monthRange,
  movementKind,
  shiftMonth,
  sumDecimals,
} from "../shared/presentation/accountMovements.ts";
import type { MovementKind } from "../shared/presentation/accountMovements.ts";
import { AccountMovementsDialog } from "../accounts/AccountMovementsDialog.tsx";
import { formatExactMoney } from "../shared/presentation/accountPresentation.ts";
import type { AccountRecord } from "../shared/presentation/accountPresentation.ts";
import { loadAccountOverview } from "../accounts/accountsApi.ts";
import type { AccountOverview } from "../accounts/accountsApi.ts";
import { SafeDialog } from "./SafeDialog.tsx";
import {
  isSafeAccount,
  isSafeCashAccount,
  safeMovementAmount,
} from "../shared/presentation/safePresentation.ts";
import { usePersonalFinanceRefresh } from "../shared/hooks/personalFinanceRefresh.ts";

type Entry = {
  id: string;
  effective_date: string;
  description: string;
  reversal_of_id: string | null;
  postings: {
    account_id: string;
    account_type: string;
    amount: string;
  }[];
};

type SafeRow = {
  entry: Entry;
  kind: MovementKind;
  amount: string;
  account: AccountRecord;
};

type Tab = "all" | "gold" | "cash" | "transfer";

const tabs: { id: Tab; label: TranslationKey }[] = [
  { id: "all", label: "tabAll" },
  { id: "gold", label: "goldCounter" },
  { id: "cash", label: "cashCounter" },
  { id: "transfer", label: "tabTransfer" },
];

function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

async function loadEntries(
  workspaceId: string,
  month: string,
  signal: AbortSignal,
): Promise<Entry[]> {
  const { from, to } = monthRange(month);
  const entries: Entry[] = [];
  let offset = 0;
  while (true) {
    const query = new URLSearchParams({
      date_from: from,
      date_to: to,
      limit: "500",
      offset: String(offset),
    });
    const page = await apiRequest<Entry[]>(
      `/workspaces/${workspaceId}/entries?${query.toString()}`,
      { signal },
    );
    entries.push(...page);
    if (page.length < 500) {
      return entries;
    }
    offset += page.length;
  }
}

export function SafePage() {
  const navigate = useNavigate();
  const { activeWorkspaceId } = useAuth();
  const { locale, t } = useI18n();
  const { amountsHidden } = useAmountVisibility();
  const { refreshKey } = usePersonalFinanceRefresh();
  const [month, setMonth] = useState(currentMonth);
  const [tab, setTab] = useState<Tab>("all");
  const [loaded, setLoaded] = useState<{
    key: string;
    overview: AccountOverview;
    entries: Entry[];
  } | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [editingGold, setEditingGold] = useState(false);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);

  const requestKey = `${activeWorkspaceId ?? ""}:${month}:${refreshKey}`;
  const ready = loaded?.key === requestKey;
  const loadFailed = failedKey === requestKey;
  const overview = ready ? loaded.overview : null;
  const entries = ready ? loaded.entries : [];
  const balances = new Map(
    overview?.summary.balances.map(({ account_id, balance }) => [
      account_id,
      balance,
    ]) ?? [],
  );
  const safeAccounts =
    overview?.accounts.filter(
      (account) => isSafeAccount(account) && !account.archived,
    ) ?? [];
  const cashAccounts = safeAccounts.filter(isSafeCashAccount);
  const goldAccounts = safeAccounts.filter((account) => !isSafeCashAccount(account));
  const cash = cashAccounts[0] ?? null;
  const gold = goldAccounts[0] ?? null;
  const cashBalance = sumDecimals(
    cashAccounts.map((account) => balances.get(account.id) ?? "0"),
  );
  const goldBalance = sumDecimals(
    goldAccounts.map((account) => balances.get(account.id) ?? "0"),
  );
  const total = sumDecimals([cashBalance, goldBalance]);
  const accountById = new Map(safeAccounts.map((account) => [account.id, account]));
  const safeAccountIds = safeAccounts.map((account) => account.id);
  const rows = entries
    .map((entry) => {
      const account = entry.postings
        .map((posting) => accountById.get(posting.account_id))
        .find((item): item is AccountRecord => item !== undefined);
      if (!account) {
        return null;
      }
      return {
        entry,
        kind: movementKind(entry),
        amount: safeMovementAmount(entry, safeAccountIds),
        account,
      };
    })
    .filter((row): row is SafeRow => row !== null)
    .sort((a, b) =>
      b.entry.effective_date.localeCompare(a.entry.effective_date),
    );
  const visible = rows.filter((row) => {
    if (tab === "all") {
      return true;
    }
    if (tab === "transfer") {
      return row.kind === "transfer";
    }
    return row.kind !== "transfer" &&
      (tab === "cash"
        ? isSafeCashAccount(row.account)
        : !isSafeCashAccount(row.account));
  });
  const income = sumDecimals(
    visible.filter((row) => !row.amount.startsWith("-")).map((row) => row.amount),
  );
  const expense = sumDecimals(
    visible.filter((row) => row.amount.startsWith("-")).map((row) => row.amount),
  );
  const net = sumDecimals([income, expense]);
  const selectedAccount =
    safeAccounts.find((account) => account.id === selectedAccountId) ?? null;
  const currencyCode = overview?.summary.currency_code ?? "EUR";
  const minorUnit = overview?.summary.currency_minor_unit ?? 2;
  const money = (amount: string, signed = false) => {
    if (amountsHidden) {
      return "••••";
    }
    const formatted = formatExactMoney(amount, currencyCode, locale, minorUnit);
    return signed && !amount.startsWith("-") && !/^0(\.0+)?$/.test(amount)
      ? `+${formatted}`
      : formatted;
  };
  const tone = (amount: string) => amount.startsWith("-") ? "negative" : "positive";
  const localeName = locale === "es" ? "es-ES" : "en-US";

  useEffect(() => {
    if (!activeWorkspaceId) {
      return;
    }
    const controller = new AbortController();
    void Promise.all([
      loadAccountOverview(activeWorkspaceId, controller.signal),
      loadEntries(activeWorkspaceId, month, controller.signal),
    ])
      .then(([nextOverview, nextEntries]) => {
        setLoaded({
          key: requestKey,
          overview: nextOverview,
          entries: nextEntries,
        });
        setFailedKey((current) => current === requestKey ? null : current);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setFailedKey(requestKey);
        }
      });
    return () => controller.abort();
  }, [activeWorkspaceId, month, refreshKey, requestKey]);

  if (!activeWorkspaceId) {
    return <p className="dashboard-message">{t("noWorkspaceSelected")}</p>;
  }

  return (
    <section className="safe-page">
      <header className="safe-page__header">
        <button
          aria-label={t("back")}
          className="safe-page__back"
          onClick={() => navigate("/personal-finance")}
          type="button"
        >
          <Icon name="chevron" />
        </button>
        <h1>{t("safeBox")}</h1>
        <span className="safe-page__header-actions">
          <Icon name="search" />
          <Icon name="tag" />
        </span>
      </header>

      {loadFailed && (
        <p className="dashboard-message dashboard-message--error" role="alert">
          {t("dashboardLoadFailed")}
        </p>
      )}
      {!ready && !loadFailed && (
        <p aria-live="polite" className="dashboard-message">
          {t("loadingAccounts")}
        </p>
      )}

      {ready && (
        <>
          <section aria-label={t("safeValueTotal")} className="safe-page__total">
            <Icon name="safe" />
            <div>
              <span>{t("safeValueTotal")}</span>
              <strong>{money(total)}</strong>
            </div>
          </section>

          <section aria-label={t("safeBox")} className="safe-page__holdings">
            <article className="safe-page__holding safe-page__holding--gold">
              <Icon name="spark" />
              <div>
                <h2>{t("goldCounter")}</h2>
                <strong>{money(goldBalance)}</strong>
              </div>
              {gold && (
                <button
                  aria-label={t("updateGold")}
                  className="safe-page__edit"
                  onClick={() => setEditingGold(true)}
                  type="button"
                >
                  <Icon name="edit" />
                </button>
              )}
            </article>
            <article className="safe-page__holding">
              <Icon name="cash" />
              <div>
                <h2>{t("cashCounter")}</h2>
                <strong>{money(cashBalance)}</strong>
              </div>
            </article>
          </section>

          <section aria-labelledby="safe-page-movements" className="safe-page__movements">
            <h2 id="safe-page-movements">{t("movements")}</h2>
            <div aria-label={t("movements")} className="safe-page__tabs" role="tablist">
              {tabs.map((item) => (
                <button
                  aria-selected={tab === item.id}
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  role="tab"
                  type="button"
                >
                  {t(item.label)}
                </button>
              ))}
            </div>
            <div className="safe-page__month">
              <button
                aria-label={t("previousMonth")}
                onClick={() => setMonth((value) => shiftMonth(value, -1))}
                type="button"
              >
                <Icon className="safe-page__previous" name="chevron" />
              </button>
              <strong>
                {new Intl.DateTimeFormat(localeName, {
                  month: "long",
                  year: "numeric",
                  timeZone: "UTC",
                }).format(new Date(`${month}-01T00:00:00Z`))}
              </strong>
              <button
                aria-label={t("nextMonth")}
                onClick={() => setMonth((value) => shiftMonth(value, 1))}
                type="button"
              >
                <Icon name="chevron" />
              </button>
              <span className={`safe-page__net safe-page__net--${tone(net)}`}>
                {money(net, true)}
              </span>
            </div>

            <div className="safe-page__table">
              <div className="safe-page__table-head">
                <span>{t("date")}</span>
                <span>{t("concept")}</span>
                <span>{t("accountTypeLabel")}</span>
                <span>{t("amount")}</span>
              </div>
              {!ready ? (
                <p>{t("loadingTransactions")}</p>
              ) : visible.length === 0 ? (
                <p>{t("noTransactions")}</p>
              ) : (
                visible.map((row) => {
                  const category =
                    row.kind === "transfer"
                      ? "tabTransfer"
                      : isSafeCashAccount(row.account)
                        ? "cashCounter"
                        : "goldCounter";
                  return (
                    <div className="safe-page__row" key={row.entry.id}>
                      <time dateTime={row.entry.effective_date}>
                        {new Intl.DateTimeFormat(localeName, {
                          day: "2-digit",
                          month: "short",
                          timeZone: "UTC",
                        }).format(new Date(`${row.entry.effective_date}T00:00:00Z`))}
                      </time>
                      <span className="safe-page__row-icon">
                        <Icon
                          name={
                            row.kind === "transfer"
                              ? "transfer"
                              : isSafeCashAccount(row.account)
                                ? "cash"
                                : "spark"
                          }
                        />
                      </span>
                      <span className="safe-page__concept">{row.entry.description}</span>
                      <span className={`safe-page__category safe-page__category--${category}`}>
                        {t(category)}
                      </span>
                      <strong className={`safe-page__amount safe-page__amount--${tone(row.amount)}`}>
                        {money(row.amount, true)}
                      </strong>
                    </div>
                  );
                })
              )}
            </div>
            <footer className="safe-page__totals">
              <strong>{t("movementsCount").replace("{count}", String(visible.length))}</strong>
              <span className="safe-page__amount--positive">{money(income, true)}</span>
              <span className="safe-page__amount--negative">{money(expense, true)}</span>
              <strong className={`safe-page__net safe-page__net--${tone(net)}`}>
                {money(net, true)}
              </strong>
            </footer>
          </section>
        </>
      )}

      {editingGold && overview && (
        <SafeDialog
          cash={
            cash
              ? { account: cash, balance: balances.get(cash.id) ?? "0" }
              : null
          }
          currencyCode={currencyCode}
          gold={
            gold
              ? { account: gold, balance: balances.get(gold.id) ?? "0" }
              : null
          }
          hidden={amountsHidden}
          minorUnit={minorUnit}
          onClose={() => setEditingGold(false)}
          onOpenMovements={(accountId) => {
            setEditingGold(false);
            setSelectedAccountId(accountId);
          }}
          workspaceId={activeWorkspaceId}
        />
      )}
      {selectedAccount && (
        <AccountMovementsDialog
          account={selectedAccount}
          balance={balances.get(selectedAccount.id) ?? "0"}
          currencyCode={currencyCode}
          hidden={amountsHidden}
          minorUnit={minorUnit}
          onClose={() => setSelectedAccountId(null)}
          workspaceId={activeWorkspaceId}
        />
      )}
    </section>
  );
}
