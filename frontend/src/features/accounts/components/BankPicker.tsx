import { useState } from "react";

import { useI18n } from "../../../shared/useI18n.ts";
import { BankLogo } from "../../../shared/components/BankLogo.tsx";
import { findBankBrand, searchBankBrands } from "../bankBrands.tsx";
import styles from "./BankPicker.module.css";

export function BankPicker({
  onChange,
  value,
}: {
  onChange: (institution: string) => void;
  value: string;
}) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const selected = findBankBrand(value);

  return (
    <div
      aria-label={t("accountIcon")}
      className={styles.picker}
      role="group"
    >
      <span>{t("accountIcon")}</span>
      <input
        autoComplete="off"
        aria-label={t("searchBank")}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={t("searchBank")}
        type="search"
        value={query}
      />
      <div className={styles.grid}>
        {searchBankBrands(query).map((brand) => (
          <button
            aria-pressed={selected?.id === brand.id}
            className={styles.option}
            key={brand.id}
            onClick={() => onChange(brand.label)}
            type="button"
          >
            <BankLogo brand={brand} />
            <span>{brand.label}</span>
          </button>
        ))}
        {!query && (
          <button
            aria-pressed={!selected}
            className={styles.option}
            onClick={() => onChange("")}
            type="button"
          >
            <BankLogo
              brand={{
                mark: "€",
                background: "var(--fl-color-selection)",
                color: "var(--fl-color-brand)",
              }}
            />
            <span>{t("otherBank")}</span>
          </button>
        )}
      </div>
    </div>
  );
}
