import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const catalog = JSON.parse(readFileSync(new URL("../products.json", import.meta.url), "utf8"));

describe("store product catalog", () => {
  it("contains a useful catalog with unique 13-digit POS keys", () => {
    const entries = Object.entries(catalog);
    assert.ok(entries.length > 1000, "catalog unexpectedly small");
    assert.equal(new Set(entries.map(([pos]) => pos)).size, entries.length);
    for (const [pos, product] of entries) {
      assert.match(pos, /^[0-9]{13}$/);
      assert.equal(typeof product.name, "string");
      assert.ok(product.name.trim().length > 0);
      assert.ok(product.name.length <= 120);
      assert.deepEqual(Object.keys(product), ["name"]);
    }
  });

  it("does not contain price or staff-specific data", () => {
    for (const product of Object.values(catalog)) {
      assert.equal("price" in product, false);
      assert.equal("staffName" in product, false);
      assert.equal("salesFloorNos" in product, false);
    }
  });
});
