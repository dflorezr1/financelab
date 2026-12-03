import { useAuth } from "../auth/useAuth.ts";
import { PageHeader } from "../../shared/PageHeader.tsx";
import { EvolutionControls } from "./components/EvolutionControls.tsx";
import { EvolutionCard } from "./components/EvolutionCard.tsx";
import { useEvolution } from "./hooks/useEvolution.ts";

export function EvolutionPage() {
  const { activeWorkspaceId } = useAuth();
  return (
    <EvolutionWorkspace
      activeWorkspaceId={activeWorkspaceId}
      key={activeWorkspaceId ?? "no-workspace"}
    />
  );
}

function EvolutionWorkspace({ activeWorkspaceId }: { activeWorkspaceId: string | null }) {
  const evolution = useEvolution(activeWorkspaceId);
  const { data, error, t } = evolution;

  return (
    <div className="dashboard-page dashboard-page--evolution" tabIndex={0}>
      <PageHeader description={t("dashboardSubtitle")} title={t("evolution")} />
      <EvolutionControls {...evolution} />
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
      ) : (
        <EvolutionCard {...evolution} data={data} />
      )}
    </div>
  );
}
