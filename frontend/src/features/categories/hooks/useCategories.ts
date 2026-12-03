import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useI18n } from "../../../shared/useI18n.ts";
import { usePersonalFinanceRefresh } from "../../../shared/hooks/personalFinanceRefresh.ts";
import { createCategory, loadCategories } from "../categoriesApi.ts";
import type { CategoryKind, CategoryRecord } from "../categoriesTypes.ts";

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function useCategories(workspaceId: string | null) {
  const { t } = useI18n();
  const { refreshKey, refresh } = usePersonalFinanceRefresh();
  const [categories, setCategories] = useState<CategoryRecord[] | null>(null);
  const [loadedKey, setLoadedKey] = useState<number | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<CategoryKind>("expense");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!workspaceId) {
      return;
    }
    const controller = new AbortController();
    void loadCategories(workspaceId, controller.signal)
      .then((result) => {
        setCategories(result);
        setLoadedKey(refreshKey);
        setLoadError(null);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setCategories([]);
          setLoadedKey(refreshKey);
          setLoadError(errorMessage(error, t("categoriesLoadFailed")));
        }
      });
    return () => controller.abort();
  }, [refreshKey, t, workspaceId]);

  const visibleCategories =
    loadedKey === refreshKey
      ? categories?.filter((item) => !item.archived) ?? []
      : null;

  async function submitCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!workspaceId) {
      return;
    }
    setSaving(true);
    setActionError(null);
    try {
      await createCategory(workspaceId, name, kind);
      setName("");
      setFormOpen(false);
      refresh();
    } catch (error) {
      setActionError(errorMessage(error, t("categoryActionFailed")));
    } finally {
      setSaving(false);
    }
  }

  return {
    t, loadError, actionError, setActionError, formOpen, setFormOpen,
    name, setName, kind, setKind, saving, visibleCategories, submitCategory,
  };
}

export type CategoriesState = ReturnType<typeof useCategories>;
