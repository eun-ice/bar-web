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
    streamOf(await imageParts(copyMemory(memory, groups), state)),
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

// What onRead hears as the image comes in, cut into equal chunks.
async function sharesOf(state, { downloadBytes, chunkBytes }) {
  const image = new Blob(await imageParts(copyMemory(memoryWith(40, [0, 1, 20, 21])), state));
  const chunks = new TransformStream({
    async transform(chunk, out) {
      for (let at = 0; at < chunk.length; at += chunkBytes)
        out.enqueue(chunk.subarray(at, at + chunkBytes));
    },
  });
  const shares = [];
  const onRead = (share) => shares.push(share);
  const makeMemory = () => new Uint8Array(40 * PAGE_BYTES);
  await readImage(image.stream().pipeThrough(chunks), makeMemory, { onRead, downloadBytes });
  return shares;
}

test("it is told how much has come, while it comes", async () => {
  const shares = await sharesOf({}, { downloadBytes: 1000, chunkBytes: PAGE_BYTES / 4 });
  assert.ok(shares.length >= 16);
  assert.deepEqual(
    shares,
    shares.toSorted((a, b) => a - b),
  );
  assert.equal(shares.at(-1), 1);
});

test("the files count by their size in the download, which they hardly shrink in", async () => {
  const files = [{ path: "/write/a", bytes: new Uint8Array(20) }];
  const shares = await sharesOf({ files }, { downloadBytes: 80, chunkBytes: 2 * PAGE_BYTES });
  assert.equal(shares[0], 0.25);
  assert.equal(shares.at(-1), 1);
});

test("an image that ends too early is refused", async () => {
  const parts = await imageParts(copyMemory(memoryWith(4, [2])), {});
  await assert.rejects(
    readImage(streamOf(parts.slice(0, -1)), () => new Uint8Array(4 * PAGE_BYTES)),
    /ends too early/,
  );
});

const imageBytes = async (memory) =>
  new Uint8Array(await new Blob(await imageParts(copyMemory(memory), {})).arrayBuffer());

async function readChunks(chunks, bytes) {
  const restored = new Uint8Array(bytes);
  await readImage(ReadableStream.from(chunks), () => restored);
  return restored;
}

test("a chunk's memory is given back once it is read", async () => {
  const memory = memoryWith(4, [0, 2]);
  const image = await imageBytes(memory);
  const chunks = [image.slice(0, 3000), image.slice(3000, 6000), image.slice(6000)];
  assert.deepEqual(await readChunks(chunks, memory.length), memory);
  assert.deepEqual(
    chunks.slice(0, -1).map(({ buffer }) => buffer.detached),
    [true, true],
  );
});

test("chunks that share a buffer are read whole", async () => {
  const memory = memoryWith(4, [0, 2]);
  const image = await imageBytes(memory);
  const chunks = [image.subarray(0, 5000), image.subarray(5000)];
  assert.deepEqual(await readChunks(chunks, memory.length), memory);
});

test("another file is refused", async () => {
  await assert.rejects(
    readImage(streamOf([new Uint8Array(100)]), () => null),
    /not a snapshot/,
  );
});

test("the head can be read alone", async () => {
  const parts = await imageParts(copyMemory(memoryWith(4, [2])), { threads: 3 });
  assert.equal((await headOf(streamOf(parts.slice(0, 2)))).threads, 3);
});

// An image with a file and pages of both kinds, and where its parts begin.
async function sampleImage() {
  const groups = [
    { width: 1, runs: [[0, 1]] },
    { width: 40, runs: [[8, 1]] },
  ];
  const files = [{ path: "/write/a.txt", bytes: new Uint8Array(100).fill(7) }];
  const memory = memoryWith(300, [0, 8]);
  const parts = await imageParts(copyMemory(memory, groups), { files });
  const [head, file, page, records] = parts
    .slice(0, 4)
    .map((_, i) => parts.slice(0, i + 1).reduce((sum, { length }) => sum + length, 0));
  return { bytes: await new Blob(parts).bytes(), at: { prefix: 12, head, file, page, records } };
}

test("one changed byte anywhere is found", async () => {
  const { bytes, at } = await sampleImage();
  for (const [part, start] of Object.entries(at)) {
    const damaged = bytes.slice();
    damaged[start + 20] ^= 1;
    const reading = readImage(streamOf([damaged]), () => new Uint8Array(300 * PAGE_BYTES));
    await assert.rejects(reading, /arrived damaged/, part);
  }
});

test("a wrong length of the head is found before memory is taken for it", async () => {
  const { bytes } = await sampleImage();
  bytes[11] = 0xff;
  await assert.rejects(headOf(streamOf([bytes])), /arrived damaged/);
});

test("an image of an older format is refused by its version", async () => {
  const { bytes } = await sampleImage();
  bytes[4] = 2;
  await assert.rejects(headOf(streamOf([bytes])), /a snapshot of format 2/);
});
