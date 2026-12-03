import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { navigationItems } from "../src/shared/navigation.ts";

describe("mobile navigation", () => {
  it("exposes the four primary finance routes", () => {
    assert.deepEqual(
      navigationItems.map(({ id, path }) => [id, path]),
      [
        ["home", "/personal-finance"],
        ["movements", "/personal-finance/transactions"],
        ["budget", "/budget"],
        ["evolution", "/personal-finance/evolution"],
      ],
    );
  });
});
