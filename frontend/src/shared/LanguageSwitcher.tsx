import { Icon } from "./Icons.tsx";
import { useI18n } from "./useI18n.ts";
import styles from "./LanguageSwitcher.module.css";

export function LanguageSwitcher({ hideIconOnNarrow = false }: { hideIconOnNarrow?: boolean }) {
  const { locale, setLocale, t } = useI18n();

  return (
    <div aria-label={t("language")} className={`${styles.switcher} ${hideIconOnNarrow ? styles.hideIconOnNarrow : ""}`} role="group">
      <Icon name="globe" />
      <button
        aria-pressed={locale === "en"}
        onClick={() => setLocale("en")}
        type="button"
      >
        EN
      </button>
      <span aria-hidden="true">/</span>
      <button
        aria-pressed={locale === "es"}
        onClick={() => setLocale("es")}
        type="button"
      >
        ES
      </button>
    </div>
  );
}
