import { movementLabel, movementAmount } from "../dashboardHelpers.ts";
import type { DashboardState } from "../hooks/useDashboard.ts";
import type { DashboardData } from "../../../shared/types/dashboard.ts";
import { Card } from "../../../shared/components/Card.tsx";
import styles from "./RecentMovements.module.css";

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
    <Card className={styles.card}>
      <div className={styles.heading}>
        <h2>{t("recentMovements")}</h2>
        <span>
          {dateFormatter.format(new Date(`${data.date_from}T00:00:00Z`))}
          {" – "}
          {dateFormatter.format(new Date(`${data.date_to}T00:00:00Z`))}
        </span>
      </div>
      {data.recent_entries.length === 0 ? (
        <p className={styles.empty}>
          {t("noRecentMovements")}
        </p>
      ) : (
        <div className={styles.list}>
          {data.recent_entries.map((entry) => (
            <article className={styles.row} key={entry.id}>
              <time dateTime={entry.effective_date}>
                {dateFormatter.format(
                  new Date(`${entry.effective_date}T00:00:00Z`),
                )}
              </time>
              <span className={styles.description}>
                {entry.description}
              </span>
              <span className={styles.type}>
                {t(movementLabel(entry))}
              </span>
              <strong>{money(movementAmount(entry))}</strong>
            </article>
          ))}
        </div>
      )}
    </Card>
  );
}
