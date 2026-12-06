import { Icon } from "../../../shared/Icons.tsx";
import { SavingsGoalCard } from "./SavingsGoalCard.tsx";
import type { DashboardState } from "../hooks/useDashboard.ts";
import type { HomeData } from "../homeTypes.ts";
import styles from "./NetWorthCard.module.css";

type Props = Pick<
  DashboardState,
  | "t"
  | "amountsHidden"
  | "toggleAmountsHidden"
  | "money"
  | "homeSparkline"
  | "goalProgress"
  | "goalTarget"
  | "openGoalEditor"
> & {
  data: HomeData;
};

export function NetWorthCard({
  t,
  amountsHidden,
  toggleAmountsHidden,
  money,
  homeSparkline,
  goalProgress,
  goalTarget,
  openGoalEditor,
  data,
}: Props) {
  return (
    <section aria-labelledby="total-assets-title" className={styles.card}>
      <div className={styles.heading}>
        <p id="total-assets-title">{t("registeredWealth")}</p>

        <button
          aria-label={t(amountsHidden ? "showAmounts" : "hideAmounts")}
          aria-pressed={amountsHidden}
          className={styles.visibility}
          onClick={toggleAmountsHidden}
          type="button"
        >
          <Icon name={amountsHidden ? "eyeOff" : "eye"} />
        </button>
      </div>

      <div className={styles.value}>
        <strong>{money(data.net_worth)}</strong>

        {homeSparkline && !amountsHidden && (
          <svg
            aria-hidden="true"
            className={styles.sparkline}
            preserveAspectRatio="none"
            viewBox="0 0 80 28"
          >
            <polyline points={homeSparkline} />
          </svg>
        )}
      </div>

      <SavingsGoalCard
        t={t}
        money={money}
        goalTarget={goalTarget}
        openGoalEditor={openGoalEditor}
        goalProgress={goalProgress}
      />
    </section>
  );
}
