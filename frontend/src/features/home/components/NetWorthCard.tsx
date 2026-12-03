import { Icon } from "../../../shared/Icons.tsx";
import { SavingsGoalCard } from "./SavingsGoalCard.tsx";
import type { DashboardState } from "../hooks/useDashboard.ts";
import type { DashboardData } from "../../../shared/types/dashboard.ts";

export function NetWorthCard({
  t,
  amountsHidden,
  toggleAmountsHidden,
  money,
  homeSparkline,
  goalProgress,
  goalTarget,
  goalNotice,
  openGoalEditor,
  data,
}: Pick<
  DashboardState,
  "t"
  | "amountsHidden"
  | "toggleAmountsHidden"
  | "money"
  | "homeSparkline"
  | "goalProgress"
  | "goalTarget"
  | "goalNotice"
  | "openGoalEditor"
> & { data: DashboardData }) {
  return (
    <section
      aria-labelledby="total-assets-title"
      className="dashboard-net-worth"
    >
      <div className="dashboard-net-worth__heading">
        <p id="total-assets-title">{t("registeredWealth")}</p>
        <button
          aria-label={t(amountsHidden ? "showAmounts" : "hideAmounts")}
          aria-pressed={amountsHidden}
          className="dashboard-net-worth__visibility"
          onClick={toggleAmountsHidden}
          type="button"
        >
          <Icon name={amountsHidden ? "eyeOff" : "eye"} />
        </button>
      </div>
      <div className="dashboard-net-worth__value">
        <strong>{money(data.net_worth)}</strong>
        {homeSparkline && (
          <svg
            aria-hidden="true"
            className="dashboard-net-worth__sparkline"
            preserveAspectRatio="none"
            viewBox="0 0 80 28"
          >
            <polyline points={homeSparkline} />
          </svg>
        )}
      </div>
      {goalProgress && (
        <SavingsGoalCard
          t={t}
          money={money}
          goalTarget={goalTarget}
          goalNotice={goalNotice}
          openGoalEditor={openGoalEditor}
          goalProgress={goalProgress}
        />
      )}
    </section>
  );
}
