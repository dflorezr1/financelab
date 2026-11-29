import { Icon } from "./Icons.tsx";
import type { IconName } from "./Icons.tsx";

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
    <div className={`empty-state${compact ? " empty-state--compact" : ""}`}>
      <span className="empty-state__icon">
        <Icon name={icon} />
      </span>
      <h3>{title}</h3>
      <p>{description}</p>
    </div>
  );
}
