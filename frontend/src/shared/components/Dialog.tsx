import type { ReactNode } from "react";
import styles from "./Dialog.module.css";

type DialogLabel =
  | { label: string; labelledBy?: never }
  | { label?: never; labelledBy: string };

export function Dialog({
  children,
  className,
  backdropClassName,
  label,
  labelledBy,
  onClose,
  dismissDisabled = false,
}: DialogLabel & {
  children: ReactNode;
  className?: string;
  backdropClassName?: string;
  onClose: () => void;
  dismissDisabled?: boolean;
}) {
  return (
    <div
      className={[styles.backdrop, backdropClassName].filter(Boolean).join(" ")}
      onClick={(event) => {
        if (event.target === event.currentTarget && !dismissDisabled) {
          onClose();
        }
      }}
    >
      <section
        aria-label={label}
        aria-labelledby={labelledBy}
        aria-modal="true"
        className={[styles.dialog, className].filter(Boolean).join(" ")}
        role="dialog"
      >
        {children}
      </section>
    </div>
  );
}
