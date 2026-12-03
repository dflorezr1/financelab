import { useState } from "react";
import { NavLink, Outlet } from "react-router-dom";

import { useAuth } from "../../features/auth/useAuth.ts";
import { Icon } from "../../shared/Icons.tsx";
import { LanguageSwitcher } from "../../shared/LanguageSwitcher.tsx";
import { AmountVisibilityProvider } from "../../shared/hooks/amountVisibility.tsx";
import { useI18n } from "../../shared/useI18n.ts";
import { BottomNavigation } from "./BottomNavigation.tsx";

export function MobileLayout() {
  const { logout } = useAuth();
  const { t } = useI18n();
  const [signingOut, setSigningOut] = useState(false);
  const [logoutFailed, setLogoutFailed] = useState(false);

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
    <AmountVisibilityProvider>
      <div className="app-shell">
        <div className="app-main">
          <header className="topbar">
            <div className="topbar__leading">
              <NavLink
                aria-label="FinanceLab"
                className="topbar__brand"
                to="/personal-finance"
              >
                <span className="brand__wordmark">
                  Finance<span>Lab</span>
                </span>
              </NavLink>
            </div>
            <div className="topbar__trailing">
              <LanguageSwitcher />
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
          </header>
          {logoutFailed && (
            <p className="form-error" role="alert">
              {t("logoutFailed")}
            </p>
          )}
          <main className="content">
            <div className="content__inner">
              <Outlet />
            </div>
          </main>
          <BottomNavigation />
        </div>
      </div>
    </AmountVisibilityProvider>
  );
}
