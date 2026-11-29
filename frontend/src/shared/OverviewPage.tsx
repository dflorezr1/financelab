import { EmptyState } from "./EmptyState.tsx";
import { Icon } from "./Icons.tsx";
import { useI18n } from "./useI18n.ts";
import { PageHeader } from "./PageHeader.tsx";

export function OverviewPage() {
  const { t } = useI18n();

  return (
    <div className="overview-page">
      <PageHeader title={t("overview")} description={t("overviewSubtitle")} />

      <section className="overview-grid" aria-label={t("overviewSection")}>
        <section className="surface overview-card overview-card--portfolio">
          <div className="overview-card__heading">
            <span className="overview-card__icon">
              <Icon name="portfolio" />
            </span>
            <h2>{t("portfolioValue")}</h2>
          </div>
          <p className="overview-card__value" aria-label={t("noPortfolio")}>
            <span>—</span>
          </p>
          <p className="overview-card__note">{t("noPortfolio")}</p>
          <div className="overview-card__rule" />
        </section>

        <section className="surface overview-card overview-card--markets">
          <div className="overview-card__heading">
            <span className="overview-card__icon">
              <Icon name="markets" />
            </span>
            <h2>{t("marketOverview")}</h2>
          </div>
          <div className="market-empty">
            <div className="market-empty__grid" aria-hidden="true" />
            <div className="market-empty__content">
              <span className="market-empty__mark">
                <Icon name="markets" />
              </span>
              <p>{t("noMarketData")}</p>
            </div>
          </div>
        </section>

        <section className="surface overview-card overview-card--activity">
          <div className="overview-card__heading">
            <span className="overview-card__icon">
              <Icon name="empty" />
            </span>
            <h2>{t("recentActivity")}</h2>
          </div>
          <EmptyState
            compact
            description={t("noActivity")}
            icon="empty"
            title={t("noActivity")}
          />
        </section>
      </section>
    </div>
  );
}
