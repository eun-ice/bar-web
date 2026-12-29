import assert from "node:assert/strict";
import { test } from "node:test";
import { downloadFile } from "./download.mjs";
import { memoryStore } from "./memory-store.mjs";

const chunks = () => [Uint8Array.of(1, 2), Uint8Array.of(3)];

async function written(entry, pieces) {
  const store = memoryStore();
  const file = await store.open(entry);
  for (const piece of pieces) file.write(piece);
  return { store, size: file.finish() };
}

test("a file is the pieces written to it, of a known size or not", async () => {
  for (const entry of [{ size: 3 }, {}]) {
    const { store, size } = await written(entry, chunks());
    assert.equal(size, 3);
    assert.deepEqual([...store.bytes()], [1, 2, 3]);
  }
});

test("the pieces of a file of known size are let go as they are written", async () => {
  const pieces = chunks();
  await written({ size: 3 }, pieces);
  assert.deepEqual(
    pieces.map((piece) => piece.length),
    [0, 0],
  );
});

test("a file opened again starts anew", async () => {
  const { store } = await written({ size: 3 }, chunks());
  (await store.open({ size: 3 })).write(Uint8Array.of(9));
  assert.deepEqual([...store.bytes()], [9]);
});

test("a bundle that ended too soon is refused", async () => {
  const { store, size } = await written({ size: 5 }, chunks());
  const entry = { size: 5, bundle: { sha256: "" } };
  assert.equal(await store.verify(entry, size), "got 3 bytes, expected 5");
});

test("an answer longer than the file's size is refused before it is written", async () => {
  const fetchFn = async () => new Response("longer");
  const download = downloadFile({ path: "p", url: "u", size: 3 }, memoryStore(), { fetchFn });
  await assert.rejects(download, { reason: "content", message: /more than 3 bytes/ });
});
