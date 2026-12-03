import { useI18n } from "../../../shared/useI18n.ts";
import { Dialog } from "../../../shared/components/Dialog.tsx";
import { Button } from "../../../shared/components/Button.tsx";
import type { useAccountForm } from "../hooks/useAccountForm.ts";
import { BankPicker } from "./BankPicker.tsx";
import styles from "./AccountFormDialog.module.css";

export function AccountFormDialog({ form }: { form: ReturnType<typeof useAccountForm> }) {
  const { t } = useI18n();
  const {
    formMode, saving, resetForm, submitForm, effectiveDate, setEffectiveDate,
    amount, setAmount, name, setName, institution, setInstitution, actionError,
  } = form;
  if (!formMode) {
    return null;
  }
  const formTitle =
    formMode.kind === "create"
      ? t("newAccount")
      : formMode.kind === "edit"
        ? t("editAccount")
        : t("recordOpeningBalance");
  return (
    <Dialog
      className={styles.dialog}
      label={formTitle}
      onClose={resetForm}
      dismissDisabled={saving}
    >
      <div className={styles.heading}>
        <h2>{formTitle}</h2>
        <Button variant="secondary" onClick={resetForm}>
          {t("cancel")}
        </Button>
      </div>
      <form className={styles.form} onSubmit={(event) => void submitForm(event)}>
        {formMode.kind === "opening" ? (
          <>
            <label className={styles.field}>
              <span>{t("effectiveDate")}</span>
              <input
                onChange={(event) => setEffectiveDate(event.target.value)}
                required
                type="date"
                value={effectiveDate}
              />
            </label>
            <label className={styles.field}>
              <span>{t("amount")}</span>
              <input
                autoComplete="off"
                inputMode="decimal"
                onChange={(event) => setAmount(event.target.value)}
                pattern="(0|[1-9][0-9]*)(\.[0-9]{1,8})?"
                required
                value={amount}
              />
            </label>
          </>
        ) : (
          <>
            <label className={styles.field}>
              <span>{t("accountName")}</span>
              <input
                autoComplete="off"
                maxLength={120}
                onChange={(event) => setName(event.target.value)}
                required
                value={name}
              />
            </label>
            {formMode.kind === "create" && (
              <label className={styles.field}>
                <span>{t("initialCapital")}</span>
                <input
                  autoComplete="off"
                  inputMode="decimal"
                  onChange={(event) => setAmount(event.target.value)}
                  pattern="(0|[1-9][0-9]*)([.,][0-9]{1,8})?"
                  placeholder="0"
                  value={amount}
                />
              </label>
            )}
            <BankPicker onChange={setInstitution} value={institution} />
          </>
        )}
        {actionError && (
          <p className={styles.error} role="alert">
            {actionError}
          </p>
        )}
        <div className={styles.actions}>
          <Button
            disabled={saving}
            type="submit"
          >
            {saving ? t("saving") : t("save")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
