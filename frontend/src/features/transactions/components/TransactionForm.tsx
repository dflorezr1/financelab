import { Icon } from "../../../shared/Icons.tsx";
import { Button } from "../../../shared/components/Button.tsx";
import { TransactionTypeSelector } from "./TransactionTypeSelector.tsx";
import { TransactionAmountField } from "./TransactionAmountField.tsx";

import type { TransactionsState } from "../hooks/useTransactions.ts";

import styles from "./TransactionForm.module.css";

type Props = Pick<
  TransactionsState,
  | "formOpen"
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

  if (!formOpen) {
    return null;
  }

  const sourceAccount = balanceSheetAccounts.find(
    (account) => account.id === sourceAccountId,
  );

  const destinationAccounts = balanceSheetAccounts.filter(
    (account) =>
      account.id !== sourceAccountId &&
      (!sourceAccount || account.currency === sourceAccount.currency),
  );

  const accountLabel =
    transactionKind === "transfer"
      ? t("fromAccount")
      : transactionKind === "income"
        ? t("receivingAccount")
        : t("fundingAccount");

  return (
    <section className={styles.formSection}>
      <div className={styles.heading}>
        <h1>{t("newMovementTitle")}</h1>

        <Button variant="secondary" disabled={saving} onClick={closeForm}>
          {t("viewMovements")}
        </Button>
      </div>

      <form
        className={styles.form}
        onSubmit={(event) => void submitEntry(event)}
      >
        <TransactionTypeSelector {...state} />
        <TransactionAmountField {...state} />

        <label className={styles.control}>
          <Icon name="account" />
          <span>{accountLabel}</span>

          <select
            aria-label={accountLabel}
            onChange={(event) => {
              setSourceAccountId(event.target.value);
              setDestinationAccountId("");
            }}
            required
            value={sourceAccountId}
          >
            <option value="">{accountLabel}</option>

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
              onChange={(event) => setDestinationAccountId(event.target.value)}
              required
              value={destinationAccountId}
            >
              <option value="">{t("toAccount")}</option>

              {destinationAccounts.map((account) => (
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
              <option value="">{t("noCategory")}</option>

              {eligibleCategories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>
        )}

        <label className={styles.control}>
          <Icon name="edit" />
          <span>{t("movementConcept")}</span>

          <input
            aria-label={t("movementConcept")}
            autoComplete="off"
            maxLength={1000}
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
            type="date"
            required
            value={effectiveDate}
            onChange={(event) => setEffectiveDate(event.target.value)}
          />
        </label>

        {actionError && (
          <p className={styles.error} role="alert">
            {actionError}
          </p>
        )}

        {data &&
          (balanceSheetAccounts.length === 0 ||
            (transactionKind === "transfer" &&
              destinationAccounts.length === 0)) && (
            <p className={styles.hint}>{t("transactionAccountsRequired")}</p>
          )}

        <div>
          <Button
            className={styles.submit}
            disabled={
              saving ||
              !sourceAccountId ||
              (transactionKind === "transfer" && !destinationAccountId)
            }
            type="submit"
          >
            {saving ? t("saving") : t("saveMovement")}
          </Button>
        </div>
      </form>
    </section>
  );
}
