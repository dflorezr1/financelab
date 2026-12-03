import { useEffect, useRef, useState } from "react";
import type { Dispatch, FormEvent, SetStateAction } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import type { useI18n } from "../../../shared/useI18n.ts";
import { postTransaction } from "../transactionsApi.ts";
import { errorMessage, isMobileViewport, localDate } from "../transactionsHelpers.ts";
import { normalizeTransactionAmount } from "../transactionsPresentation.ts";
import type { JournalEntryRecord, TransactionKind } from "../transactionsTypes.ts";

export function useTransactionForm(
  workspaceId: string | null,
  canEdit: boolean,
  setOffset: Dispatch<SetStateAction<number>>,
  refresh: () => void,
  t: ReturnType<typeof useI18n>["t"],
) {
  const location = useLocation();
  const navigate = useNavigate();
  const [actionError, setActionError] = useState<string | null>(null);
  const quickAddRequested = new URLSearchParams(location.search).get("new") === "1";
  const [formOpen, setFormOpen] = useState(
    () => canEdit && (isMobileViewport() || quickAddRequested),
  );
  const [transactionKind, setTransactionKind] = useState<TransactionKind>("income");
  const [reversalTarget, setReversalTarget] = useState<JournalEntryRecord | null>(null);
  const [description, setDescription] = useState("");
  const [effectiveDate, setEffectiveDate] = useState(localDate);
  const [amount, setAmount] = useState("");
  const [sourceAccountId, setSourceAccountId] = useState("");
  const [destinationAccountId, setDestinationAccountId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [saving, setSaving] = useState(false);
  const idempotency = useRef<{ fingerprint: string; key: string } | null>(null);

  useEffect(() => {
    if (!quickAddRequested) {
      return;
    }
    const search = new URLSearchParams(location.search);
    search.delete("new");
    navigate(
      { pathname: location.pathname, search: search.toString() },
      { replace: true },
    );
  }, [location.pathname, location.search, navigate, quickAddRequested]);

  function closeForm() {
    setFormOpen(false);
    setReversalTarget(null);
    setDescription("");
    setAmount("");
    setEffectiveDate(localDate());
    setSourceAccountId("");
    setDestinationAccountId("");
    setCategoryId("");
    setActionError(null);
    idempotency.current = null;
  }

  function openTransactionForm() {
    setReversalTarget(null);
    setTransactionKind("expense");
    setDescription("");
    setAmount("");
    setEffectiveDate(localDate());
    setSourceAccountId("");
    setDestinationAccountId("");
    setCategoryId("");
    setActionError(null);
    idempotency.current = null;
    setFormOpen(true);
  }

  function openReversalForm(entry: JournalEntryRecord) {
    setReversalTarget(entry);
    setDescription(`${t("reversalPrefix")}: ${entry.description}`);
    setEffectiveDate(localDate());
    setActionError(null);
    idempotency.current = null;
    setFormOpen(true);
  }

  function selectTransactionKind(kind: TransactionKind) {
    setTransactionKind(kind);
    setSourceAccountId("");
    setDestinationAccountId("");
    setCategoryId("");
    idempotency.current = null;
  }

  async function submitEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!workspaceId) {
      return;
    }

    let path: string;
    let body: Record<string, string | null>;
    if (reversalTarget) {
      path = `/workspaces/${workspaceId}/reversals`;
      body = {
        entry_id: reversalTarget.id,
        effective_date: effectiveDate,
        description,
      };
    } else if (transactionKind === "income") {
      path = `/workspaces/${workspaceId}/income`;
      body = {
        effective_date: effectiveDate,
        description,
        receiving_account_id: sourceAccountId,
        amount: normalizeTransactionAmount(amount),
        category_id: categoryId || null,
      };
    } else if (transactionKind === "expense") {
      path = `/workspaces/${workspaceId}/expenses`;
      body = {
        effective_date: effectiveDate,
        description,
        funding_account_id: sourceAccountId,
        amount: normalizeTransactionAmount(amount),
        category_id: categoryId || null,
      };
    } else {
      path = `/workspaces/${workspaceId}/transfers`;
      body = {
        effective_date: effectiveDate,
        description,
        source_account_id: sourceAccountId,
        destination_account_id: destinationAccountId,
        amount: normalizeTransactionAmount(amount),
      };
    }

    const fingerprint = `${path}:${JSON.stringify(body)}`;
    if (idempotency.current?.fingerprint !== fingerprint) {
      idempotency.current = {
        fingerprint,
        key: crypto.randomUUID(),
      };
    }
    const idempotencyKey = idempotency.current.key;
    setSaving(true);
    setActionError(null);
    try {
      await postTransaction(path, body, idempotencyKey);
      closeForm();
      setOffset(0);
      refresh();
    } catch (error) {
      setActionError(errorMessage(error, t("transactionActionFailed")));
    } finally {
      setSaving(false);
    }
  }

  return {
    actionError, formOpen, transactionKind, reversalTarget, description, setDescription,
    effectiveDate, setEffectiveDate, amount, setAmount, sourceAccountId, setSourceAccountId,
    destinationAccountId, setDestinationAccountId, categoryId, setCategoryId, saving,
    closeForm, openTransactionForm, openReversalForm, selectTransactionKind, submitEntry,
  };
}
