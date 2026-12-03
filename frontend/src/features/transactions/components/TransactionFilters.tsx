import { Icon } from "../../../shared/Icons.tsx";
import type { EntryType } from "../transactionsPresentation.ts";
import type { TransactionsState } from "../hooks/useTransactions.ts";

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
      <div className="finance-recent-toolbar">
        <h2>{t("recentMovements")}</h2>
        <button
          aria-controls="transaction-filters"
          aria-expanded={filtersOpen}
          className="finance-filter-toggle"
          onClick={() => setFiltersOpen((open) => !open)}
          type="button"
        >
          <Icon name="settings" />
          <span>{t("transactionFilters")}</span>
        </button>
      </div>
      <section
        aria-label={t("transactionFilters")}
        className={`surface finance-filters${filtersOpen ? " finance-filters--open" : ""}`}
        id="transaction-filters"
      >
        <label className="accounts-form__field">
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
        <label className="accounts-form__field">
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
        <label className="accounts-form__field">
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
        <label className="accounts-form__field">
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
        <label className="accounts-form__field">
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
      </section>
    </>
  );
}
