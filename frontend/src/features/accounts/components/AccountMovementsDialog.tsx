import { useEffect, useState } from "react";

import { updateAccount } from "../accountsApi.ts";
import { Icon } from "../../../shared/Icons.tsx";
import type { TranslationKey } from "../../../shared/i18nContext.ts";
import { useI18n } from "../../../shared/useI18n.ts";
import type { AccountRecord } from "../../../shared/utils/accountPresentation.ts";
import { shiftMonth } from "../../../shared/utils/accountMovements.ts";
import { BankLogo } from "../../../shared/components/BankLogo.tsx";
import { findBankBrand } from "../bankBrands.tsx";
import { BankPicker } from "./BankPicker.tsx";
import { AccountMovementsList } from "./AccountMovementsList.tsx";
import { movementMoney, movementTabs as tabs, movementTone as tone } from "../accountsPresentation.ts";
import type { MovementTab } from "../accountsTypes.ts";
import { useAccountMovements } from "../hooks/useAccountMovements.ts";
import { usePersonalFinanceRefresh } from "../../../shared/hooks/personalFinanceRefresh.ts";
import { formatMonth } from "../../../shared/utils/budgetPresentation.ts";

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
  const [tab, setTab] = useState<MovementTab>("all");
  const [pickingIcon, setPickingIcon] = useState(false);
  const [iconError, setIconError] = useState(false);
  const { refresh } = usePersonalFinanceRefresh();
  const { ready, visible, income, expense, net } = useAccountMovements(workspaceId, account, month, tab);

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
      await updateAccount(workspaceId, account.id, account.name, institution || null);
      setPickingIcon(false);
      refresh();
    } catch {
      setIconError(true);
    }
  }

  const brand = findBankBrand(account.institution);
  const money = (value: string, signed = false) =>
    movementMoney(value, signed, hidden, currencyCode, locale, minorUnit);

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

        <AccountMovementsList ready={ready} visible={visible} money={money} />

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
