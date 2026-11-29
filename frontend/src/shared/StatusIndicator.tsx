import type { BackendStatus } from "./useBackendStatus.ts";

type StatusIndicatorProps = {
  status: BackendStatus;
  label: string;
  statusLabel: string;
};

export function StatusIndicator({
  status,
  label,
  statusLabel,
}: StatusIndicatorProps) {
  return (
    <span
      aria-label={statusLabel}
      className={`status-indicator status-indicator--${status}`}
      role="status"
    >
      <span className="status-indicator__dot" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
