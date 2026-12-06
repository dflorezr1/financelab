import { useEffect, useMemo, useState } from "react";
import { monthKey } from "../../../shared/utils/budgetPresentation.ts";
import { buildEntriesQuery } from "../transactionsPresentation.ts";
import type { EntryType, TransactionSort } from "../transactionsPresentation.ts";

export function useTransactionFilters() {
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [accountFilter, setAccountFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState<EntryType | "">("");
  const [month, setMonth] = useState(() => monthKey(new Date()));
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<TransactionSort>("newest");

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchText.trim()), 250);
    return () => clearTimeout(timer);
  }, [searchText]);

  const query = useMemo(() => {
    return buildEntriesQuery({
      month,
      dateFrom,
      dateTo,
      accountId: accountFilter,
      categoryId: categoryFilter,
      entryType: typeFilter,
      search,
      sort,
    });
  }, [accountFilter, categoryFilter, dateFrom, dateTo, month, typeFilter, search, sort]);

  return {
    dateFrom, setDateFrom, dateTo, setDateTo, accountFilter, setAccountFilter,
    categoryFilter, setCategoryFilter, typeFilter, setTypeFilter, month, setMonth,
    filtersOpen, setFiltersOpen, searchText, setSearchText, isSearching: Boolean(search),
    sort, setSort, query,
  };
}
