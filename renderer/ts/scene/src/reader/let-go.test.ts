import assert from "node:assert/strict";
import { test } from "node:test";
import { letGo } from "./let-go.ts";

test("bytes let go hold no memory any more", () => {
  const bytes = new Uint8Array(100);
  letGo(bytes);
  assert.equal(bytes.length, 0);
});

test("parts of one buffer can be let go one after another", () => {
  const { buffer } = new Uint8Array(100);
  const parts = [new Uint8Array(buffer, 0, 50), new Uint8Array(buffer, 50, 50)];
  parts.forEach(letGo);
  assert.deepEqual(
    parts.map((part) => part.length),
    [0, 0],
  );
});

test("the engine's own memory is left as it is", () => {
  const shared = new Uint8Array(new SharedArrayBuffer(8));
  letGo(shared);
  assert.equal(shared.length, 8);
});
