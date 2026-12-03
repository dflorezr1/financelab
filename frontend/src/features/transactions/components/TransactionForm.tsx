import { Icon } from "../../../shared/Icons.tsx";
import { Button } from "../../../shared/components/Button.tsx";
import { TransactionTypeSelector } from "./TransactionTypeSelector.tsx";
import { TransactionAmountField } from "./TransactionAmountField.tsx";
import type { TransactionsState } from "../hooks/useTransactions.ts";
import styles from "./TransactionForm.module.css";

type Props = Pick<TransactionsState,
  "formOpen"
  | "reversalTarget"
  | "t"
  | "closeForm"
  | "submitEntry"
  | "transactionKind"
  | "sourceAccountId"
  | "setSourceAccountId"
  | "setDestinationAccountId"
  | "balanceSheetAccounts"
  | "destinationAccountId"
  | "categoryId"
  | "setCategoryId"
  | "eligibleCategories"
  | "description"
  | "setDescription"
  | "effectiveDate"
  | "setEffectiveDate"
  | "actionError"
  | "data"
  | "saving"
  | "selectTransactionKind"
  | "locale"
  | "setAmount"
  | "amount"
>;

export function TransactionForm(state: Props) {
  const {
    formOpen,
    reversalTarget,
    t,
    closeForm,
    submitEntry,
    transactionKind,
    sourceAccountId,
    setSourceAccountId,
    setDestinationAccountId,
    balanceSheetAccounts,
    destinationAccountId,
    categoryId,
    setCategoryId,
    eligibleCategories,
    description,
    setDescription,
    effectiveDate,
    setEffectiveDate,
    actionError,
    data,
    saving,
  } = state;
  return (
    <>
      {formOpen && (
        <section className={styles.formSection}>
          <div className={styles.heading}>
            <h1>{reversalTarget ? t("reverseTransaction") : t("newMovementTitle")}</h1>
            <Button variant="secondary" onClick={closeForm}>
              {reversalTarget ? t("cancel") : t("viewMovements")}
            </Button>
          </div>
          <form className={styles.form} onSubmit={(event) => void submitEntry(event)}>
            <TransactionTypeSelector {...state} />
            <TransactionAmountField {...state} />
            {!reversalTarget && (
              <>
                <label className={styles.control}>
                  <Icon name="account" />
                  <span>{transactionKind === "transfer" ? t("fromAccount") : t("account")}</span>
                  <select
                    aria-label={transactionKind === "transfer" ? t("fromAccount") : t("account")}
                    onChange={(event) => {
                      setSourceAccountId(event.target.value);
                      setDestinationAccountId("");
                    }}
                    required
                    value={sourceAccountId}
                  >
                    <option value="">
                      {transactionKind === "transfer" ? t("fromAccount") : t("account")}
                    </option>
                    {balanceSheetAccounts.map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.name}
                      </option>
                    ))}
                  </select>
                </label>
                {transactionKind === "transfer" && (
                  <label className={styles.control}>
                    <Icon name="account" />
                    <span>{t("toAccount")}</span>
                    <select
                      aria-label={t("toAccount")}
                      onChange={(event) =>
                        setDestinationAccountId(event.target.value)
                      }
                      required
                      value={destinationAccountId}
                    >
                      <option value="">{t("toAccount")}</option>
                      {balanceSheetAccounts
                        .filter((account) => account.id !== sourceAccountId)
                        .map((account) => (
                          <option key={account.id} value={account.id}>
                            {account.name}
                          </option>
                        ))}
                    </select>
                  </label>
                )}
                {transactionKind !== "transfer" && (
                  <label className={styles.control}>
                    <Icon name="tag" />
                    <span>{t("category")}</span>
                    <select
                      aria-label={t("category")}
                      onChange={(event) => setCategoryId(event.target.value)}
                      value={categoryId}
                    >
                      <option value="">{t("category")}</option>
                      {eligibleCategories.map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </>
            )}
            <label className={styles.control}>
              <Icon name="edit" />
              <span>{t("movementConcept")}</span>
              <input
                aria-label={t("movementConcept")}
                autoComplete="off"
                maxLength={240}
                onChange={(event) => setDescription(event.target.value)}
                placeholder={t("movementConcept")}
                required
                value={description}
              />
            </label>
            <label className={styles.control}>
              <Icon name="calendar" />
              <span>{t("date")}</span>
              <input
                aria-label={t("effectiveDate")}
                onChange={(event) => setEffectiveDate(event.target.value)}
                required
                type="date"
                value={effectiveDate}
              />
            </label>
            {actionError && (
              <p className={styles.error} role="alert">
                {actionError}
              </p>
            )}
            {!reversalTarget && data &&
              ((transactionKind === "income" &&
                !balanceSheetAccounts.length) ||
                (transactionKind === "expense" &&
                  !balanceSheetAccounts.length) ||
                (transactionKind === "transfer" &&
                  balanceSheetAccounts.length < 2)) && (
                <p className={styles.hint}>{t("transactionAccountsRequired")}</p>
              )}
            <div>
              <Button
                className={styles.submit}
                disabled={
                  saving ||
                  (!reversalTarget &&
                    (transactionKind === "transfer"
                      ? balanceSheetAccounts.length < 2
                      : !balanceSheetAccounts.length))
                }
                type="submit"
              >
                {saving ? t("saving") : t("saveMovement")}
              </Button>
            </div>
          </form>
        </section>
      )}
    </>
  );
}
