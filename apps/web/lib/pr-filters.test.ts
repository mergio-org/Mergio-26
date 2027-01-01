import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  LEVEL_FILTERS,
  PR_FILTERS,
  parseLevelFilter,
  parsePrFilter,
} from "./pr-filters";

describe("parsePrFilter", () => {
  test("accepts every known filter", () => {
    for (const key of Object.keys(PR_FILTERS)) {
      assert.equal(parsePrFilter(key), key);
    }
  });

  test("rejects unknown values and inherited object keys", () => {
    for (const value of ["bogus", "toString", "constructor", "__proto__", "hasOwnProperty"]) {
      assert.equal(parsePrFilter(value), null, value);
    }
  });

  test("rejects a missing value", () => {
    assert.equal(parsePrFilter(null), null);
    assert.equal(parsePrFilter(undefined), null);
    assert.equal(parsePrFilter(""), null);
  });
});

describe("parseLevelFilter", () => {
  test("accepts every known level", () => {
    for (const key of Object.keys(LEVEL_FILTERS)) {
      assert.equal(parseLevelFilter(key), key);
    }
  });

  test("rejects unknown values and inherited object keys", () => {
    for (const value of ["bogus", "toString", "constructor", "__proto__"]) {
      assert.equal(parseLevelFilter(value), null, value);
    }
  });
});
