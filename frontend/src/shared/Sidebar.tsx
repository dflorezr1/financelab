import { useState } from "react";
import { NavLink } from "react-router-dom";

import { useAuth } from "../features/auth/useAuth.ts";
import { Icon } from "./Icons.tsx";
import { useI18n } from "./useI18n.ts";
import { navigationGroups } from "./navigation.ts";
import { LanguageSwitcher } from "./LanguageSwitcher.tsx";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher.tsx";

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
  const { t } = useI18n();
  const { logout, user } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const [logoutFailed, setLogoutFailed] = useState(false);
  const displayName = user?.display_name?.trim() || user?.email || "";
  const initials = displayName
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  async function signOut() {
    setSigningOut(true);
    setLogoutFailed(false);
    try {
      await logout();
    } catch {
      setLogoutFailed(true);
    } finally {
      setSigningOut(false);
    }
  }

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

        <WorkspaceSwitcher />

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
          <LanguageSwitcher />
          <div className="profile-card">
            <span aria-hidden="true" className="profile-card__avatar">
              {initials}
            </span>
            <span className="profile-card__copy">
              <span>{displayName}</span>
              <span>{user?.email}</span>
            </span>
            <button
              aria-label={signingOut ? t("signingOut") : t("signOut")}
              className="icon-button profile-card__logout"
              disabled={signingOut}
              onClick={() => void signOut()}
              title={signingOut ? t("signingOut") : t("signOut")}
              type="button"
            >
              <Icon name="logout" />
            </button>
          </div>
          {logoutFailed && (
            <p className="form-error sidebar__logout-error" role="alert">
              {t("logoutFailed")}
            </p>
          )}
        </div>
      </aside>
    </>
  );
}
