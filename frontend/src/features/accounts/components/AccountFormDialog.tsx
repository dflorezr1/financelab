import { useI18n } from "../../../shared/useI18n.ts";
import { Dialog } from "../../../shared/components/Dialog.tsx";
import type { useAccountForm } from "../hooks/useAccountForm.ts";
import { BankPicker } from "./BankPicker.tsx";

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
      backdropClassName="budget-dialog-backdrop"
      className="surface accounts-form accounts-dialog"
      label={formTitle}
      onClose={resetForm}
      dismissDisabled={saving}
    >
      <div className="accounts-form__heading">
        <h2>{formTitle}</h2>
        <button className="text-button" onClick={resetForm} type="button">
          {t("cancel")}
        </button>
      </div>
      <form onSubmit={(event) => void submitForm(event)}>
        {formMode.kind === "opening" ? (
          <>
            <label className="accounts-form__field">
              <span>{t("effectiveDate")}</span>
              <input
                onChange={(event) => setEffectiveDate(event.target.value)}
                required
                type="date"
                value={effectiveDate}
              />
            </label>
            <label className="accounts-form__field">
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
            <label className="accounts-form__field">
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
              <label className="accounts-form__field">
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
          <p className="form-error" role="alert">
            {actionError}
          </p>
        )}
        <div className="accounts-form__actions">
          <button
            className="primary-button"
            disabled={saving}
            type="submit"
          >
            {saving ? t("saving") : t("save")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
