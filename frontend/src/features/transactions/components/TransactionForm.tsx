import { Icon } from "../../../shared/Icons.tsx";
import { TransactionTypeSelector } from "./TransactionTypeSelector.tsx";
import { TransactionAmountField } from "./TransactionAmountField.tsx";
import type { TransactionsState } from "../hooks/useTransactions.ts";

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
        <section className="finance-form transaction-form">
          <div className="accounts-form__heading">
            <h1>{reversalTarget ? t("reverseTransaction") : t("newMovementTitle")}</h1>
            <button className="text-button" onClick={closeForm} type="button">
              {reversalTarget ? t("cancel") : t("viewMovements")}
            </button>
          </div>
          <form onSubmit={(event) => void submitEntry(event)}>
            <TransactionTypeSelector {...state} />
            <TransactionAmountField {...state} />
            {!reversalTarget && (
              <>
                <label className="transaction-control transaction-control--select">
                  <Icon name="account" />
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
                  <label className="transaction-control transaction-control--select">
                    <Icon name="account" />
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
                  <label className="transaction-control transaction-control--select">
                    <Icon name="tag" />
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
            <label className="transaction-control transaction-control--concept">
              <Icon name="edit" />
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
            <label className="transaction-control transaction-control--date">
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
              <p className="form-error" role="alert">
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
                <p className="finance-form__hint">{t("transactionAccountsRequired")}</p>
              )}
            <div className="accounts-form__actions">
              <button
                className="primary-button"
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
              </button>
            </div>
          </form>
        </section>
      )}
    </>
  );
}
