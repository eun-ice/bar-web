import assert from "node:assert/strict";
import { test } from "node:test";
import { fromColumns, toColumns } from "./columns.mjs";

test("records are stored column by column, the rest after them", () => {
  assert.deepEqual([...toColumns(Uint8Array.of(1, 2, 3, 4, 5, 6, 7), 3)], [1, 4, 2, 5, 3, 6, 7]);
});

test("records come back", () => {
  const bytes = Uint8Array.from({ length: 100 }, (_, i) => i * 7);
  for (const width of [1, 8, 24, 40]) {
    const target = new Uint8Array(100);
    fromColumns(toColumns(bytes, width), width, target);
    assert.deepEqual(target, bytes);
  }
});
