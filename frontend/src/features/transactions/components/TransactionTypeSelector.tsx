import { Icon } from "../../../shared/Icons.tsx";
import type { TransactionsState } from "../hooks/useTransactions.ts";
import styles from "./TransactionForm.module.css";

type Props = Pick<TransactionsState,
  "reversalTarget"
  | "t"
  | "transactionKind"
  | "selectTransactionKind"
>;

export function TransactionTypeSelector(state: Props) {
  const { reversalTarget, t, transactionKind, selectTransactionKind } = state;
  return (
    <>
      {!reversalTarget && (
        <div
          aria-label={t("transactionType")}
          className={styles.typeSelector}
          role="group"
        >
          {(
            [
              ["income", "income", "income"],
              ["expense", "expense", "expense"],
              ["transfer", "movementTransfer", "transfer"],
            ] as const
          ).map(([kind, label, icon]) => (
            <button
              aria-pressed={transactionKind === kind}
              className={
                transactionKind === kind
                  ? `${styles.typeOption} ${styles.active}`
                  : styles.typeOption
              }
              key={kind}
              onClick={() => selectTransactionKind(kind)}
              type="button"
            >
              <Icon name={icon} />
              <span>{t(label)}</span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}
