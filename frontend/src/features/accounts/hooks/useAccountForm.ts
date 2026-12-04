import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { useI18n } from "../../../shared/useI18n.ts";
import type { AccountRecord } from "../../../shared/utils/accountPresentation.ts";
import { archiveAccount as archiveAccountRequest, createAccount, recordOpeningBalance, restoreAccount as restoreAccountRequest, updateAccount } from "../accountsApi.ts";
import { errorMessage } from "../accountsPresentation.ts";
import type { AccountFormMode } from "../accountsTypes.ts";

function localDate(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export function useAccountForm(workspaceId: string | null, canEdit: boolean, openNewAccount: boolean, refresh: () => void) {
  const { t } = useI18n();
  const [actionError, setActionError] = useState<string | null>(null);
  const [formMode, setFormMode] = useState<AccountFormMode | null>(() =>
    canEdit && openNewAccount ? { kind: "create" } : null,
  );
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
  const [institution, setInstitution] = useState("");
  const [amount, setAmount] = useState("");
  const [effectiveDate, setEffectiveDate] = useState(localDate);
  const openingIdempotency = useRef<{ fingerprint: string; key: string } | null>(
    null,
  );

  function resetForm() {
    setFormMode(null);
    setName("");
    setInstitution("");
    setAmount("");
    setEffectiveDate(localDate());
    setActionError(null);
    openingIdempotency.current = null;
  }

  function beginCreate() {
    setName("");
    setInstitution("");
    setAmount("");
    setActionError(null);
    setFormMode({ kind: "create" });
  }

  function beginEdit(account: AccountRecord) {
    setName(account.name);
    setInstitution(account.institution ?? "");
    setActionError(null);
    setFormMode({ kind: "edit", account });
  }

  function beginOpeningBalance(account: AccountRecord) {
    setAmount("");
    setEffectiveDate(localDate());
    setActionError(null);
    openingIdempotency.current = null;
    setFormMode({ kind: "opening", account });
  }

  async function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!workspaceId || !formMode) {
      return;
    }
    setSaving(true);
    setActionError(null);
    try {
      if (formMode.kind === "create") {
        const created = await createAccount(workspaceId, name, institution);
        const capital = amount.trim().replace(",", ".");
        if (capital && Number(capital) > 0) {
          await recordOpeningBalance(workspaceId, {
            account_id: created.id,
            effective_date: effectiveDate,
            amount: capital,
          }, crypto.randomUUID());
        }
      } else if (formMode.kind === "edit") {
        await updateAccount(workspaceId, formMode.account.id, name, institution.trim() || null);
      } else {
        const body = {
          account_id: formMode.account.id,
          effective_date: effectiveDate,
          amount,
        };
        const fingerprint = JSON.stringify(body);
        if (openingIdempotency.current?.fingerprint !== fingerprint) {
          openingIdempotency.current = {
            fingerprint,
            key: crypto.randomUUID(),
          };
        }
        const idempotencyKey = openingIdempotency.current.key;
        await recordOpeningBalance(workspaceId, body, idempotencyKey);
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
    if (!workspaceId) {
      return;
    }
    setActionError(null);
    try {
      await archiveAccountRequest(workspaceId, account.id);
      refresh();
    } catch (error) {
      setActionError(errorMessage(error, t("accountActionFailed")));
    }
  }

  async function restoreAccount(account: AccountRecord) {
    if (!workspaceId) {
      return;
    }
    setActionError(null);
    try {
      await restoreAccountRequest(workspaceId, account.id);
      refresh();
    } catch (error) {
      setActionError(errorMessage(error, t("accountActionFailed")));
    }
  }

  return {
    actionError, formMode, saving, name, setName, institution, setInstitution,
    amount, setAmount, effectiveDate, setEffectiveDate, resetForm, beginCreate,
    beginEdit, beginOpeningBalance, submitForm, archiveAccount, restoreAccount,
  };
}
