import { useEffect, useMemo, useState } from "react";

import { apiRequest } from "../../auth/apiClient.ts";
import { Icon } from "../../../shared/Icons.tsx";
import type { TranslationKey } from "../../../shared/i18nContext.ts";
import { useI18n } from "../../../shared/useI18n.ts";
import { formatExactMoney } from "../shared/presentation/accountPresentation.ts";
import type { AccountRecord } from "../shared/presentation/accountPresentation.ts";
import {
  accountEffect,
  monthRange,
  movementKind,
  shiftMonth,
  sumDecimals,
} from "../shared/presentation/accountMovements.ts";
import type { MovementKind } from "../shared/presentation/accountMovements.ts";
import { BankLogo, findBankBrand } from "./bankBrands.tsx";
import { BankPicker } from "./BankPicker.tsx";
import { usePersonalFinanceRefresh } from "../shared/hooks/personalFinanceRefresh.ts";
import { formatMonth } from "../shared/presentation/budgetPresentation.ts";

type Entry = {
  id: string;
  effective_date: string;
  description: string;
  reversal_of_id: string | null;
  postings: {
    id: string;
    account_id: string;
    account_type: string;
    amount: string;
  }[];
};

type Tab = "all" | MovementKind;

const tabs: { id: Tab; label: TranslationKey }[] = [
  { id: "all", label: "tabAll" },
  { id: "income", label: "tabIncome" },
  { id: "expense", label: "tabExpense" },
  { id: "transfer", label: "tabTransfer" },
];

function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export function AccountMovementsDialog({
  account,
  balance,
  currencyCode,
  hidden,
  minorUnit,
  onClose,
  workspaceId,
}: {
  account: AccountRecord;
  balance: string;
  currencyCode: string;
  hidden: boolean;
  minorUnit: number;
  onClose: () => void;
  workspaceId: string;
}) {
  const { locale, t } = useI18n();
  const [month, setMonth] = useState(currentMonth);
  const [tab, setTab] = useState<Tab>("all");
  const [pickingIcon, setPickingIcon] = useState(false);
  const [iconError, setIconError] = useState(false);
  const { refresh } = usePersonalFinanceRefresh();
  const [loaded, setLoaded] = useState<{
    key: string;
    entries: Entry[] | null;
  } | null>(null);
  const key = `${account.id}:${month}`;

  useEffect(() => {
    const controller = new AbortController();
    const { from, to } = monthRange(month);
    const query = new URLSearchParams({
      limit: "500",
      offset: "0",
      account_id: account.id,
      date_from: from,
      date_to: to,
    });
    void apiRequest<Entry[]>(
      `/workspaces/${workspaceId}/entries?${query.toString()}`,
      { signal: controller.signal },
    )
      .then((entries) => setLoaded({ key, entries }))
      .catch(() => {
        if (!controller.signal.aborted) {
          setLoaded({ key, entries: null });
        }
      });
    return () => controller.abort();
  }, [account.id, key, month, workspaceId]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  async function changeIcon(institution: string) {
    setIconError(false);
    try {
      await apiRequest(`/workspaces/${workspaceId}/accounts/${account.id}`, {
        method: "PATCH",
        body: { name: account.name, institution: institution || null },
      });
      setPickingIcon(false);
      refresh();
    } catch {
      setIconError(true);
    }
  }

  const ready = loaded?.key === key;
  const rows = useMemo(
    () =>
      (ready ? (loaded.entries ?? []) : [])
        .map((entry) => ({
          entry,
          kind: movementKind(entry),
          amount: accountEffect(entry, account.id),
        }))
        .sort((a, b) =>
          b.entry.effective_date.localeCompare(a.entry.effective_date),
        ),
    [account.id, loaded, ready],
  );
  const visible = rows.filter((row) => tab === "all" || row.kind === tab);
  const income = sumDecimals(
    visible.filter((row) => !row.amount.startsWith("-")).map((row) => row.amount),
  );
  const expense = sumDecimals(
    visible.filter((row) => row.amount.startsWith("-")).map((row) => row.amount),
  );
  const net = sumDecimals([income, expense]);
  const brand = findBankBrand(account.institution);
  const money = (value: string, signed = false) => {
    if (hidden) {
      return "••••";
    }
    const text = formatExactMoney(value, currencyCode, locale, minorUnit);
    return signed && !value.startsWith("-") && !/^0(\.0+)?$/.test(value)
      ? `+${text}`
      : text;
  };
  const tone = (value: string) =>
    value.startsWith("-") ? "negative" : "positive";
  const localeName = locale === "es" ? "es-ES" : "en-US";

  return (
    <div className="account-movements-backdrop" onClick={onClose}>
      <section
        aria-label={account.name}
        aria-modal="true"
        className="account-movements"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <header className="account-movements__bar">
          <button aria-label={t("back")} onClick={onClose} type="button">
            <Icon name="chevron" />
          </button>
          <h2>{t("movements")}</h2>
        </header>

        <div className="account-movements__account">
          <button
            aria-label={t("accountIcon")}
            className="account-movements__logo"
            onClick={() => setPickingIcon((open) => !open)}
            type="button"
          >
            {brand ? (
              <BankLogo brand={brand} />
            ) : (
              <span aria-hidden="true">
                {account.name.trim().charAt(0).toUpperCase()}
              </span>
            )}
          </button>
          <div>
            <strong>{account.name}</strong>
            <span>
              {account.account_subtype
                ? t(account.account_subtype as TranslationKey)
                : t("account")}
            </span>
          </div>
          <strong className="account-movements__balance">
            {money(balance)}
          </strong>
        </div>

        {pickingIcon && (
          <div className="account-movements__picker">
            <BankPicker
              onChange={(institution) => void changeIcon(institution)}
              value={account.institution ?? ""}
            />
            {iconError && (
              <p className="form-error" role="alert">
                {t("accountActionFailed")}
              </p>
            )}
          </div>
        )}

        <div className="account-movements__tabs" role="tablist">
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

        <div className="account-movements__month">
          <div>
            <button
              aria-label={t("previousMonth")}
              onClick={() => setMonth(shiftMonth(month, -1))}
              type="button"
            >
              <Icon className="account-movements__prev" name="chevron" />
            </button>
            <strong>{`${formatMonth(month, locale, false)} ${month.slice(0, 4)}`}</strong>
            <button
              aria-label={t("nextMonth")}
              onClick={() => setMonth(shiftMonth(month, 1))}
              type="button"
            >
              <Icon name="chevron" />
            </button>
          </div>
          <span className={`account-movements__net account-movements__net--${tone(net)}`}>
            {money(net, true)}
          </span>
        </div>

        <div className="account-movements__head">
          <span>{t("date")}</span>
          <span>{t("concept")}</span>
          <span>{t("amount")}</span>
        </div>
        <div className="account-movements__list" tabIndex={0}>
          {!ready ? (
            <p>{t("loadingTransactions")}</p>
          ) : visible.length === 0 ? (
            <p>{t("noTransactions")}</p>
          ) : (
            visible.map(({ entry, kind, amount }) => (
              <div className="account-movements__row" key={entry.id}>
                <time dateTime={entry.effective_date}>
                  {new Intl.DateTimeFormat(localeName, {
                    day: "2-digit",
                    month: "short",
                    timeZone: "UTC",
                  }).format(new Date(`${entry.effective_date}T00:00:00Z`))}
                </time>
                <span className={`account-movements__icon account-movements__icon--${kind}`}>
                  <Icon name={kind} />
                </span>
                <span className="account-movements__concept">
                  {entry.description}
                </span>
                <strong
                  className={`account-movements__amount account-movements__amount--${tone(amount)}`}
                >
                  {money(amount, true)}
                </strong>
              </div>
            ))
          )}
        </div>

        <footer className="account-movements__totals">
          <strong>
            {t("movementsCount").replace("{count}", String(visible.length))}
          </strong>
          <span className="account-movements__amount--positive">
            {money(income, true)}
          </span>
          <span className="account-movements__amount--negative">
            {money(expense)}
          </span>
          <span className={`account-movements__net account-movements__net--${tone(net)}`}>
            {money(net, true)}
          </span>
        </footer>
      </section>
    </div>
  );
}
