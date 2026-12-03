import { useAuth } from "../auth/useAuth.ts";
import { LoadingMessage } from "../../shared/components/Loading.tsx";
import { EvolutionControls } from "./components/EvolutionControls.tsx";
import { EvolutionCard } from "./components/EvolutionCard.tsx";
import { useEvolution } from "./hooks/useEvolution.ts";
import styles from "./EvolutionPage.module.css";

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
    <div className={styles.page} tabIndex={0}>
      <h1 className={styles.title}>{t("evolution")}</h1>
      <EvolutionControls {...evolution} />
      {!activeWorkspaceId ? (
        <p className={styles.message}>{t("noWorkspaceSelected")}</p>
      ) : error ? (
        <p className={`${styles.message} ${styles.error}`} role="alert">
          {error}
        </p>
      ) : !data ? (
        <LoadingMessage className={styles.message} text={t("loadingDashboard")} />
      ) : (
        <EvolutionCard {...evolution} data={data} />
      )}
    </div>
  );
}
