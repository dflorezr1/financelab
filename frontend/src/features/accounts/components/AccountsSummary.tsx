import { useI18n } from "../../../shared/useI18n.ts";
import { Card } from "../../../shared/components/Card.tsx";
import { MoneyAmount } from "../../../shared/components/MoneyAmount.tsx";
import { useAmountVisibility } from "../../../shared/hooks/useAmountVisibility.ts";
import type { AccountSummary } from "../accountsTypes.ts";
import styles from "./AccountsSummary.module.css";

export function AccountsSummary({ summary }: { summary: AccountSummary }) {
  const { locale, t } = useI18n();
  const { amountsHidden } = useAmountVisibility();
  return (
    <Card aria-label={t("accountOverview")} className={styles.summary}>
      {([
        ["assets", summary.assets],
        ["liabilities", summary.liabilities],
        ["netWorth", summary.net_worth],
      ] as const).map(([key, value]) => (
        <div className={styles.item} key={key}>
          <span>{t(key)}</span>
          <strong>
            <MoneyAmount
              value={value}
              currencyCode={summary.currency_code}
              minorUnit={summary.currency_minor_unit}
              locale={locale}
              hidden={amountsHidden}
            />
          </strong>
        </div>
      ))}
    </Card>
  );
}
