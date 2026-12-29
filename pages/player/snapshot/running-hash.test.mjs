import assert from "node:assert/strict";
import { test } from "node:test";
import { RunningHash } from "./running-hash.mjs";

const BYTES = Uint8Array.from({ length: 2_500_000 }, (_, i) => i % 251);

async function hashIn(parts) {
  const hash = new RunningHash();
  for (const part of parts) await hash.add(part);
  return hash.result();
}

test("the hash is the same however the bytes are cut", async () => {
  const cuts = [BYTES.subarray(0, 10), BYTES.subarray(10, 1_900_000), BYTES.subarray(1_900_000)];
  assert.equal(await hashIn(cuts), await hashIn([BYTES]));
});

test("another byte gives another hash, in the first block and the last", async () => {
  const good = await hashIn([BYTES]);
  for (const at of [0, BYTES.length - 1]) {
    const changed = BYTES.slice();
    changed[at] ^= 1;
    assert.notEqual(await hashIn([changed]), good);
  }
});
