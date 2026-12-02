import { useI18n } from "./useI18n.ts";
import type { TranslationKey } from "./i18nContext.ts";
import type { ModuleId, NavigationItem } from "./navigation.ts";
import { EmptyState } from "./EmptyState.tsx";
import { PageHeader } from "./PageHeader.tsx";

type ModulePageProps = {
  module: ModuleId;
  item: NavigationItem;
};

const subtitles: Record<ModuleId, TranslationKey> = {
  home: "dashboardSubtitle",
  movements: "transactionsSubtitle",
  budget: "budgetSubtitle",
  evolution: "evolutionSubtitle",
  overview: "overviewSubtitle",
  personalFinance: "personalFinanceSubtitle",
  portfolio: "portfolioSubtitle",
  markets: "marketsSubtitle",
  research: "researchSubtitle",
  risk: "riskSubtitle",
  quantLab: "quantLabSubtitle",
  aiAssistant: "aiAssistantSubtitle",
  settings: "settingsSubtitle",
};

export function ModulePage({ module, item }: ModulePageProps) {
  const { t } = useI18n();
  const description = t("modulePreviewDescription").replace(
    "{module}",
    t(module),
  );

  return (
    <div className="module-page">
      <PageHeader title={t(module)} description={t(subtitles[module])} />
      <section className="surface module-page__surface">
        <div className="surface__topline">
          <span className="surface__overline">FINANCELAB / {item.path.slice(1) || "HOME"}</span>
          <span className="surface__placeholder-tag">
            <span className="surface__tag-dot" />
            {t("development")}
          </span>
        </div>
        <EmptyState
          description={description}
          icon={item.icon}
          title={t("modulePreviewTitle")}
        />
      </section>
    </div>
  );
}
