import { NavLink } from "react-router-dom";

import { Icon } from "../../shared/Icons.tsx";
import { navigationItems } from "../../shared/navigation.ts";
import { useI18n } from "../../shared/useI18n.ts";
import styles from "./BottomNavigation.module.css";

export function BottomNavigation() {
  const { t } = useI18n();
  return (
    <nav aria-label={t("mainNavigation")} className={styles.navigation}>
      {navigationItems.map((item) => (
        <NavLink
          aria-label={t(item.id)}
          className={({ isActive }) =>
            `${styles.link}${isActive ? ` ${styles.active}` : ""}`
          }
          end
          key={item.id}
          to={item.path}
        >
          <span className={styles.item}>
            <Icon name={item.icon} />
            <span>{t(item.id)}</span>
          </span>
        </NavLink>
      ))}
    </nav>
  );
}
