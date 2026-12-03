import { Icon } from "../../../shared/Icons.tsx";
import { Button } from "../../../shared/components/Button.tsx";
import { Card } from "../../../shared/components/Card.tsx";
import type { EntryType } from "../transactionsPresentation.ts";
import type { TransactionsState } from "../hooks/useTransactions.ts";
import styles from "./TransactionFilters.module.css";

type Props = Pick<TransactionsState,
  "t"
  | "filtersOpen"
  | "setFiltersOpen"
  | "setDateFrom"
  | "setOffset"
  | "dateFrom"
  | "setDateTo"
  | "dateTo"
  | "setAccountFilter"
  | "accountFilter"
  | "data"
  | "setCategoryFilter"
  | "categoryFilter"
  | "activeCategories"
  | "setTypeFilter"
  | "typeFilter"
>;

export function TransactionFilters(state: Props) {
  const {
    t,
    filtersOpen,
    setFiltersOpen,
    setDateFrom,
    setOffset,
    dateFrom,
    setDateTo,
    dateTo,
    setAccountFilter,
    accountFilter,
    data,
    setCategoryFilter,
    categoryFilter,
    activeCategories,
    setTypeFilter,
    typeFilter,
  } = state;
  return (
    <>
      <div className={styles.toolbar}>
        <h2>{t("recentMovements")}</h2>
        <Button
          aria-controls="transaction-filters"
          aria-expanded={filtersOpen}
          variant="secondary"
          onClick={() => setFiltersOpen((open) => !open)}
        >
          <Icon name="settings" />
          <span>{t("transactionFilters")}</span>
        </Button>
      </div>
      <Card
        aria-label={t("transactionFilters")}
        className={styles.filters}
        hidden={!filtersOpen}
        id="transaction-filters"
      >
        <label className={styles.field}>
          <span>{t("dateFrom")}</span>
          <input
            onChange={(event) => {
              setDateFrom(event.target.value);
              setOffset(0);
            }}
            type="date"
            value={dateFrom}
          />
        </label>
        <label className={styles.field}>
          <span>{t("dateTo")}</span>
          <input
            onChange={(event) => {
              setDateTo(event.target.value);
              setOffset(0);
            }}
            type="date"
            value={dateTo}
          />
        </label>
        <label className={styles.field}>
          <span>{t("account")}</span>
          <select
            onChange={(event) => {
              setAccountFilter(event.target.value);
              setOffset(0);
            }}
            value={accountFilter}
          >
            <option value="">{t("allAccounts")}</option>
            {(data?.accounts ?? []).map((account) => (
              <option key={account.id} value={account.id}>
                {account.name}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          <span>{t("category")}</span>
          <select
            onChange={(event) => {
              setCategoryFilter(event.target.value);
              setOffset(0);
            }}
            value={categoryFilter}
          >
            <option value="">{t("allCategories")}</option>
            {activeCategories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          <span>{t("transactionType")}</span>
          <select
            onChange={(event) => {
              setTypeFilter(event.target.value as EntryType | "");
              setOffset(0);
            }}
            value={typeFilter}
          >
            <option value="">{t("allTypes")}</option>
            {(["income", "expense", "transfer", "opening_balance", "reversal"] as const).map(
              (entryType) => (
                <option key={entryType} value={entryType}>
                  {t(entryType)}
                </option>
              ),
            )}
          </select>
        </label>
      </Card>
    </>
  );
}
