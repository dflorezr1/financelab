import { useState } from "react";
import type { FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { ApiError } from "./apiClient.ts";
import { useAuth } from "./useAuth.ts";
import { LanguageSwitcher } from "../../shared/LanguageSwitcher.tsx";
import type { TranslationKey } from "../../shared/i18nContext.ts";
import { useI18n } from "../../shared/useI18n.ts";

function loginErrorKey(error: unknown): TranslationKey {
  if (error instanceof ApiError) {
    if (error.status === 401) {
      return "invalidCredentials";
    }
    if (error.status === 429) {
      return "tooManyAttempts";
    }
    if (error.status >= 500) {
      return "apiUnavailableMessage";
    }
  }
  return "loginFailed";
}

function returnPath(state: unknown): string {
  if (
    typeof state === "object" &&
    state !== null &&
    "from" in state &&
    typeof state.from === "object" &&
    state.from !== null &&
    "pathname" in state.from &&
    typeof state.from.pathname === "string" &&
    state.from.pathname.startsWith("/") &&
    !state.from.pathname.startsWith("//") &&
    state.from.pathname !== "/login"
  ) {
    return state.from.pathname;
  }
  return "/";
}

export function LoginPage() {
  const { login, sessionCheckFailed, sessionExpired, clearSessionNotice } =
    useAuth();
  const { t } = useI18n();
  const location = useLocation();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [errorKey, setErrorKey] = useState<TranslationKey | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setErrorKey(null);
    clearSessionNotice();
    try {
      await login(email, password);
      navigate(returnPath(location.state), { replace: true });
    } catch (error) {
      setErrorKey(loginErrorKey(error));
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="auth-page">
      <section aria-label={t("signIn")} className="auth-card" tabIndex={0}>
        <header className="auth-card__header">
          <span aria-hidden="true" className="brand__mark auth-card__mark">
            <span />
            <span />
            <span />
            <span />
          </span>
          <span className="brand__wordmark">
            finance<span>lab</span>
          </span>
          <span className="auth-card__overline">{t("brandTagline")}</span>
        </header>

        <div className="auth-card__intro">
          <p className="page-header__eyebrow">{t("secureWorkspace")}</p>
          <h1>{t("loginTitle")}</h1>
          <p>{t("loginDescription")}</p>
        </div>

        {sessionExpired && (
          <p className="form-notice" role="status">
            {t("sessionExpired")}
          </p>
        )}
        {sessionCheckFailed && (
          <p className="form-notice" role="status">
            {t("sessionCheckFailed")}
          </p>
        )}
        {errorKey && (
          <p className="form-error auth-card__error" role="alert">
            {t(errorKey)}
          </p>
        )}

        <form className="auth-form" onSubmit={(event) => void submit(event)}>
          <label htmlFor="login-email">{t("email")}</label>
          <input
            autoComplete="username"
            autoFocus
            id="login-email"
            maxLength={320}
            onChange={(event) => setEmail(event.target.value)}
            required
            type="email"
            value={email}
          />
          <label htmlFor="login-password">{t("password")}</label>
          <input
            autoComplete="current-password"
            id="login-password"
            maxLength={1024}
            onChange={(event) => setPassword(event.target.value)}
            required
            type="password"
            value={password}
          />
          <button
            className="primary-button auth-form__submit"
            disabled={pending}
            type="submit"
          >
            {pending ? t("signingIn") : t("signIn")}
          </button>
        </form>

        <footer className="auth-card__footer">
          <span>{t("cookiesSecureNote")}</span>
          <LanguageSwitcher />
        </footer>
      </section>
    </main>
  );
}
