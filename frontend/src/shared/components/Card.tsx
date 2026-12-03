import type { ComponentPropsWithoutRef } from "react";

import styles from "./Card.module.css";

type CardProps = ComponentPropsWithoutRef<"section"> & {
  as?: "article" | "section";
};

export function Card({ as: Tag = "section", className, ...props }: CardProps) {
  return <Tag {...props} className={[styles.surface, className].filter(Boolean).join(" ")} />;
}
