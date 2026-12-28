import assert from "node:assert/strict";
import { test } from "node:test";
import { describeGame, keyOf, sameGame } from "./description.mjs";
import {
  findSnapshot,
  INDEX_FORMAT,
  indexUrl,
  readIndex,
  snapshotsOf,
  withSnapshots,
} from "./index-file.mjs";

const GAME = {
  engine: { package: "abc", arch: "wasm32" },
  args: ["--only-local"],
  settings: { Shadows: "0", WorkerThreadCount: "4" },
  files: [
    { path: "startscript.txt", text: "[game] { numteams=2; }" },
    { path: "LuaUI/a.lua", text: "return 1" },
  ],
};
const withFile = (path, text) => ({ files: [{ path, text }, ...GAME.files.slice(1)] });
const described = (changes = {}) => describeGame({ ...GAME, ...changes });

async function matches(changes, threads = 4) {
  const snapshots = [{ key: await keyOf(await described()), threads: 4, file: "x" }];
  return (await findSnapshot(snapshots, await described(changes), threads)) !== null;
}

test("the same game matches", async () => {
  assert.ok(await matches({}));
});

test("the order in which a setup names its parts does not matter", async () => {
  assert.ok(await matches({ engine: { arch: "wasm32", package: "abc" } }));
});

const CHANGES = {
  "another engine package": { engine: { package: "abd", arch: "wasm32" } },
  "the other width": { engine: { package: "abc", arch: "wasm64" } },
  "another argument": { args: [] },
  "another start script": withFile("startscript.txt", "[game] { numteams=3; }"),
  "another setting": { settings: { Shadows: "1" } },
  "one setting more": { settings: { Shadows: "0", New: "1" } },
  "a file elsewhere": withFile("script.txt", "[game] { numteams=2; }"),
  "one file more": { files: [...GAME.files, { path: "b", text: "" }] },
  "no file": { files: [] },
};
for (const [name, change] of Object.entries(CHANGES))
  test(`${name} does not match`, async () => {
    assert.equal(await matches(change), false);
  });

test("the number of pool threads may be lower than the snapshot's, not higher", async () => {
  assert.ok(await matches({ settings: { Shadows: "0", WorkerThreadCount: "2" } }, 2));
  assert.equal(await matches({}, 5), false);
});

test("an image's own description is compared whole", async () => {
  assert.ok(sameGame(await described(), await described()));
  assert.equal(sameGame(await described(), await described({ args: ["x"] })), false);
});

test("a package's index is beside the content", () => {
  assert.equal(indexUrl("https://data/", "p"), "https://data/snapshots/p/index.json");
});

test("an index of another format, or none, has no snapshots", () => {
  assert.deepEqual(snapshotsOf({ format: INDEX_FORMAT + 1, snapshots: [{}] }), []);
  assert.deepEqual(snapshotsOf({ format: INDEX_FORMAT }), []);
  assert.deepEqual(snapshotsOf(null), []);
});

const answers =
  (body, ok = true) =>
  async () => ({ ok, json: async () => JSON.parse(body) });

test("a missing, broken or unreachable index means no snapshots", async () => {
  assert.deepEqual(await readIndex("x", answers("{}", false)), []);
  assert.deepEqual(await readIndex("x", answers("not json")), []);
  assert.deepEqual(await readIndex("x", async () => Promise.reject(new Error("offline"))), []);
});

test("an index's snapshots are read", async () => {
  const body = JSON.stringify({ format: INDEX_FORMAT, snapshots: [{ key: "k" }] });
  assert.deepEqual(await readIndex("x", answers(body)), [{ key: "k" }]);
});

test("a description stays as it was made when the engine's argument list changes later", async () => {
  const args = ["--only-local"];
  const description = await described({ args });
  args.unshift("./this.program");
  assert.deepEqual(description.args, ["--only-local"]);
});

const entry = (key, file) => ({ key, threads: 4, file, bytes: 1 });

test("a snapshot takes the place of an older one of the same game", () => {
  const index = { format: INDEX_FORMAT, snapshots: [entry("a", "old"), entry("b", "other")] };
  assert.deepEqual(withSnapshots(index, [entry("a", "new")]).snapshots, [
    entry("b", "other"),
    entry("a", "new"),
  ]);
});

test("a missing index and one of another format begin anew", () => {
  for (const index of [null, { format: 0, snapshots: [entry("b", "other")] }])
    assert.deepEqual(withSnapshots(index, [entry("a", "new")]).snapshots, [entry("a", "new")]);
});
