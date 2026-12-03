import { Icon } from "./Icons.tsx";
import type { IconName } from "./Icons.tsx";
import styles from "./EmptyState.module.css";

type EmptyStateProps = {
  icon: IconName;
  title: string;
  description: string;
  compact?: boolean;
};

export function EmptyState({
  icon,
  title,
  description,
  compact = false,
}: EmptyStateProps) {
  return (
    <div className={`${styles.empty} empty-state${compact ? ` ${styles.compact}` : ""}`}>
      <span className={styles.icon}>
        <Icon name={icon} />
      </span>
      <h3 className={styles.title}>{title}</h3>
      <p className={styles.description}>{description}</p>
    </div>
  );
}
