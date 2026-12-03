import { useI18n } from "../../../shared/useI18n.ts";
import { MoneySummary } from "../../../shared/components/MoneySummary.tsx";
import type { AccountSummary } from "../accountsTypes.ts";

export function AccountsSummary({ summary }: { summary: AccountSummary }) {
  const { locale, t } = useI18n();
  return (
    <MoneySummary
      label={t("accountOverview")}
      items={([
        ["assets", summary.assets],
        ["liabilities", summary.liabilities],
        ["netWorth", summary.net_worth],
      ] as const).map(([key, value]) => ({ key, label: t(key), value }))}
      currencyCode={summary.currency_code}
      minorUnit={summary.currency_minor_unit}
      locale={locale}
    />
  );
}
