import assert from "node:assert/strict";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import { EARLY_FOLDER, EARLY_FORMAT, entryIn, readEarlyMap } from "./early-map.mjs";

const MINIMAP_BYTES = 699048;
const [BLOCK, MINIMAP] = ["a", "b"].map((c) => `${c.repeat(64)}.gz`);
const entry = { block: BLOCK, minimap: MINIMAP, spots: {}, sky: [1, 1, 1], colours: [] };
const index = { format: EARLY_FORMAT, maps: { Pinewood: entry } };
const source = { kind: "http", base: "https://data.example/content/" };

// Serves `files` by their address under the early maps' folder.
const serving = (files) => async (url) => {
  const name = url.replace(`https://data.example/content/${EARLY_FOLDER}/`, "");
  return Object.hasOwn(files, name)
    ? new Response(files[name])
    : new Response(null, { status: 404 });
};
const files = {
  "index.json": JSON.stringify(index),
  [BLOCK]: gzipSync(Uint8Array.of(1, 2, 3)),
  [MINIMAP]: gzipSync(new Uint8Array(MINIMAP_BYTES)),
};

test("a map in the index comes with its block and its colours", async () => {
  const early = await readEarlyMap(source, "Pinewood", serving(files));
  assert.deepEqual([...new Uint8Array(early.block)], [1, 2, 3]);
  assert.equal(early.levels.length, 9);
  assert.deepEqual(early.sky, entry.sky);
});

test("no index, no entry or no web address is an ordinary load", async () => {
  assert.equal(await readEarlyMap(source, "Pinewood", serving({})), null);
  assert.equal(await readEarlyMap(source, "Other", serving(files)), null);
  assert.equal(await readEarlyMap({ kind: "directory" }, "Pinewood", serving(files)), null);
});

test("a file that does not come is an error", async () => {
  const { [BLOCK]: _, ...rest } = files;
  await assert.rejects(readEarlyMap(source, "Pinewood", serving(rest)), /404/);
});

test("an index of another format, or with a strange file name, is not read", () => {
  assert.equal(entryIn({ ...index, format: 99 }, "Pinewood"), null);
  assert.equal(
    entryIn({ ...index, maps: { Pinewood: { ...entry, block: "../x" } } }, "Pinewood"),
    null,
  );
  assert.equal(entryIn(index, "toString"), null);
});
