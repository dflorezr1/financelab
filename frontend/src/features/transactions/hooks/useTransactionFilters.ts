import { useMemo, useState } from "react";
import { buildEntriesQuery, pageSize } from "../transactionsPresentation.ts";
import type { EntryType } from "../transactionsPresentation.ts";

export function useTransactionFilters() {
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [accountFilter, setAccountFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState<EntryType | "">("");
  const [offset, setOffset] = useState(0);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const query = useMemo(() => {
    return buildEntriesQuery({
      limit: pageSize + 1,
      offset,
      dateFrom,
      dateTo,
      accountId: accountFilter,
      categoryId: categoryFilter,
      entryType: typeFilter,
    });
  }, [accountFilter, categoryFilter, dateFrom, dateTo, offset, typeFilter]);

  return {
    dateFrom, setDateFrom, dateTo, setDateTo, accountFilter, setAccountFilter,
    categoryFilter, setCategoryFilter, typeFilter, setTypeFilter, offset, setOffset,
    filtersOpen, setFiltersOpen, query,
  };
}
