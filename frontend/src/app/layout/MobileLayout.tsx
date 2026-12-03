import { useState } from "react";
import { NavLink, Outlet } from "react-router-dom";

import { useAuth } from "../../features/auth/useAuth.ts";
import { Icon } from "../../shared/Icons.tsx";
import { LanguageSwitcher } from "../../shared/LanguageSwitcher.tsx";
import { AmountVisibilityProvider } from "../../shared/hooks/amountVisibility.tsx";
import { useI18n } from "../../shared/useI18n.ts";
import { BottomNavigation } from "./BottomNavigation.tsx";
import "../../shared/styles/tokens.css";
import styles from "./MobileLayout.module.css";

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
      <div className={styles.shell}>
        <div className={styles.main}>
          <header className={styles.header}>
            <div className={styles.leading}>
              <NavLink
                aria-label="FinanceLab"
                className={styles.brand}
                to="/personal-finance"
              >
                Finance<span>Lab</span>
              </NavLink>
            </div>
            <div className={styles.trailing}>
              <LanguageSwitcher />
              <button
                aria-label={signingOut ? t("signingOut") : t("signOut")}
                className={styles.logout}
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
            <p className={styles.error} role="alert">
              {t("logoutFailed")}
            </p>
          )}
          <main className={styles.content}>
            <div className={`${styles.inner} content__inner`}>
              <Outlet />
            </div>
          </main>
          <BottomNavigation />
        </div>
      </div>
    </AmountVisibilityProvider>
  );
}
