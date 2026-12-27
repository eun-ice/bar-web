import assert from "node:assert/strict";
import { test } from "node:test";
import { lazyFile } from "./lazy-file.mjs";

test("a lazy file is fetched once, at its first read", async () => {
  let fetches = 0;
  const file = lazyFile(4, () => {
    fetches++;
    return new Uint8Array([1, 2, 3, 4]);
  });
  assert.equal(file.size, 4);
  assert.equal(fetches, 0);
  assert.deepEqual([...new Uint8Array(await file.slice(1, 3).arrayBuffer())], [2, 3]);
  assert.equal(file.slice(3, 9).size, 1);
  assert.equal(fetches, 1);
});

test("a part that is here is not fetched for", async () => {
  const fetched = [];
  const part = (start, end) => (end <= 2 ? new Uint8Array([9, 8]).subarray(start, end) : null);
  const file = lazyFile(4, () => fetched.push(1) && new Uint8Array(4), part);
  assert.deepEqual([...new Uint8Array(await file.slice(1, 2).arrayBuffer())], [8]);
  assert.equal(fetched.length, 0);
  file.slice(0, 9);
  assert.equal(fetched.length, 1);
});
