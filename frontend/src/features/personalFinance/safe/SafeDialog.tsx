import { useState } from "react";

import { apiRequest } from "../../auth/apiClient.ts";
import { Icon } from "../../../shared/Icons.tsx";
import { useI18n } from "../../../shared/useI18n.ts";
import { sumDecimals } from "../shared/presentation/accountMovements.ts";
import { formatExactMoney } from "../shared/presentation/accountPresentation.ts";
import type { AccountRecord } from "../shared/presentation/accountPresentation.ts";
import { usePersonalFinanceRefresh } from "../shared/hooks/personalFinanceRefresh.ts";
import { decimalDifference, goldValue } from "../shared/presentation/safePresentation.ts";

type Holding = { account: AccountRecord; balance: string };

type GoldPreference = { grams: string; price: string };

function readGold(workspaceId: string): GoldPreference {
  try {
    const stored = JSON.parse(
      window.localStorage.getItem(`financelab:safe-gold:${workspaceId}`) ?? "",
    ) as Partial<GoldPreference>;
    return { grams: stored.grams ?? "", price: stored.price ?? "" };
  } catch {
    return { grams: "", price: "" };
  }
}

export function SafeDialog({
  cash,
  currencyCode,
  gold,
  hidden,
  minorUnit,
  onClose,
  onOpenMovements,
  workspaceId,
}: {
  cash: Holding | null;
  currencyCode: string;
  gold: Holding | null;
  hidden: boolean;
  minorUnit: number;
  onClose: () => void;
  onOpenMovements: (accountId: string) => void;
  workspaceId: string;
}) {
  const { locale, t } = useI18n();
  const { refresh } = usePersonalFinanceRefresh();
  const [stored] = useState(() => readGold(workspaceId));
  const [grams, setGrams] = useState(stored.grams);
  const [price, setPrice] = useState(stored.price);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const value = goldValue(grams, price);
  const money = (amount: string) =>
    hidden ? "••••" : formatExactMoney(amount, currencyCode, locale, minorUnit);
  const total = sumDecimals([cash?.balance ?? "0", gold?.balance ?? "0"]);

  async function updateGold() {
    if (!gold || value === null) {
      return;
    }
    setSaving(true);
    setFailed(false);
    try {
      const delta = decimalDifference(value, gold.balance);
      const increase = !delta.startsWith("-");
      const magnitude = delta.replace(/^-/, "");
      if (!/^0(\.0+)?$/.test(magnitude)) {
        const date = new Date();
        const effectiveDate = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
        await apiRequest(
          `/workspaces/${workspaceId}/${increase ? "income" : "expenses"}`,
          {
            method: "POST",
            headers: { "Idempotency-Key": crypto.randomUUID() },
            body: {
              effective_date: effectiveDate,
              description: t("goldAdjustment"),
              [increase ? "receiving_account_id" : "funding_account_id"]:
                gold.account.id,
              amount: magnitude.replace(/0+$/, "").replace(/\.$/, ""),
              category_id: null,
            },
          },
        );
      }
      window.localStorage.setItem(
        `financelab:safe-gold:${workspaceId}`,
        JSON.stringify({ grams, price }),
      );
      refresh();
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="budget-dialog-backdrop" onClick={onClose}>
      <section
        aria-label={t("safeBox")}
        aria-modal="true"
        className="budget-dialog safe-dialog"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <div className="budget-dialog__heading">
          <h2>{t("safeBox")}</h2>
          <button className="text-button" onClick={onClose} type="button">
            <Icon name="close" />
          </button>
        </div>
        <p className="safe-dialog__total">
          {t("safeTotal")} <strong>{money(total)}</strong>
        </p>

        {cash && (
          <article className="safe-dialog__counter">
            <span className="safe-dialog__icon">
              <Icon name="cash" />
            </span>
            <div>
              <h3>{t("cashCounter")}</h3>
              <strong>{money(cash.balance)}</strong>
            </div>
            <button
              className="secondary-button"
              onClick={() => onOpenMovements(cash.account.id)}
              type="button"
            >
              {t("viewMovements")}
            </button>
          </article>
        )}

        {gold && (
          <article className="safe-dialog__counter safe-dialog__counter--gold">
            <span className="safe-dialog__icon safe-dialog__icon--gold">
              <Icon name="spark" />
            </span>
            <div>
              <h3>{t("goldCounter")}</h3>
              <strong>{money(gold.balance)}</strong>
            </div>
            <button
              className="secondary-button"
              onClick={() => onOpenMovements(gold.account.id)}
              type="button"
            >
              {t("viewMovements")}
            </button>
            <label className="accounts-form__field">
              <span>{t("goldGrams")}</span>
              <input
                autoComplete="off"
                inputMode="decimal"
                onChange={(event) => setGrams(event.target.value)}
                value={grams}
              />
            </label>
            <label className="accounts-form__field">
              <span>{t("goldPricePerGram")}</span>
              <input
                autoComplete="off"
                inputMode="decimal"
                onChange={(event) => setPrice(event.target.value)}
                value={price}
              />
            </label>
            <p className="safe-dialog__value">
              {t("goldValue")}: <strong>{value === null ? "—" : money(value)}</strong>
            </p>
            {failed && (
              <p className="form-error" role="alert">
                {t("accountActionFailed")}
              </p>
            )}
            <button
              className="primary-button"
              disabled={saving || value === null}
              onClick={() => void updateGold()}
              type="button"
            >
              {saving ? t("saving") : t("updateGold")}
            </button>
          </article>
        )}
      </section>
    </div>
  );
}
