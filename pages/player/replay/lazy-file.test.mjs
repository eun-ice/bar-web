import assert from "node:assert/strict";
import { test } from "node:test";
import { lazyFile } from "./lazy-file.mjs";

const bytesOf = async (blob) => [...new Uint8Array(await blob.arrayBuffer())];

function counted() {
  const asked = { times: 0 };
  const parts = [{ from: 1, bytes: new Uint8Array([11, 12, 13]) }];
  const file = lazyFile(5, parts, () => {
    asked.times++;
    return new Blob([new Uint8Array([10, 11, 12, 13, 14])]);
  });
  return { file, asked };
}

test("a part that is here is read without the whole file", async () => {
  const { file, asked } = counted();
  assert.deepEqual(await bytesOf(file.slice(2, 4)), [12, 13]);
  assert.equal(asked.times, 0);
});

test("any other read asks for the whole file, once", async () => {
  const { file, asked } = counted();
  assert.deepEqual(await bytesOf(file.slice(0, 2)), [10, 11]);
  assert.deepEqual(await bytesOf(file.slice(3, 99)), [13, 14]);
  assert.equal(asked.times, 1);
  assert.equal(file.size, 5);
});
