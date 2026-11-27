import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { stageState, timeline } from "./content";
import { DEFAULT_ITEMS, timelineState, validateItem } from "./site-content";

const stage = { title: "Registration", body: "Sign-ups open.", icon: "github" };

describe("timeline stages", () => {
  test("the built-in stages keep the same state as content.ts at every boundary", () => {
    const moments = timeline
      .flatMap(({ start, end }) => [start, end])
      .filter((date) => date !== undefined)
      .flatMap((date) => [new Date(date.getTime() - 1), date]);
    for (const now of moments) {
      assert.deepEqual(
        DEFAULT_ITEMS.timeline.map((item) => timelineState(item, now)),
        timeline.map((item) => stageState(item, now)),
        now.toISOString(),
      );
    }
  });

  test("the last day counts in full, in IST", () => {
    const days = { startsOn: "2026-12-12", endsOn: "2027-01-31" };
    assert.equal(timelineState(days, new Date("2026-12-11T23:59:59+05:30")), "upcoming");
    assert.equal(timelineState(days, new Date("2026-12-12T00:00:00+05:30")), "active");
    assert.equal(timelineState(days, new Date("2027-01-31T23:59:59+05:30")), "active");
    assert.equal(timelineState(days, new Date("2027-02-01T00:00:00+05:30")), "done");
  });

  test("no first day is upcoming; no last day stays active", () => {
    assert.equal(timelineState({}), "upcoming");
    assert.equal(timelineState({ startsOn: "2020-01-01" }), "active");
  });
});

describe("validateItem", () => {
  test("accepts every built-in item, so importing and then saving one works", () => {
    for (const kind of ["faq", "timeline", "stats"] as const) {
      for (const item of DEFAULT_ITEMS[kind]) assert.deepEqual(validateItem(kind, item), { ok: true, data: item });
    }
  });

  test("rejects impossible, reversed and half-set dates", () => {
    const errors = (dates: Record<string, string>) => {
      const result = validateItem("timeline", { ...stage, ...dates });
      return result.ok ? [] : Object.keys(result.errors);
    };
    assert.deepEqual(errors({ startsOn: "2027-02-30" }), ["startsOn"]);
    assert.deepEqual(errors({ startsOn: "2027-02-02", endsOn: "2027-02-01" }), ["endsOn"]);
    assert.deepEqual(errors({ endsOn: "2027-02-01" }), ["startsOn"]);
    assert.deepEqual(errors({ startsOn: "2027-02-01", endsOn: "2027-02-01" }), []);
  });

  test("rejects javascript: URLs", () => {
    const result = validateItem("sponsors", { name: "Acme", tier: "gold", url: "javascript:alert(1)" });
    assert.equal(result.ok, false);
  });
});
