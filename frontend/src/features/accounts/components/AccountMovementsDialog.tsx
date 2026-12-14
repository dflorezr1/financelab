import { useEffect, useRef, useState } from "react";

import { deleteAccount } from "../accountsApi.ts";
import { Icon } from "../../../shared/Icons.tsx";
import { Button } from "../../../shared/components/Button.tsx";
import { useI18n } from "../../../shared/useI18n.ts";
import type { AccountRecord } from "../../../shared/utils/accountPresentation.ts";
import { shiftMonth } from "../../../shared/utils/accountMovements.ts";
import { BankLogo } from "../../../shared/components/BankLogo.tsx";
import { Card } from "../../../shared/components/Card.tsx";
import { Dialog } from "../../../shared/components/Dialog.tsx";
import { findBankBrand } from "../bankBrands.tsx";
import { AccountMovementsList } from "./AccountMovementsList.tsx";
import { AccountTransactionForm } from "./AccountTransactionForm.tsx";
import { TransactionEditorDialog } from "../../transactions/components/TransactionEditorDialog.tsx";
import type { TransactionRecord } from "../../transactions/transactionsTypes.ts";
import {
  errorMessage,
  movementMoney,
  movementTabs as tabs,
  movementTone as tone,
} from "../accountsPresentation.ts";
import type { MovementTab } from "../accountsTypes.ts";
import { useAccountMovements } from "../hooks/useAccountMovements.ts";
import { usePersonalFinanceRefresh } from "../../../shared/hooks/personalFinanceRefresh.ts";
import { formatMonth } from "../../../shared/utils/budgetPresentation.ts";
import styles from "./AccountMovementsDialog.module.css";

function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export function AccountMovementsDialog({
  account,
  accounts,
  balance,
  hidden,
  editingAccount,
  onClose,
  onEdit,
}: {
  account: AccountRecord;
  accounts: AccountRecord[];
  balance: string;
  hidden: boolean;
  editingAccount: boolean;
  onClose: () => void;
  onEdit: () => void;
}) {
  const { locale, t } = useI18n();
  const [month, setMonth] = useState(currentMonth);
  const [tab, setTab] = useState<MovementTab>("all");
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [addingMovement, setAddingMovement] = useState(false);
  const addMovementButton = useRef<HTMLButtonElement | null>(null);
  const [selectedMovement, setSelectedMovement] =
    useState<TransactionRecord | null>(null);
  const { refresh } = usePersonalFinanceRefresh();
  const { ready, error, visible, income, expense, net } = useAccountMovements(
    account,
    month,
    tab,
  );

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (deleting || addingMovement || selectedMovement || editingAccount) return;
        if (confirmingDelete) {
          setConfirmingDelete(false);
          setDeleteError(null);
        } else {
          onClose();
        }
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [addingMovement, deleting, confirmingDelete, editingAccount, onClose, selectedMovement]);

  async function confirmDelete() {
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteAccount(account.id);
      onClose();
      refresh();
    } catch (error) {
      setDeleteError(errorMessage(error, t("accountActionFailed")));
    } finally {
      setDeleting(false);
    }
  }

  const brand = findBankBrand(account.icon);
  const accountMinorUnit =
    new Intl.NumberFormat(locale, {
      style: "currency",
      currency: account.currency,
    }).resolvedOptions().maximumFractionDigits ?? 2;

  const money = (value: string, signed = false) =>
    movementMoney(
      value,
      signed,
      hidden,
      account.currency,
      locale,
      accountMinorUnit,
    );

  return (
    <Dialog
      label={account.name}
      onClose={onClose}
      dismissDisabled={
        deleting || addingMovement || Boolean(selectedMovement) || editingAccount
      }
      className={styles.dialog}
      backdropClassName={styles.backdrop}
    >
      <header className={styles.bar}>
        <button
          aria-label={t("back")}
          disabled={deleting}
          onClick={onClose}
          type="button"
        >
          <Icon name="chevron" />
        </button>
        <h2>{t("movements")}</h2>
        {!confirmingDelete && (
          <button
            aria-label={t("deleteAccount")}
            className={styles.delete}
            disabled={deleting}
            onClick={() => {
              setDeleteError(null);
              setConfirmingDelete(true);
            }}
            type="button"
          >
            <Icon name="trash" />
          </button>
        )}
      </header>

      {confirmingDelete && (
        <div className={styles.confirmation}>
          <p>{t("deleteAccountConfirm").replace("{name}", account.name)}</p>
          {deleteError && (
            <p className={styles.error} role="alert">
              {deleteError}
            </p>
          )}
          <div className={styles.actions}>
            <Button
              variant="secondary"
              disabled={deleting}
              onClick={() => setConfirmingDelete(false)}
              type="button"
            >
              {t("cancel")}
            </Button>
            <Button
              variant="secondary"
              className={styles.deleteAction}
              disabled={deleting}
              onClick={() => void confirmDelete()}
              type="button"
            >
              {deleting ? t("deleting") : t("deleteAccount")}
            </Button>
          </div>
        </div>
      )}

      {!confirmingDelete && (
        <>
          <Card className={styles.account}>
            <button
              aria-label={t("editAccount")}
              className={styles.logo}
              onClick={onEdit}
              type="button"
            >
              {brand ? (
                <BankLogo brand={brand} />
              ) : (
                <span aria-hidden="true">
                  {account.name.trim().charAt(0).toUpperCase()}
                </span>
              )}
            </button>
            <div>
              <strong>{account.name}</strong>
            </div>
            <strong className={styles.balance}>{money(balance)}</strong>
          </Card>

          <Button variant="secondary" onClick={onEdit} type="button">
            {t("editAccount")}
          </Button>

          {!account.is_archived && (
            <Button
              onClick={(event) => {
                addMovementButton.current = event.currentTarget;
                setAddingMovement(true);
              }}
              type="button"
            >
              {t("newTransaction")}
            </Button>
          )}

          <div className={styles.tabs} role="tablist">
            {tabs.map((item) => (
              <button
                aria-selected={tab === item.id}
                key={item.id}
                onClick={() => setTab(item.id)}
                role="tab"
                type="button"
              >
                {t(item.label)}
              </button>
            ))}
          </div>

          <div className={styles.month}>
            <div>
              <button
                aria-label={t("previousMonth")}
                onClick={() => setMonth(shiftMonth(month, -1))}
                type="button"
              >
                <Icon className={styles.previous} name="chevron" />
              </button>
              <strong>{`${formatMonth(month, locale, false)} ${month.slice(0, 4)}`}</strong>
              <button
                aria-label={t("nextMonth")}
                onClick={() => setMonth(shiftMonth(month, 1))}
                type="button"
              >
                <Icon name="chevron" />
              </button>
            </div>
            <span className={`${styles.net} ${styles[tone(net)]}`}>
              {money(net, true)}
            </span>
          </div>

          <AccountMovementsList
            ready={ready}
            error={error}
            visible={visible}
            money={money}
            onEdit={setSelectedMovement}
          />

          <footer className={styles.totals}>
            <strong>
              {t("movementsCount").replace("{count}", String(visible.length))}
            </strong>
            <span className={styles.positive}>{money(income, true)}</span>
            <span className={styles.negative}>{money(expense)}</span>
            <span className={`${styles.net} ${styles[tone(net)]}`}>
              {money(net, true)}
            </span>
          </footer>
        </>
      )}
      {addingMovement && (
        <AccountTransactionForm
          accountId={account.id}
          onClose={() => {
            setAddingMovement(false);
            addMovementButton.current?.focus();
          }}
        />
      )}
      {selectedMovement && (
        <TransactionEditorDialog
          transaction={selectedMovement}
          accounts={accounts}
          onClose={() => setSelectedMovement(null)}
        />
      )}
    </Dialog>
  );
}
