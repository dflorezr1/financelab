import { movementLabel, movementAmount } from "../dashboardHelpers.ts";
import type { DashboardState } from "../hooks/useDashboard.ts";
import type { DashboardData } from "../../../shared/types/dashboard.ts";

export function RecentMovements({
  t,
  dateFormatter,
  money,
  data,
}: Pick<
  DashboardState,
  "t"
  | "dateFormatter"
  | "money"
> & { data: DashboardData }) {
  return (
    <section className="panel dashboard-recent">
      <div className="dashboard-section-heading">
        <h2>{t("recentMovements")}</h2>
        <span>
          {dateFormatter.format(new Date(`${data.date_from}T00:00:00Z`))}
          {" – "}
          {dateFormatter.format(new Date(`${data.date_to}T00:00:00Z`))}
        </span>
      </div>
      {data.recent_entries.length === 0 ? (
        <p className="dashboard-chart__empty">
          {t("noRecentMovements")}
        </p>
      ) : (
        <div className="dashboard-recent__list">
          {data.recent_entries.map((entry) => (
            <article className="dashboard-recent__row" key={entry.id}>
              <time dateTime={entry.effective_date}>
                {dateFormatter.format(
                  new Date(`${entry.effective_date}T00:00:00Z`),
                )}
              </time>
              <span className="dashboard-recent__description">
                {entry.description}
              </span>
              <span className="dashboard-recent__type">
                {t(movementLabel(entry))}
              </span>
              <strong>{money(movementAmount(entry))}</strong>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
