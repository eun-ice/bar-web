import assert from "node:assert/strict";
import { test } from "node:test";
import { keyOf } from "./description.mjs";
import { bringSnapshot, describeRun, NONE, snapshotFor } from "./find.mjs";
import { copyMemory, imageParts } from "./image.mjs";

const RUN = {
  enginePackage: "e1",
  arch: "wasm32",
  args: [],
  settings: {},
  files: [],
};
const HOST = { contentBase: "https://data", threads: 4 };
const described = (changes = {}) => describeRun({ ...RUN, ...changes });

// A data host with one snapshot of `description`; hears each address.
async function hostOf(description, asked = []) {
  const snapshots = [{ key: await keyOf(description), threads: 4, file: "a.snap" }];
  return async (url) => {
    asked.push(url);
    return { ok: true, json: async () => ({ format: 1, snapshots }) };
  };
}

test("a game's snapshot is found beside its engine package's index", async () => {
  const game = await described();
  const asked = [];
  const { snapshot: found } = await snapshotFor(game, HOST, await hostOf(game, asked));
  assert.deepEqual(asked, ["https://data/snapshots/e1/index.json"]);
  assert.equal(found.url, "https://data/snapshots/e1/a.snap");
});

test("another game finds none, and that the host has some of others", async () => {
  const host = await hostOf(await described());
  const found = await snapshotFor(await described({ args: ["x"] }), HOST, host);
  assert.deepEqual(found, { snapshot: null, others: true });
});

test("a host without snapshots has none of other games either", async () => {
  const missing = async () => ({ ok: false, status: 404 });
  assert.deepEqual(await snapshotFor(await described(), HOST, missing), NONE);
});

test("an engine that is not a stored package has no snapshots, and none are asked for", async () => {
  const asked = [];
  const game = await described({ enginePackage: undefined });
  assert.deepEqual(await snapshotFor(game, HOST, await hostOf(game, asked)), NONE);
  assert.deepEqual(asked, []);
});

const imageOf = async (description) =>
  new Blob(await imageParts(copyMemory(new Uint8Array(65536)), { description }));
const serving = (image) => async () => ({ ok: true, body: (await image).stream() });

async function brought(imageDescription, fetchFn = serving(imageOf(imageDescription))) {
  const failures = [];
  const wanted = { url: "x", description: await described() };
  const snapshot = await bringSnapshot(wanted, (e) => failures.push(e.message), { fetchFn });
  return { snapshot, failures };
}

test("an image of this game is brought", async () => {
  const { snapshot, failures } = await brought(await described());
  assert.equal(snapshot.memory.buffer.byteLength, 65536);
  assert.deepEqual(failures, []);
});

test("an image of another game, or a failed download, is told and brings none", async () => {
  const other = await brought(await described({ args: ["x"] }));
  assert.equal(other.snapshot, null);
  assert.match(other.failures[0], /another game/);
  const missing = await brought(null, async () => ({ ok: false, status: 404 }));
  assert.equal(missing.snapshot, null);
  assert.match(missing.failures[0], /404/);
});
