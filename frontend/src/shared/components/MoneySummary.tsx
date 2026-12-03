import type { Locale } from "../i18nContext.ts";
import { MoneyAmount } from "./MoneyAmount.tsx";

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
    <section aria-label={label} className="accounts-summary">
      {items.map((item) => (
        <article className="surface accounts-summary__card" key={item.key}>
          <p>{item.label}</p>
          <strong>
            <MoneyAmount
              value={item.value}
              currencyCode={currencyCode}
              locale={locale}
              minorUnit={minorUnit}
              hidden={hidden}
            />
          </strong>
        </article>
      ))}
    </section>
  );
}
