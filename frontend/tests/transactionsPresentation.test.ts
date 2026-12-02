import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  buildEntriesQuery,
  normalizeTransactionAmount,
} from "../src/features/personalFinance/transactions/transactionsPresentation.ts";

describe("transaction presentation", () => {
  it("normalizes the mobile decimal separator without rounding", () => {
    assert.equal(normalizeTransactionAmount("12,005"), "12.005");
    assert.equal(normalizeTransactionAmount("12.005"), "12.005");
  });

  it("sends selected filters and pagination to the API", () => {
    const query = new URLSearchParams(
      buildEntriesQuery({
        limit: 26,
        offset: 25,
        dateFrom: "2026-01-01",
        dateTo: "2026-01-31",
        accountId: "account-1",
        categoryId: "category-1",
        entryType: "expense",
      }),
    );

    assert.equal(query.get("limit"), "26");
    assert.equal(query.get("offset"), "25");
    assert.equal(query.get("date_from"), "2026-01-01");
    assert.equal(query.get("date_to"), "2026-01-31");
    assert.equal(query.get("account_id"), "account-1");
    assert.equal(query.get("category_id"), "category-1");
    assert.equal(query.get("entry_type"), "expense");
  });

  it("omits unset filters", () => {
    const query = new URLSearchParams(
      buildEntriesQuery({
        limit: 26,
        offset: 0,
        dateFrom: "",
        dateTo: "",
        accountId: "",
        categoryId: "",
        entryType: "",
      }),
    );

    assert.deepEqual([...query.keys()], ["limit", "offset"]);
  });
});
