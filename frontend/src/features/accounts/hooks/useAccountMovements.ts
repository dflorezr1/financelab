import { useEffect, useMemo, useState } from "react";
import { accountEffect, movementKind, sumDecimals } from "../../../shared/utils/accountMovements.ts";
import { loadAccountMovements } from "../accountsApi.ts";
import type { Entry, MovementTab } from "../accountsTypes.ts";

export function useAccountMovements(workspaceId: string, account: { id: string }, month: string, tab: MovementTab) {
  const [loaded, setLoaded] = useState<{
    key: string;
    entries: Entry[] | null;
  } | null>(null);
  const key = `${account.id}:${month}`;

  useEffect(() => {
    const controller = new AbortController();
    void loadAccountMovements(workspaceId, account.id, month, controller.signal)
      .then((entries) => setLoaded({ key, entries }))
      .catch(() => {
        if (!controller.signal.aborted) {
          setLoaded({ key, entries: null });
        }
      });
    return () => controller.abort();
  }, [account.id, key, month, workspaceId]);

  const ready = loaded?.key === key;
  const rows = useMemo(
    () =>
      (ready ? (loaded.entries ?? []) : [])
        .map((entry) => ({
          entry,
          kind: movementKind(entry),
          amount: accountEffect(entry, account.id),
        }))
        .sort((a, b) =>
          b.entry.effective_date.localeCompare(a.entry.effective_date),
        ),
    [account.id, loaded, ready],
  );
  const visible = rows.filter((row) => tab === "all" || row.kind === tab);
  const income = sumDecimals(
    visible.filter((row) => !row.amount.startsWith("-")).map((row) => row.amount),
  );
  const expense = sumDecimals(
    visible.filter((row) => row.amount.startsWith("-")).map((row) => row.amount),
  );
  const net = sumDecimals([income, expense]);
  return { ready, visible, income, expense, net };
}
