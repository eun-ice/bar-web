import assert from "node:assert/strict";
import { test } from "node:test";
import { FIXED_SETUP } from "../skirmish/setup.mjs";
import { keyOf } from "./description.mjs";
import { describeSetup, findSnapshotOf, mayHaveSnapshot } from "./game-start.mjs";

const MANIFEST = { id: "e1", arch: "wasm32", dataDir: "/engine", settings: {} };
const REQUEST = {
  setup: FIXED_SETUP,
  source: { kind: "http", base: "https://data/content" },
  snapshots: "ahead",
  workers: 4,
  defaultSettings: {},
};

// A data host with a snapshot of the fixed setup.
async function hostFetch() {
  const key = await keyOf(await describeSetup(MANIFEST, REQUEST));
  const snapshots = [{ key, threads: 4, file: "a.snap", bytes: 13 }];
  return async () => ({ ok: true, json: async () => ({ format: 1, snapshots }) });
}

test("the snapshot of a start's game is found with its size, for either side and any name", async () => {
  const fetchFn = await hostFetch();
  for (const own of [{}, { faction: "Cortex" }, { playerName: "Ann" }]) {
    const setup = { ...FIXED_SETUP, ...own };
    const { snapshot } = await findSnapshotOf(MANIFEST, { ...REQUEST, setup }, fetchFn);
    assert.equal(snapshot.bytes, 13);
  }
});

test("another game has none", async () => {
  const setup = { ...FIXED_SETUP, faction: "Legion" };
  const found = await findSnapshotOf(MANIFEST, { ...REQUEST, setup }, await hostFetch());
  assert.deepEqual(found, { snapshot: null, others: true });
});

test("none is looked for on another map, in a room, or where the address turns them off", () => {
  const other = { ...FIXED_SETUP, map: { name: "Hooked 1.1.1", fileName: "hooked_1.1.1" } };
  assert.equal(mayHaveSnapshot(REQUEST), true);
  assert.equal(mayHaveSnapshot({ ...REQUEST, setup: other }), false);
  assert.equal(mayHaveSnapshot({ ...REQUEST, hostRoom: "wss://room" }), false);
  assert.equal(mayHaveSnapshot({ ...REQUEST, snapshots: false }), false);
});
