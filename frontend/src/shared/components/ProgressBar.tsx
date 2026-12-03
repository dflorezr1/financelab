import styles from "./ProgressBar.module.css";

export function ProgressBar({
  as: Tag,
  label,
  value,
  valueText,
  className,
  fillClassName,
}: {
  as: "div" | "span";
  label: string;
  value: string | number;
  valueText?: string;
  className?: string;
  fillClassName?: string;
}) {
  return (
    <Tag
      aria-label={label}
      aria-valuemax={100}
      aria-valuemin={0}
      aria-valuenow={Number(value)}
      aria-valuetext={valueText}
      className={[styles.track, className].filter(Boolean).join(" ")}
      role="progressbar"
    >
      <span className={[styles.fill, fillClassName].filter(Boolean).join(" ")} style={{ width: `${value}%` }} />
    </Tag>
  );
}
