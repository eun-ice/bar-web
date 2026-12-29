import assert from "node:assert/strict";
import { test } from "node:test";
import {
  copyMemory,
  imageParts,
  PAGE_BYTES,
  readImage,
} from "../../../pages/player/snapshot/image.mjs";
import { bestWidth, joined, smallImage } from "./snapshot-layout.ts";

// Records of 40 bytes: a counter, its square and zeros.
function records(bytes: Uint8Array): Uint8Array {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  for (let at = 0; at + 40 <= bytes.length; at += 40) {
    view.setUint32(at, at / 40, true);
    view.setUint32(at + 8, (at / 40) ** 2, true);
  }
  return bytes;
}

test("records are found by their width, noise is left as it is", () => {
  assert.equal(bestWidth(records(new Uint8Array(8 * PAGE_BYTES))), 40);
  assert.equal(bestWidth(crypto.getRandomValues(new Uint8Array(PAGE_BYTES))), 1);
});

test("neighbouring slices are one run", () => {
  assert.deepEqual(
    joined([
      [6, 2],
      [8, 8],
      [24, 8],
    ]),
    [
      [6, 10],
      [24, 8],
    ],
  );
});

test("a snapshot laid out anew gives back the same memory and head", async () => {
  const memory = new Uint8Array(40 * PAGE_BYTES);
  records(memory.subarray(8 * PAGE_BYTES, 16 * PAGE_BYTES));
  memory[33 * PAGE_BYTES] = 1;
  const plain = new Blob(await imageParts(copyMemory(memory), { threads: 3 }));
  const { image, head } = await smallImage(plain.stream());
  let restored = new Uint8Array(0);
  const read = await readImage(new Blob([image]).stream(), () => {
    restored = new Uint8Array(memory.length);
    return restored;
  });
  assert.equal(head.threads, 3);
  assert.deepEqual(
    read.groups.map((group: { width: number }) => group.width),
    [1, 40],
  );
  assert.deepEqual(restored, memory);
});
