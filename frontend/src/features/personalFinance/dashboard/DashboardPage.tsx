import { useLocation } from "react-router-dom";
import { useAuth } from "../../auth/useAuth.ts";
import { PageHeader } from "../../../shared/PageHeader.tsx";
import { useDashboard } from "./hooks/useDashboard.ts";
import { EvolutionControls } from "./components/EvolutionControls.tsx";
import { EvolutionCard } from "./components/EvolutionCard.tsx";
import { NetWorthCard } from "./components/NetWorthCard.tsx";
import { BudgetProgressCard } from "./components/BudgetProgressCard.tsx";
import { AccountsList } from "./components/AccountsList.tsx";
import { RecentMovements } from "./components/RecentMovements.tsx";
import { GoalDialog } from "./components/GoalDialog.tsx";

export function DashboardPage() {
  const { activeWorkspaceId } = useAuth();
  const { pathname } = useLocation();
  return (
    <DashboardWorkspace
      activeWorkspaceId={activeWorkspaceId}
      key={activeWorkspaceId ?? "no-workspace"}
      pathname={pathname}
    />
  );
}

function DashboardWorkspace({
  activeWorkspaceId,
  pathname,
}: {
  activeWorkspaceId: string | null;
  pathname: string;
}) {
  const dashboard = useDashboard(activeWorkspaceId, pathname);
  const { data, error, isEvolutionPage, goalDialogOpen, t } = dashboard;

  return (
    <div
      className={`dashboard-page${isEvolutionPage ? " dashboard-page--evolution" : " dashboard-page--home"}`}
      tabIndex={0}
    >
      {isEvolutionPage && (
        <PageHeader description={t("dashboardSubtitle")} title={t("evolution")} />
      )}
      {isEvolutionPage && <EvolutionControls {...dashboard} />}
      {!activeWorkspaceId ? (
        <p className="dashboard-message">{t("noWorkspaceSelected")}</p>
      ) : error ? (
        <p className="dashboard-message dashboard-message--error" role="alert">
          {error}
        </p>
      ) : !data ? (
        <p className="dashboard-message" aria-live="polite">
          {t("loadingDashboard")}
        </p>
      ) : isEvolutionPage ? (
        <EvolutionCard {...dashboard} data={data} />
      ) : (
        <>
          <NetWorthCard {...dashboard} data={data} />
          <BudgetProgressCard {...dashboard} data={data} />
          <AccountsList {...dashboard} />
          <RecentMovements {...dashboard} data={data} />
        </>
      )}
      {goalDialogOpen && <GoalDialog {...dashboard} />}
    </div>
  );
}
