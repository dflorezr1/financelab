import { useEffect, useState } from "react";
import type { FormEvent } from "react";

import { useLocation, useNavigate } from "react-router-dom";

import type { useI18n } from "../../../shared/useI18n.ts";
import { postTransaction } from "../transactionsApi.ts";

import {
  errorMessage,
  isMobileViewport,
  localDate,
} from "../transactionsHelpers.ts";

import { normalizeTransactionAmount } from "../transactionsPresentation.ts";

import type {
  TransactionCreate,
  TransactionKind,
} from "../transactionsTypes.ts";

export function useTransactionForm(
  refresh: () => void,
  t: ReturnType<typeof useI18n>["t"],
  initialAccountId?: string,
  onClose?: () => void,
) {
  const location = useLocation();
  const navigate = useNavigate();

  const quickAddRequested =
    new URLSearchParams(location.search).get("new") === "1";

  const [actionError, setActionError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(
    () => Boolean(initialAccountId) || isMobileViewport() || quickAddRequested,
  );

  const [transactionKind, setTransactionKind] =
    useState<TransactionKind>("expense");

  const [description, setDescription] = useState("");
  const [effectiveDate, setEffectiveDate] = useState(localDate);
  const [amount, setAmount] = useState("");

  const [sourceAccountId, setSourceAccountId] = useState(initialAccountId ?? "");

  const [destinationAccountId, setDestinationAccountId] = useState("");

  const [categoryId, setCategoryId] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveSucceeded, setSaveSucceeded] = useState(false);

  useEffect(() => {
    if (!quickAddRequested) {
      return;
    }

    setFormOpen(true);

    const search = new URLSearchParams(location.search);
    search.delete("new");

    navigate(
      {
        pathname: location.pathname,
        search: search.toString(),
      },
      { replace: true },
    );
  }, [location.pathname, location.search, navigate, quickAddRequested]);

  function resetFields() {
    setDescription("");
    setAmount("");
    setEffectiveDate(localDate());
    setSourceAccountId(initialAccountId ?? "");
    setDestinationAccountId("");
    setCategoryId("");
    setActionError(null);
    setSaveSucceeded(false);
  }

  function closeForm() {
    setFormOpen(false);
    resetFields();
    onClose?.();
  }

  function openTransactionForm() {
    resetFields();
    setTransactionKind("expense");
    setFormOpen(true);
  }

  function selectTransactionKind(kind: TransactionKind) {
    setTransactionKind(kind);
    setSourceAccountId(initialAccountId ?? "");
    setDestinationAccountId("");
    setCategoryId("");
    setSaveSucceeded(false);
  }

  function changeAmount(value: string) {
    setAmount(value);
    setSaveSucceeded(false);
  }

  async function submitEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (saving) {
      return;
    }

    const normalizedAmount = normalizeTransactionAmount(amount);

    const body: TransactionCreate = {
      type:
        transactionKind === "income"
          ? "INCOME"
          : transactionKind === "expense"
            ? "EXPENSE"
            : "TRANSFER",

      amount: normalizedAmount,
      description: description.trim() || null,
      date: effectiveDate,

      source_account_id:
        transactionKind === "income" ? null : sourceAccountId || null,

      target_account_id:
        transactionKind === "income"
          ? sourceAccountId || null
          : transactionKind === "transfer"
            ? destinationAccountId || null
            : null,

      category_id: transactionKind === "transfer" ? null : categoryId || null,
    };

    setSaving(true);
    setActionError(null);
    setSaveSucceeded(false);

    try {
      await postTransaction(body);

      setDescription("");
      setAmount("");
      setCategoryId("");
      setSaveSucceeded(true);
      refresh();
    } catch (error) {
      setActionError(errorMessage(error, t("transactionActionFailed")));
    } finally {
      setSaving(false);
    }
  }

  return {
    actionError,
    formOpen,
    transactionKind,
    description,
    setDescription,
    effectiveDate,
    setEffectiveDate,
    amount,
    setAmount: changeAmount,
    sourceAccountId,
    setSourceAccountId,
    destinationAccountId,
    setDestinationAccountId,
    categoryId,
    setCategoryId,
    saving,
    saveSucceeded,
    closeForm,
    openTransactionForm,
    selectTransactionKind,
    submitEntry,
  };
}
