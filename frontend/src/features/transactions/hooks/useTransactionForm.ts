import { useEffect, useState } from "react";
import type { Dispatch, FormEvent, SetStateAction } from "react";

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
  setOffset: Dispatch<SetStateAction<number>>,
  refresh: () => void,
  t: ReturnType<typeof useI18n>["t"],
) {
  const location = useLocation();
  const navigate = useNavigate();

  const quickAddRequested =
    new URLSearchParams(location.search).get("new") === "1";

  const [actionError, setActionError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(
    () => isMobileViewport() || quickAddRequested,
  );

  const [transactionKind, setTransactionKind] =
    useState<TransactionKind>("expense");

  const [description, setDescription] = useState("");
  const [effectiveDate, setEffectiveDate] = useState(localDate);
  const [amount, setAmount] = useState("");

  const [sourceAccountId, setSourceAccountId] = useState("");

  const [destinationAccountId, setDestinationAccountId] = useState("");

  const [categoryId, setCategoryId] = useState("");
  const [saving, setSaving] = useState(false);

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
    setSourceAccountId("");
    setDestinationAccountId("");
    setCategoryId("");
    setActionError(null);
  }

  function closeForm() {
    setFormOpen(false);
    resetFields();
  }

  function openTransactionForm() {
    resetFields();
    setTransactionKind("expense");
    setFormOpen(true);
  }

  function selectTransactionKind(kind: TransactionKind) {
    setTransactionKind(kind);
    setSourceAccountId("");
    setDestinationAccountId("");
    setCategoryId("");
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

    try {
      await postTransaction(body);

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
    actionError,
    formOpen,
    transactionKind,
    description,
    setDescription,
    effectiveDate,
    setEffectiveDate,
    amount,
    setAmount,
    sourceAccountId,
    setSourceAccountId,
    destinationAccountId,
    setDestinationAccountId,
    categoryId,
    setCategoryId,
    saving,
    closeForm,
    openTransactionForm,
    selectTransactionKind,
    submitEntry,
  };
}
