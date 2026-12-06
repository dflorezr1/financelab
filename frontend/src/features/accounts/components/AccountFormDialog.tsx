import { useI18n } from "../../../shared/useI18n.ts";
import { Dialog } from "../../../shared/components/Dialog.tsx";
import { Button } from "../../../shared/components/Button.tsx";
import type { useAccountForm } from "../hooks/useAccountForm.ts";
import type { AccountType } from "../../../shared/utils/accountPresentation.ts";
import { BankPicker } from "./BankPicker.tsx";
import styles from "./AccountFormDialog.module.css";

export function AccountFormDialog({
  form,
}: {
  form: ReturnType<typeof useAccountForm>;
}) {
  const { t } = useI18n();

  const {
    formMode,
    saving,
    resetForm,
    submitForm,
    effectiveDate,
    setEffectiveDate,
    amount,
    setAmount,
    name,
    setName,
    icon,
    setIcon,
    type,
    setType,
    actionError,
  } = form;

  if (!formMode) {
    return null;
  }

  const isCreate = formMode.kind === "create";

  const formTitle = isCreate ? t("newAccount") : t("editAccount");

  return (
    <Dialog
      className={styles.dialog}
      label={formTitle}
      onClose={resetForm}
      dismissDisabled={saving}
    >
      <div className={styles.heading}>
        <h2>{formTitle}</h2>

        <Button variant="secondary" onClick={resetForm} disabled={saving}>
          {t("cancel")}
        </Button>
      </div>

      <form
        className={styles.form}
        onSubmit={(event) => void submitForm(event)}
      >
        <label className={styles.field}>
          <span>{t("accountName")}</span>

          <input
            autoComplete="off"
            maxLength={100}
            onChange={(event) => setName(event.target.value)}
            required
            value={name}
          />
        </label>

        {isCreate && (
          <>
            <label className={styles.field}>
              <span>{t("accountTypeLabel")}</span>

              <select
                value={type}
                onChange={(event) => setType(event.target.value as AccountType)}
              >
                <option value="asset">{t("asset")}</option>

                <option value="liability">{t("liability")}</option>
              </select>
            </label>

            <label className={styles.field}>
              <span>{t("initialCapital")}</span>

              <input
                autoComplete="off"
                inputMode="decimal"
                onChange={(event) => setAmount(event.target.value)}
                pattern="-?(0|[1-9][0-9]*)([.,][0-9]{1,8})?"
                placeholder="0"
                value={amount}
              />
            </label>

            <label className={styles.field}>
              <span>{t("effectiveDate")}</span>

              <input
                type="date"
                required
                value={effectiveDate}
                onChange={(event) => setEffectiveDate(event.target.value)}
              />
            </label>
          </>
        )}

        <BankPicker onChange={setIcon} value={icon} />

        {actionError && (
          <p className={styles.error} role="alert">
            {actionError}
          </p>
        )}

        <div className={styles.actions}>
          <Button disabled={saving} type="submit">
            {saving ? t("saving") : t("save")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
