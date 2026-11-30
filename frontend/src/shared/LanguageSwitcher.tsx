import { Icon } from "./Icons.tsx";
import { useI18n } from "./useI18n.ts";

export function LanguageSwitcher() {
  const { locale, setLocale, t } = useI18n();

  return (
    <div aria-label={t("language")} className="language-switch" role="group">
      <Icon name="globe" />
      <button
        aria-pressed={locale === "en"}
        className={locale === "en" ? "language-switch__active" : ""}
        onClick={() => setLocale("en")}
        type="button"
      >
        EN
      </button>
      <span aria-hidden="true">/</span>
      <button
        aria-pressed={locale === "es"}
        className={locale === "es" ? "language-switch__active" : ""}
        onClick={() => setLocale("es")}
        type="button"
      >
        ES
      </button>
    </div>
  );
}
