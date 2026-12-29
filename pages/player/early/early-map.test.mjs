import assert from "node:assert/strict";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import { RenderInterface } from "../../../renderer/ts/scene/dist/index.js";
import { knownPackage, PINNED_GAME } from "../data/pinned-game.mjs";
import { EARLY_FORMAT, earlyListPath } from "./early-list.mjs";
import { readEarlyMap } from "./early-map.mjs";

const MINIMAP_BYTES = 699048;
const [BLOCK, MINIMAP] = ["a", "b"].map((c) => `${c.repeat(64)}.gz`);
const entry = { block: BLOCK, minimap: MINIMAP, spots: {}, sky: [1, 1, 1], colours: [] };
const index = { format: EARLY_FORMAT, maps: { Pinewood: entry } };
const LIST = earlyListPath(knownPackage(PINNED_GAME), RenderInterface.LAYOUT_VERSION);
const PINEWOOD = { game: PINNED_GAME, map: { name: "Pinewood" } };
const source = { kind: "http", base: "https://data.example/content/" };

// Serves `files` by their address in the content folder.
const serving = (files) => async (url) => {
  const name = url.replace(source.base, "");
  return Object.hasOwn(files, name)
    ? new Response(files[name])
    : new Response(null, { status: 404 });
};
const files = {
  [LIST]: JSON.stringify(index),
  [`early-maps/${BLOCK}`]: gzipSync(Uint8Array.of(1, 2, 3)),
  [`early-maps/${MINIMAP}`]: gzipSync(new Uint8Array(MINIMAP_BYTES)),
};

test("a map in the list comes with its block and its colours", async () => {
  const early = await readEarlyMap(source, PINEWOOD, serving(files));
  assert.deepEqual([...new Uint8Array(early.block)], [1, 2, 3]);
  assert.equal(early.levels.length, 9);
  assert.deepEqual(early.sky, entry.sky);
});

test("no list, no entry or no web address is an ordinary load", async () => {
  assert.equal(await readEarlyMap(source, PINEWOOD, serving({})), null);
  assert.equal(
    await readEarlyMap(source, { ...PINEWOOD, map: { name: "Other" } }, serving(files)),
    null,
  );
  assert.equal(await readEarlyMap({ kind: "directory" }, PINEWOOD, serving(files)), null);
});

test("a file that does not come is an error", async () => {
  const { [`early-maps/${BLOCK}`]: _, ...rest } = files;
  await assert.rejects(readEarlyMap(source, PINEWOOD, serving(rest)), /404/);
});

test("a list made for another game version or block layout is not used", async () => {
  const other = { ...PINEWOOD, game: "Beyond All Reason test-1-aaaaaaa" };
  assert.equal(await readEarlyMap(source, other, serving(files)), null);
  const { [LIST]: list, ...rest } = files;
  const older = { ...rest, [earlyListPath(knownPackage(PINNED_GAME), 1)]: list };
  assert.equal(await readEarlyMap(source, PINEWOOD, serving(older)), null);
});
