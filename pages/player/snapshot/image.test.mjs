import assert from "node:assert/strict";
import { test } from "node:test";
import {
  copyMemory,
  headOf,
  imageParts,
  PAGE_BYTES,
  readImage,
  slicesOf,
  usedRuns,
} from "./image.mjs";

const memoryWith = (pages, used) => {
  const memory = new Uint8Array(pages * PAGE_BYTES);
  for (const page of used) memory[page * PAGE_BYTES + 5] = page + 1;
  return memory;
};

const streamOf = (parts) => new Blob(parts).stream();

async function roundTrip(memory, state, groups) {
  let restored;
  const image = await readImage(
    streamOf(imageParts(copyMemory(memory, groups), state)),
    ({ memoryBytes }) => {
      restored = new Uint8Array(memoryBytes);
      return restored;
    },
  );
  return { image, restored };
}

test("only pages that are not all zero are used, neighbours as one run", () => {
  assert.deepEqual(usedRuns(memoryWith(8, [1, 2, 6])), [
    [1, 2],
    [6, 1],
  ]);
});

test("an image gives back the memory", async () => {
  const memory = memoryWith(100, [0, 3, 4, 99]);
  const { restored } = await roundTrip(memory, {});
  assert.deepEqual(restored, memory);
});

test("runs are cut where a slice of eight pages ends", () => {
  assert.deepEqual(slicesOf([[6, 12]]), [
    [6, 2],
    [8, 8],
    [16, 2],
  ]);
});

test("an image gives back pages stored as records", async () => {
  const memory = memoryWith(20, [0, 1, 6, 7, 8, 9]);
  const groups = [
    { width: 1, runs: [[0, 2]] },
    { width: 40, runs: [[6, 4]] },
  ];
  const { restored } = await roundTrip(memory, {}, groups);
  assert.deepEqual(restored, memory);
});

test("an image gives back the files and the rest of the head", async () => {
  const files = [
    { path: "/write/a.txt", bytes: Uint8Array.of(1, 2, 3) },
    { path: "/write/empty", bytes: new Uint8Array(0) },
  ];
  const pieces = [{ path: "/content/map", at: 8, bytes: Uint8Array.of(7) }];
  const state = { files, pieces, streams: [{ fd: 3 }] };
  const { image } = await roundTrip(memoryWith(1, [0]), state);
  assert.deepEqual(image.files, files);
  assert.deepEqual(image.pieces, pieces);
  assert.deepEqual(image.streams, [{ fd: 3 }]);
});

test("it is told how much of the memory has come", async () => {
  const parts = imageParts(copyMemory(memoryWith(40, [0, 1, 20, 21])), {});
  const shares = [];
  await readImage(
    streamOf(parts),
    () => new Uint8Array(40 * PAGE_BYTES),
    (share) => shares.push(share),
  );
  assert.deepEqual(shares, [0.5, 1]);
});

test("an image that ends too early is refused", async () => {
  const parts = imageParts(copyMemory(memoryWith(4, [2])), {});
  await assert.rejects(
    readImage(streamOf(parts.slice(0, -1)), () => new Uint8Array(4 * PAGE_BYTES)),
    /ends too early/,
  );
});

test("another file is refused", async () => {
  await assert.rejects(
    readImage(streamOf([new Uint8Array(100)]), () => null),
    /not a snapshot/,
  );
});

test("the head can be read alone", async () => {
  const parts = imageParts(copyMemory(memoryWith(4, [2])), { threads: 3 });
  assert.equal((await headOf(streamOf(parts.slice(0, 2)))).threads, 3);
});
