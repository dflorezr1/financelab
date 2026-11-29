import { NavLink } from "react-router-dom";

import { Icon } from "./Icons.tsx";
import { useI18n } from "./useI18n.ts";
import { navigationGroups } from "./navigation.ts";

type SidebarProps = {
  collapsed: boolean;
  mobileOpen: boolean;
  onToggleCollapsed: () => void;
  onCloseMobile: () => void;
};

export function Sidebar({
  collapsed,
  mobileOpen,
  onToggleCollapsed,
  onCloseMobile,
}: SidebarProps) {
  const { locale, setLocale, t } = useI18n();

  return (
    <>
      {mobileOpen && (
        <button
          aria-label={t("closeNavigation")}
          className="sidebar-backdrop"
          onClick={onCloseMobile}
          type="button"
        />
      )}
      <aside
        className={[
          "sidebar",
          collapsed ? "sidebar--collapsed" : "",
          mobileOpen ? "sidebar--mobile-open" : "",
        ]
          .filter(Boolean)
          .join(" ")}
      >
        <div className="sidebar__brand-row">
          <NavLink
            aria-label="FinanceLab"
            className="brand"
            onClick={onCloseMobile}
            to="/"
          >
            <span className="brand__mark" aria-hidden="true">
              <span />
              <span />
              <span />
              <span />
            </span>
            <span className="brand__wordmark">finance<span>lab</span></span>
          </NavLink>
          <button
            aria-label={collapsed ? t("expandSidebar") : t("collapseSidebar")}
            aria-expanded={!collapsed}
            className="icon-button sidebar__collapse"
            onClick={onToggleCollapsed}
            title={collapsed ? t("expandSidebar") : t("collapseSidebar")}
            type="button"
          >
            <Icon name="chevron" />
          </button>
          <button
            aria-label={t("closeNavigation")}
            className="icon-button sidebar__close"
            onClick={onCloseMobile}
            type="button"
          >
            <Icon name="close" />
          </button>
        </div>

        <div className="sidebar__workspace">
          <span aria-hidden="true" className="workspace-avatar">F</span>
          <span className="workspace-copy">
            <span className="workspace-copy__name">FinanceLab</span>
            <span className="workspace-copy__plan">{t("development")}</span>
          </span>
        </div>

        <nav
          aria-label={t("mainNavigation")}
          className="sidebar__navigation"
          id="primary-navigation"
        >
          {navigationGroups.map((group) => (
            <section className="nav-group" key={group.id}>
              <h2 className="nav-group__label">{t(group.id)}</h2>
              <ul>
                {group.items.map((item) => (
                  <li key={item.id}>
                    <NavLink
                      aria-label={t(item.id)}
                      className={({ isActive }) =>
                        `nav-link${isActive ? " nav-link--active" : ""}`
                      }
                      end={item.path === "/"}
                      onClick={onCloseMobile}
                      title={collapsed ? t(item.id) : undefined}
                      to={item.path}
                    >
                      <Icon className="nav-link__icon" name={item.icon} />
                      <span className="nav-link__label">{t(item.id)}</span>
                    </NavLink>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </nav>

        <div className="sidebar__footer">
          <div
            aria-label={t("language")}
            className="language-switch"
            role="group"
          >
            <Icon name="globe" />
            <button
              aria-pressed={locale === "en"}
              className={locale === "en" ? "language-switch__active" : ""}
              onClick={() => setLocale("en")}
              type="button"
            >
              EN
            </button>
            <span aria-hidden="true">/</span>
            <button
              aria-pressed={locale === "es"}
              className={locale === "es" ? "language-switch__active" : ""}
              onClick={() => setLocale("es")}
              type="button"
            >
              ES
            </button>
          </div>
          <div className="profile-card">
            <span aria-hidden="true" className="profile-card__avatar">FL</span>
            <span className="profile-card__copy">
              <span>FinanceLab</span>
              <span>{t("development")}</span>
            </span>
          </div>
        </div>
      </aside>
    </>
  );
}
