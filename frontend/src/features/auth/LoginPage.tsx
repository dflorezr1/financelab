import { useState } from "react";
import type { FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { ApiError, apiRequest } from "./apiClient.ts";
import { useAuth } from "./useAuth.ts";
import { LanguageSwitcher } from "../../shared/LanguageSwitcher.tsx";
import { Icon } from "../../shared/Icons.tsx";
import { Button } from "../../shared/components/Button.tsx";
import type { TranslationKey } from "../../shared/i18nContext.ts";
import { useI18n } from "../../shared/useI18n.ts";
import styles from "./LoginPage.module.css";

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

function registerErrorKey(error: unknown): TranslationKey {
  if (error instanceof ApiError) {
    if (error.status === 409) {
      return "emailAlreadyRegistered";
    }
    if (error.status === 429) {
      return "tooManyAttempts";
    }
    if (error.status >= 500) {
      return "apiUnavailableMessage";
    }
  }
  return "registrationFailed";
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
  const [confirmation, setConfirmation] = useState("");
  const [registering, setRegistering] = useState(false);
  const [registered, setRegistered] = useState(false);
  const [pending, setPending] = useState(false);
  const [errorKey, setErrorKey] = useState<TranslationKey | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setErrorKey(null);
    clearSessionNotice();
    try {
      if (registering) {
        if (password !== confirmation) {
          setErrorKey("passwordsDoNotMatch");
          return;
        }
        await apiRequest("/auth/register", {
          method: "POST",
          body: { email, password },
        });
        setPassword("");
        setConfirmation("");
        setRegistered(true);
        setRegistering(false);
      } else {
        await login(email, password);
        navigate(returnPath(location.state), { replace: true });
      }
    } catch (error) {
      setErrorKey(registering ? registerErrorKey(error) : loginErrorKey(error));
    } finally {
      setPending(false);
    }
  }

  return (
    <main className={styles.page}>
      <section aria-label={t(registering ? "createUser" : "signIn")} className={styles.content} tabIndex={0}>
        <header className={styles.header}>
          <span className={styles.brand}>
            Finance<span>Lab</span>
          </span>
          <span className={styles.tagline}>{t("brandTagline")}</span>
        </header>

        <div className={styles.intro}>
          <p className={styles.eyebrow}>{t("secureSession")}</p>
          <h1>{t(registering ? "registerTitle" : "loginTitle")}</h1>
          <p>{t(registering ? "registerDescription" : "loginDescription")}</p>
        </div>

        {sessionExpired && (
          <p className={styles.notice} role="status">
            {t("sessionExpired")}
          </p>
        )}
        {sessionCheckFailed && (
          <p className={styles.notice} role="status">
            {t("sessionCheckFailed")}
          </p>
        )}
        {registered && (
          <p className={styles.notice} role="status">
            {t("registrationComplete")}
          </p>
        )}
        {errorKey && (
          <p className={styles.error} role="alert">
            {t(errorKey)}
          </p>
        )}

        <form className={styles.form} onSubmit={(event) => void submit(event)}>
          <label htmlFor="login-email">{t("email")}</label>
          <div className={styles.control}>
            <Icon name="account" />
            <input
              autoComplete="username"
              autoFocus
              id="login-email"
              maxLength={255}
              onChange={(event) => setEmail(event.target.value)}
              required
              type="email"
              value={email}
            />
          </div>
          <label htmlFor="login-password">{t("password")}</label>
          <div className={styles.control}>
            <Icon name="risk" />
            <input
              autoComplete={registering ? "new-password" : "current-password"}
              id="login-password"
              maxLength={1024}
              minLength={registering ? 6 : undefined}
              onChange={(event) => setPassword(event.target.value)}
              required
              type="password"
              value={password}
            />
          </div>
          {registering && (
            <>
              <label htmlFor="confirm-password">{t("confirmPassword")}</label>
              <div className={styles.control}>
                <Icon name="risk" />
                <input
                  autoComplete="new-password"
                  id="confirm-password"
                  maxLength={1024}
                  minLength={6}
                  onChange={(event) => setConfirmation(event.target.value)}
                  required
                  type="password"
                  value={confirmation}
                />
              </div>
              <p className={styles.hint}>{t("passwordMinimum")}</p>
            </>
          )}
          <Button className={styles.submit} disabled={pending} type="submit">
            {pending
              ? t(registering ? "creatingUser" : "signingIn")
              : t(registering ? "createUser" : "signIn")}
          </Button>
          <Button
            disabled={pending}
            onClick={() => {
              setRegistering(!registering);
              setErrorKey(null);
              setRegistered(false);
              setPassword("");
              setConfirmation("");
            }}
            variant="secondary"
          >
            {t(registering ? "backToSignIn" : "createUser")}
          </Button>
        </form>

        <footer className={styles.footer}>
          <span>{t("cookiesSecureNote")}</span>
          <LanguageSwitcher />
        </footer>
      </section>
    </main>
  );
}
