import { Icon } from "../Icons.tsx";
import type { IconName } from "../Icons.tsx";
import styles from "./BankLogo.module.css";

export type BankLogoData = {
  icon?: IconName;
  mark: string;
  background: string;
  color: string;
};

export function BankLogo({ brand }: { brand: BankLogoData }) {
  return (
    <span
      aria-hidden="true"
      className={`${styles.logo} bank-logo`}
      data-long={brand.mark.length > 2 ? "true" : undefined}
      style={{ background: brand.background, color: brand.color }}
    >
      {brand.icon ? <Icon name={brand.icon} /> : brand.mark}
    </span>
  );
}
