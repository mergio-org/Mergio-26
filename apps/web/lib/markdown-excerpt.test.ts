import assert from "node:assert/strict";
import { test } from "node:test";

import { excerpt } from "../components/projects/markdown";

test("excerpt keeps hyphens inside words", () => {
  assert.equal(
    excerpt("An open-source, self-hosted tool for small teams."),
    "An open-source, self-hosted tool for small teams.",
  );
});

test("excerpt still removes list markers", () => {
  assert.equal(excerpt("- first item\n- second item"), "first item second item");
  assert.equal(excerpt("- outer\n    - nested"), "outer nested");
});

test("excerpt still removes horizontal rules", () => {
  assert.equal(excerpt("before\n\n---\n\nafter"), "before after");
  assert.equal(excerpt("before\n\n- - -\n\nafter"), "before after");
  assert.equal(excerpt("before\n\n***\n\nafter"), "before after");
});

test("excerpt removes markers inside blockquotes", () => {
  assert.equal(excerpt("> - quoted item"), "quoted item");
  assert.equal(excerpt("> ---"), "");
});

test("excerpt keeps ordinary numbered text", () => {
  assert.equal(excerpt("2024. A year in review"), "2024. A year in review");
  assert.equal(excerpt("1234567890. Not a list"), "1234567890. Not a list");
});

test("excerpt keeps hyphens when it truncates a meta description", () => {
  const text = excerpt(
    "A self-hosted, open-source project card excerpt that keeps its hyphens when the text is cut short.",
    60,
  );
  assert.equal(text, "A self-hosted, open-source project card excerpt that keeps…");
});
