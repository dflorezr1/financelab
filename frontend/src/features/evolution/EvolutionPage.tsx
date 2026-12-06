import { LoadingMessage } from "../../shared/components/Loading.tsx";
import { EvolutionControls } from "./components/EvolutionControls.tsx";
import { EvolutionCard } from "./components/EvolutionCard.tsx";
import { useEvolution } from "./hooks/useEvolution.ts";
import styles from "./EvolutionPage.module.css";

export function EvolutionPage() {
  const evolution = useEvolution();

  const { data, error, loading, t } = evolution;

  return (
    <div className={styles.page} tabIndex={0}>
      <h1 className={styles.title}>{t("evolution")}</h1>

      <EvolutionControls {...evolution} />

      {error ? (
        <p className={`${styles.message} ${styles.error}`} role="alert">
          {error}
        </p>
      ) : loading ? (
        <LoadingMessage
          className={styles.message}
          text={t("loadingDashboard")}
        />
      ) : data ? (
        <EvolutionCard {...evolution} data={data} />
      ) : null}
    </div>
  );
}
