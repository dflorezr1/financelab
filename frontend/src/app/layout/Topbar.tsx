import { useEffect, useRef, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";

import { Icon } from "../../shared/Icons.tsx";
import { useI18n } from "../../shared/useI18n.ts";
import { navigationGroups } from "../../shared/navigation.ts";
import { StatusIndicator } from "./StatusIndicator.tsx";
import { useBackendStatus } from "./useBackendStatus.ts";
import { useAuth } from "../../features/auth/useAuth.ts";

type TopbarProps = {
  mobileOpen: boolean;
  onOpenNavigation: () => void;
};

export function Topbar({ mobileOpen, onOpenNavigation }: TopbarProps) {
  const { t } = useI18n();
  const { user } = useAuth();
  const status = useBackendStatus();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const normalizedQuery = query.trim().toLocaleLowerCase();
  const results = navigationGroups
    .flatMap((group) => group.items)
    .filter((item) =>
      normalizedQuery
        ? t(item.id).toLocaleLowerCase().includes(normalizedQuery)
        : false,
    )
    .slice(0, 5);

  useEffect(() => {
    function handlePointerDown(event: PointerEvent) {
      if (!(event.target instanceof Node)) {
        return;
      }

      if (
        searchRef.current &&
        !searchRef.current.contains(event.target)
      ) {
        setSearchOpen(false);
      }
    }

    function handleShortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleShortcut);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleShortcut);
    };
  }, []);

  function goToFirstResult() {
    if (results[0]) {
      navigate(results[0].path);
      setQuery("");
      setSearchOpen(false);
    }
  }

  const statusLabel = {
    checking: t("checkingApi"),
    connected: t("apiConnected"),
    unavailable: t("apiUnavailable"),
  }[status];
  const displayName = user?.display_name?.trim() || user?.email || "";
  const initials = displayName
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  return (
    <header className="topbar">
      <div className="topbar__leading">
        <NavLink
          aria-label="FinanceLab"
          className="topbar__brand"
          to="/personal-finance"
        >
          <span className="brand__wordmark">Finance<span>Lab</span></span>
        </NavLink>
        <button
          aria-label={t("openNavigation")}
          aria-controls="primary-navigation"
          aria-expanded={mobileOpen}
          className="icon-button topbar__menu"
          onClick={onOpenNavigation}
          type="button"
        >
          <Icon name="menu" />
        </button>
      </div>

      <div className="topbar__center" ref={searchRef}>
        <label className="search-box">
          <Icon name="search" />
          <input
            aria-label={t("searchLabel")}
            onBlur={() => {
              window.setTimeout(() => setSearchOpen(false), 150);
            }}
            onChange={(event) => {
              setQuery(event.target.value);
              setSearchOpen(true);
            }}
            onFocus={() => setSearchOpen(true)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                goToFirstResult();
              }
              if (event.key === "Escape") {
                setQuery("");
                setSearchOpen(false);
              }
            }}
            placeholder={t("searchPlaceholder")}
            ref={searchInputRef}
            value={query}
          />
          <kbd>Ctrl K</kbd>
        </label>
        {searchOpen && normalizedQuery && (
          <div className="search-results">
            <p className="search-results__label">{t("searchResults")}</p>
            {results.length ? (
              results.map((item) => (
                <button
                  className="search-results__item"
                  key={item.id}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    navigate(item.path);
                    setQuery("");
                    setSearchOpen(false);
                  }}
                  type="button"
                >
                  <Icon name={item.icon} />
                  <span>{t(item.id)}</span>
                  <Icon className="search-results__arrow" name="arrow" />
                </button>
              ))
            ) : (
              <p className="search-results__empty">{t("noSearchResults")}</p>
            )}
          </div>
        )}
      </div>

      <div className="topbar__trailing">
        <StatusIndicator
          label={statusLabel}
          status={status}
          statusLabel={t("applicationStatus")}
        />
        <span aria-hidden="true" className="topbar__divider" />
        <span
          aria-label={t("authenticatedAs").replace("{name}", displayName)}
          className="icon-button topbar__avatar"
          role="img"
        >
          {initials}
        </span>
      </div>
    </header>
  );
}
