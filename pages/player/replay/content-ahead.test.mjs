import assert from "node:assert/strict";
import { test } from "node:test";
import { FIXED_SETUP } from "../skirmish/setup.mjs";
import { createContentAhead } from "./content-ahead.mjs";

const other = { ...FIXED_SETUP, map: { name: "Hooked 1.1.1", fileName: "hooked_1.1.1" } };
const legion = { ...FIXED_SETUP, faction: "Legion" };
const cortex = { ...FIXED_SETUP, faction: "Cortex" };

// load() notes what it was asked for; each answer is settled by the test.
function recordedLoads() {
  const loads = [];
  const load = (setup, signals) => {
    const { promise, resolve, reject } = Promise.withResolvers();
    loads.push({ setup, signals, resolve, reject });
    return promise;
  };
  return { loads, ahead: createContentAhead(load) };
}

const turn = () => new Promise((resolve) => setImmediate(resolve));

test("a start takes what was brought for its setup, still under way", async () => {
  const { loads, ahead } = recordedLoads();
  ahead.bring(FIXED_SETUP);
  const taken = ahead.take(cortex); // another side without Legion needs the same files
  await turn();
  loads[0].resolve("inputs");
  assert.equal(await taken, "inputs");
  assert.equal(loads.length, 1);
});

test("another map ends the downloads of the last", async () => {
  const { loads, ahead } = recordedLoads();
  ahead.bring(FIXED_SETUP);
  await turn();
  ahead.bring(other);
  await turn();
  assert.equal(loads[0].signals.map.aborted, true);
  assert.equal(loads[1].signals.map.aborted, false);
  assert.equal(loads[1].setup, other);
});

test("the same map with Legion goes on after what is under way", async () => {
  const { loads, ahead } = recordedLoads();
  ahead.bring(FIXED_SETUP);
  ahead.bring(legion);
  await turn();
  assert.equal(loads.length, 1);
  assert.equal(loads[0].signals.map.aborted, false);
  loads[0].reject(new Error("no network"));
  await turn();
  assert.equal(loads[1].setup, legion);
  assert.equal(loads[1].signals.map.aborted, false);
});

test("it also waits for what a start would not wait for", async () => {
  const { loads, ahead } = recordedLoads();
  const { promise: whole, resolve: came } = Promise.withResolvers();
  ahead.bring(FIXED_SETUP);
  await turn();
  loads[0].resolve({ whole });
  ahead.bring(legion);
  await turn();
  assert.equal(loads.length, 1);
  came();
  await turn();
  assert.equal(loads[1].setup, legion);
});

test("a failure is told only to the start that takes it", async () => {
  const { loads, ahead } = recordedLoads();
  ahead.bring(FIXED_SETUP);
  await turn();
  loads[0].reject(new Error("no network"));
  await turn();
  await assert.rejects(ahead.take(FIXED_SETUP), /no network/);
});

test("another opponent ends the snapshot's download, as it is of one game alone", async () => {
  const { loads, ahead } = recordedLoads();
  ahead.bring(FIXED_SETUP);
  await turn();
  ahead.bring({ ...FIXED_SETUP, ais: [...FIXED_SETUP.ais, ...FIXED_SETUP.ais] });
  const { choice, map } = loads[0].signals;
  assert.deepEqual([choice.aborted, map.aborted], [true, false]);
});

test("what was brought is there once it has come, for its setup alone", async () => {
  const { loads, ahead } = recordedLoads();
  assert.equal(ahead.brought(FIXED_SETUP), null);
  ahead.bring(FIXED_SETUP);
  await turn();
  assert.equal(ahead.brought(FIXED_SETUP), null);
  loads[0].resolve("inputs");
  await turn();
  assert.equal(ahead.brought(FIXED_SETUP), "inputs");
  assert.equal(ahead.brought(other), null);
});

test("once no start needs it, all that is under way ends, and the same choice begins anew", async () => {
  const { loads, ahead } = recordedLoads();
  ahead.end();
  ahead.bring(FIXED_SETUP);
  await turn();
  ahead.end();
  const { choice, map } = loads[0].signals;
  assert.deepEqual([choice.aborted, map.aborted], [true, true]);
  ahead.bring(FIXED_SETUP);
  await turn();
  assert.equal(loads.length, 2);
});
