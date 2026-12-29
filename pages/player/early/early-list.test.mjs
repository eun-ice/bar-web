import assert from "node:assert/strict";
import { test } from "node:test";
import { EARLY_FORMAT, earlyListPath, entryIn, parseEarlyList } from "./early-list.mjs";

const file = (c) => `${c.repeat(64)}.gz`;
const entry = { block: file("a"), minimap: file("b"), spots: {}, sky: [1, 1, 1], colours: [] };
const list = (over = {}) =>
  JSON.stringify({ format: EARLY_FORMAT, maps: { Pinewood: entry }, ...over });

test("a list gives the entry of a map it has", () => {
  const read = parseEarlyList(list());
  assert.deepEqual(entryIn(read, "Pinewood"), entry);
  assert.equal(entryIn(read, "Other"), null);
  assert.equal(entryIn(read, "toString"), null);
  assert.equal(entryIn(null, "Pinewood"), null);
});

test("another format, a strange file name or no JSON is no list", () => {
  assert.equal(parseEarlyList(list({ format: "bar-early-maps-2" })), null);
  assert.equal(parseEarlyList(list({ maps: { Pinewood: { ...entry, block: "../x" } } })), null);
  assert.equal(parseEarlyList(list({ maps: null })), null);
  assert.equal(parseEarlyList("<html>"), null);
});

test("a list belongs to one game version and one block layout", () => {
  assert.notEqual(earlyListPath("a", 13), earlyListPath("b", 13));
  assert.notEqual(earlyListPath("a", 13), earlyListPath("a", 14));
});
