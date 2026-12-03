import { Card } from "./Card.tsx";
import styles from "./Loading.module.css";

export function LoadingMessage({ className, text }: { className?: string; text: string }) {
  return <p className={[styles.message, className].filter(Boolean).join(" ")} aria-live="polite">{text}</p>;
}

export function LoadingPanel({ className, text }: { className?: string; text: string }) {
  return (
    <Card aria-live="polite" className={[styles.panel, className].filter(Boolean).join(" ")}>
      <p className={styles.text}>{text}</p>
    </Card>
  );
}
