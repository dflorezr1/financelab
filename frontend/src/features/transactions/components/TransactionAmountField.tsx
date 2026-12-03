import type { TransactionsState } from "../hooks/useTransactions.ts";
import styles from "./TransactionForm.module.css";

type Props = Pick<TransactionsState,
  "reversalTarget"
  | "t"
  | "locale"
  | "setAmount"
  | "amount"
>;

export function TransactionAmountField(state: Props) {
  const { reversalTarget, t, locale, setAmount, amount } = state;
  return (
    <>
      {!reversalTarget && (
        <label className={styles.amount}>
          <span>{t("amount")}</span>
          <input
            autoComplete="off"
            inputMode="decimal"
            onChange={(event) => setAmount(event.target.value)}
            pattern="(0|[1-9][0-9]*)([.,][0-9]{1,8})?"
            placeholder={locale === "es" ? "0,00 €" : "€0.00"}
            required
            value={amount}
          />
        </label>
      )}
    </>
  );
}
