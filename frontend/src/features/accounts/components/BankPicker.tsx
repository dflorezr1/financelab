import { useState } from "react";

import { useI18n } from "../../../shared/useI18n.ts";
import { BankLogo } from "../../../shared/components/BankLogo.tsx";
import { findBankBrand, searchBankBrands } from "../bankBrands.tsx";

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
      className="accounts-form__field bank-picker"
      role="group"
    >
      <span>{t("accountIcon")}</span>
      <input
        autoComplete="off"
        onChange={(event) => setQuery(event.target.value)}
        placeholder={t("searchBank")}
        type="search"
        value={query}
      />
      <div className="bank-picker__grid">
        {searchBankBrands(query).map((brand) => (
          <button
            aria-pressed={selected?.id === brand.id}
            className="bank-picker__option"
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
            className="bank-picker__option"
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
