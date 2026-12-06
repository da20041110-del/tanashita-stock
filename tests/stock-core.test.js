import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  calculateStockChange,
  normalizePos,
  normalizeQuantity,
  normalizeShelf
} from "../stock-core.js";

describe("POS and shelf validation", () => {
  it("accepts a 13-digit POS and rejects malformed values", () => {
    assert.equal(normalizePos("4901234567890"), "4901234567890");
    assert.throws(() => normalizePos("123"));
    assert.throws(() => normalizePos("４９０１２３４５６７８９０"));
  });

  it("normalizes shelf numbers and limits them to 01 through 79", () => {
    assert.equal(normalizeShelf("3"), "03");
    assert.equal(normalizeShelf("No.79"), "79");
    assert.throws(() => normalizeShelf("00"));
    assert.throws(() => normalizeShelf("80"));
  });

  it("accepts only positive whole-number quantities", () => {
    assert.equal(normalizeQuantity("12"), 12);
    for (const value of [0, -1, 1.5, "abc", 10000]) {
      assert.throws(() => normalizeQuantity(value));
    }
  });
});

describe("atomic stock calculation rules", () => {
  it("adds incoming quantity", () => {
    assert.deepEqual(calculateStockChange("IN", 4, 3), {
      beforeQuantity: 4, afterQuantity: 7, quantity: 3
    });
  });

  it("subtracts outgoing quantity", () => {
    assert.deepEqual(calculateStockChange("OUT", 4, 3), {
      beforeQuantity: 4, afterQuantity: 1, quantity: 3
    });
  });

  it("rejects stock going below zero", () => {
    assert.throws(() => calculateStockChange("OUT", 2, 3), /在庫が不足/);
  });

  it("rejects invalid movement types and corrupt stock", () => {
    assert.throws(() => calculateStockChange("MOVE", 2, 1));
    assert.throws(() => calculateStockChange("IN", -1, 1));
  });
});
