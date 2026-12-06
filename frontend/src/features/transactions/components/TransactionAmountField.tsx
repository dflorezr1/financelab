import type { TransactionsState } from "../hooks/useTransactions.ts";
import { MoneyInput } from "../../../shared/components/MoneyInput.tsx";
import styles from "./TransactionForm.module.css";

type Props = Pick<TransactionsState, "t" | "locale" | "setAmount" | "amount">;

export function TransactionAmountField({
  t,
  locale,
  setAmount,
  amount,
}: Props) {
  return (
    <label className={styles.amount}>
      <span>{t("amount")}</span>

      <MoneyInput
        autoComplete="off"
        maxLength={25}
        onValueChange={setAmount}
        pattern="(0|[1-9][0-9]*)([.,][0-9]{1,2})?"
        placeholder={locale === "es" ? "0,00" : "0.00"}
        required
        value={amount}
      />
    </label>
  );
}
