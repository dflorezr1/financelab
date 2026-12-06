import { Icon } from "../../../shared/Icons.tsx";
import { Card } from "../../../shared/components/Card.tsx";
import { adjacentMonth, formatMonth } from "../../../shared/utils/budgetPresentation.ts";
import type { TransactionsState } from "../hooks/useTransactions.ts";
import styles from "./TransactionFilters.module.css";

type Props = Pick<
  TransactionsState,
  | "t"
  | "filtersOpen"
  | "setFiltersOpen"
  | "setDateFrom"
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
  | "searchText"
  | "setSearchText"
  | "isSearching"
  | "sort"
  | "setSort"
  | "locale"
  | "month"
  | "setMonth"
>;

export function TransactionFilters(state: Props) {
  const {
    t,
    filtersOpen,
    setFiltersOpen,
    setDateFrom,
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
    searchText,
    setSearchText,
    isSearching,
    sort,
    setSort,
    locale,
    month,
    setMonth,
  } = state;

  return (
    <>
      <div className={styles.toolbar}>
        <label className={styles.search}>
          <Icon name="search" />
          <input
            aria-label={t("searchTransactions")}
            maxLength={100}
            onChange={(event) => setSearchText(event.target.value)}
            placeholder={t("searchTransactions")}
            type="search"
            value={searchText}
          />
        </label>
        <button
          aria-label={t("transactionFilters")}
          aria-controls="transaction-filters"
          aria-expanded={filtersOpen}
          className={styles.filterButton}
          onClick={() => setFiltersOpen((open) => !open)}
          type="button"
        >
          <Icon name="quant" />
          {(dateFrom || dateTo || accountFilter || categoryFilter) && (
            <span className={styles.activeDot} />
          )}
        </button>
      </div>
      <Card
        aria-label={t("transactionFilters")}
        className={styles.filters}
        hidden={!filtersOpen}
        id="transaction-filters"
      >
        <label className={`${styles.field} ${styles.dateField}`}>
          <span>{t("dateFrom")}</span>
          <input
            max={dateTo || undefined}
            onChange={(event) => setDateFrom(event.target.value)}
            type="date"
            value={dateFrom}
          />
        </label>
        <label className={`${styles.field} ${styles.dateField}`}>
          <span>{t("dateTo")}</span>
          <input
            min={dateFrom || undefined}
            onChange={(event) => setDateTo(event.target.value)}
            type="date"
            value={dateTo}
          />
        </label>
        <label className={styles.field}>
          <span>{t("account")}</span>
          <select
            onChange={(event) => setAccountFilter(event.target.value)}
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
            onChange={(event) => setCategoryFilter(event.target.value)}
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
      </Card>
      <div className={styles.tabs} role="group" aria-label={t("transactionType")}>
        {([
          ["", "tabAll"],
          ["income", "tabIncome"],
          ["expense", "tabExpense"],
          ["transfer", "tabTransfer"],
        ] as const).map(([value, label]) => (
          <button
            aria-pressed={typeFilter === value}
            className={typeFilter === value ? styles.selected : ""}
            key={value}
            onClick={() => setTypeFilter(value)}
            type="button"
          >
            {t(label)}
          </button>
        ))}
      </div>
      <div className={styles.period}>
        {isSearching ? (
          <strong>{t("allMonths")}</strong>
        ) : (
          <div className={styles.monthControls}>
            <button
              aria-label={t("previousMonth")}
              onClick={() => setMonth((value) => adjacentMonth(value, -1))}
              type="button"
            >
              <Icon className={styles.previous} name="chevron" />
            </button>
            <strong>{formatMonth(month, locale)}</strong>
            <button
              aria-label={t("nextMonth")}
              onClick={() => setMonth((value) => adjacentMonth(value, 1))}
              type="button"
            >
              <Icon name="chevron" />
            </button>
          </div>
        )}
        <select
          aria-label={t("sortTransactions")}
          onChange={(event) => setSort(event.target.value === "oldest" ? "oldest" : "newest")}
          value={sort}
        >
          <option value="newest">{t("newestFirst")}</option>
          <option value="oldest">{t("oldestFirst")}</option>
        </select>
      </div>
    </>
  );
}
