import { useState } from "react";
import type { FormEvent } from "react";

import { useI18n } from "../../../shared/useI18n.ts";

import type {
  AccountRecord,
  AccountType,
} from "../../../shared/utils/accountPresentation.ts";

import {
  archiveAccount as archiveAccountRequest,
  createAccount,
  updateAccount,
} from "../accountsApi.ts";

import { errorMessage } from "../accountsPresentation.ts";
import type { AccountFormMode } from "../accountsTypes.ts";

function localDate(): string {
  const now = new Date();

  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");

  return `${now.getFullYear()}-${month}-${day}`;
}

export function useAccountForm(
  openNewAccount: boolean,
  refresh: () => void,
  baseCurrency: string,
) {
  const { t } = useI18n();

  const [actionError, setActionError] = useState<string | null>(null);

  const [formMode, setFormMode] = useState<AccountFormMode | null>(
    openNewAccount ? { kind: "create" } : null,
  );

  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("");
  const [type, setType] = useState<AccountType>("asset");
  const [amount, setAmount] = useState("0");

  const [effectiveDate, setEffectiveDate] = useState(localDate);

  function resetForm() {
    setFormMode(null);
    setName("");
    setIcon("");
    setType("asset");
    setAmount("0");
    setEffectiveDate(localDate());
    setActionError(null);
  }

  function beginCreate() {
    resetForm();
    setFormMode({ kind: "create" });
  }

  function beginEdit(account: AccountRecord) {
    resetForm();

    setName(account.name);
    setIcon(account.icon ?? "");

    setFormMode({
      kind: "edit",
      account,
    });
  }

  async function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!formMode || saving) {
      return;
    }

    setSaving(true);
    setActionError(null);

    try {
      if (formMode.kind === "create") {
        await createAccount({
          name: name.trim(),
          type,
          currency: baseCurrency,
          icon: icon.trim() || null,
          initial_balance: amount.trim().replace(",", ".") || "0",
          initial_balance_date: effectiveDate,
        });
      } else {
        await updateAccount(formMode.account.id, {
          name: name.trim(),
          icon: icon.trim() || null,
        });
      }

      resetForm();
      refresh();
    } catch (error) {
      setActionError(errorMessage(error, t("accountActionFailed")));
    } finally {
      setSaving(false);
    }
  }

  async function archiveAccount(account: AccountRecord) {
    setActionError(null);

    try {
      await archiveAccountRequest(account.id);
      refresh();
    } catch (error) {
      setActionError(errorMessage(error, t("accountActionFailed")));
    }
  }

  return {
    actionError,
    formMode,
    saving,
    name,
    setName,
    icon,
    setIcon,
    type,
    setType,
    amount,
    setAmount,
    effectiveDate,
    setEffectiveDate,
    resetForm,
    beginCreate,
    beginEdit,
    submitForm,
    archiveAccount,
  };
}
