import { NavLink } from "react-router-dom";

import { Icon } from "./Icons.tsx";
import { navigationGroups } from "./navigation.ts";
import { useI18n } from "./useI18n.ts";

export function BottomNavigation() {
  const { t } = useI18n();
  const items = navigationGroups.flatMap((group) => group.items);

  return (
    <nav aria-label={t("mainNavigation")} className="bottom-navigation">
      {items.map((item) => (
        <NavLink
          aria-label={t(item.id)}
          className={({ isActive }) =>
            `bottom-navigation__link${isActive ? " bottom-navigation__link--active" : ""}`
          }
          end
          key={item.id}
          to={item.path}
        >
          <Icon name={item.icon} />
          <span>{t(item.id)}</span>
        </NavLink>
      ))}
    </nav>
  );
}
