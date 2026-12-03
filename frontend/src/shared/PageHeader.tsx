import type { ReactNode } from "react";
import styles from "./PageHeader.module.css";

type PageHeaderProps = {
  eyebrow?: string;
  title: string;
  description: string;
  actions?: ReactNode;
};

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: PageHeaderProps) {
  return (
    <header className={`${styles.header} page-header`}>
      <div>
        {eyebrow && <p className={`${styles.eyebrow} page-header__eyebrow`}>{eyebrow}</p>}
        <h1 className={`${styles.title} page-header__title`}>{title}</h1>
        <p className={`${styles.description} page-header__description`}>{description}</p>
      </div>
      {actions && <div className={styles.actions}>{actions}</div>}
    </header>
  );
}
