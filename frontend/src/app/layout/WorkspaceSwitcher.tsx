import { useState } from "react";
import type { FormEvent } from "react";

import { ApiError } from "../../features/auth/apiClient.ts";
import { useAuth } from "../../features/auth/useAuth.ts";
import { Icon } from "../../shared/Icons.tsx";
import type { TranslationKey } from "../../shared/i18nContext.ts";
import { useI18n } from "../../shared/useI18n.ts";

function workspaceErrorKey(error: ApiError): TranslationKey {
  if (error.status === 409) {
    return "workspaceAlreadyExists";
  }
  if (error.status === 429) {
    return "tooManyAttempts";
  }
  return "workspaceRequestFailed";
}

export function WorkspaceSwitcher() {
  const {
    activeWorkspaceId,
    createWorkspace,
    selectWorkspace,
    workspaces,
    workspacesLoading,
    workspaceError,
  } = useAuth();
  const { t } = useI18n();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [pending, setPending] = useState(false);
  const [createError, setCreateError] = useState<TranslationKey | null>(null);
  const visibleError =
    createError ?? (workspaceError ? workspaceErrorKey(workspaceError) : null);

  async function submitWorkspace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const workspaceName = name.trim();
    if (!workspaceName) {
      setCreateError("workspaceNameRequired");
      return;
    }

    setPending(true);
    setCreateError(null);
    try {
      await createWorkspace(workspaceName);
      setName("");
      setCreating(false);
    } catch (error) {
      setCreateError(
        error instanceof ApiError
          ? workspaceErrorKey(error)
          : "workspaceRequestFailed",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="workspace-switcher">
      <span aria-hidden="true" className="workspace-avatar">
        {workspaces.find(({ id }) => id === activeWorkspaceId)?.name
          .slice(0, 1)
          .toUpperCase() ?? "F"}
      </span>
      <label className="workspace-copy">
        <span className="workspace-copy__name">{t("workspace")}</span>
        <select
          aria-label={t("selectWorkspace")}
          className="workspace-select"
          disabled={!workspaces.length || workspacesLoading}
          onChange={(event) => selectWorkspace(event.target.value)}
          value={activeWorkspaceId ?? ""}
        >
          {!workspaces.length && (
            <option value="">
              {workspacesLoading ? t("loadingWorkspaces") : t("noWorkspacesYet")}
            </option>
          )}
          {workspaces.map((workspace) => (
            <option key={workspace.id} value={workspace.id}>
              {workspace.name}
            </option>
          ))}
        </select>
        {workspaceError && !creating && (
          <span className="workspace-switcher__error" role="alert">
            {t(workspaceErrorKey(workspaceError))}
          </span>
        )}
      </label>
      <button
        aria-expanded={creating}
        aria-label={t("createWorkspace")}
        className="icon-button workspace-create-toggle"
        onClick={() => {
          setCreating((current) => !current);
          setCreateError(null);
        }}
        title={t("createWorkspace")}
        type="button"
      >
        <Icon name={creating ? "close" : "plus"} />
      </button>

      {creating && (
        <form
          aria-busy={pending}
          className="workspace-create-form"
          onSubmit={(event) => void submitWorkspace(event)}
        >
          <label htmlFor="new-workspace-name">{t("workspaceName")}</label>
          <input
            autoFocus
            id="new-workspace-name"
            maxLength={120}
            onChange={(event) => setName(event.target.value)}
            value={name}
          />
          {visibleError && (
            <p className="form-error" role="alert">
              {t(visibleError)}
            </p>
          )}
          <div className="workspace-create-form__actions">
            <button
              className="text-button"
              onClick={() => setCreating(false)}
              type="button"
            >
              {t("cancel")}
            </button>
            <button className="primary-button" disabled={pending} type="submit">
              {pending ? t("creatingWorkspace") : t("createWorkspace")}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
