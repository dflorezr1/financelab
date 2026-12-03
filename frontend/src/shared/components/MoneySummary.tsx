import type { Locale } from "../i18nContext.ts";
import { Card } from "./Card.tsx";
import { MoneyAmount } from "./MoneyAmount.tsx";
import styles from "./MoneySummary.module.css";

export function MoneySummary({
  label,
  items,
  currencyCode,
  minorUnit,
  locale,
  hidden = false,
}: {
  label: string;
  items: { key: string; label: string; value: string }[];
  currencyCode: string;
  minorUnit: number;
  locale: Locale;
  hidden?: boolean;
}) {
  return (
    <section aria-label={label} className={`${styles.summary} accounts-summary`}>
      {items.map((item) => (
        <Card as="article" className={styles.card} key={item.key}>
          <p className={styles.label}>{item.label}</p>
          <strong className={styles.value}>
            <MoneyAmount
              value={item.value}
              currencyCode={currencyCode}
              locale={locale}
              minorUnit={minorUnit}
              hidden={hidden}
            />
          </strong>
        </Card>
      ))}
    </section>
  );
}
