import assert from "node:assert/strict";
import { test } from "node:test";
import { createStartAhead, mayFetchAhead } from "./start-ahead.mjs";

const REQUEST = { manifest: "/engine/manifest.json" };
const FIRST_MAP = { fileName: "pinewood_derby_v1" };
const setupOf = (name, map = FIRST_MAP) => ({ name, map });
const SETUP = setupOf("setup");

function fakeWorkers() {
  const made = [];
  const makeWorker = () => {
    const worker = { sent: [], postMessage: (message) => worker.sent.push(message) };
    made.push(worker);
    return worker;
  };
  return { made, makeWorker };
}

function aheadWith(options = {}) {
  const { made, makeWorker } = fakeWorkers();
  const ready = { makeWorker, pageReady: Promise.resolve(), settle: async () => {} };
  return { made, ahead: createStartAhead(REQUEST, { ...ready, ...options }) };
}

test("the chosen setup is fetched by the worker that the start then takes", async () => {
  const { made, ahead } = aheadWith();
  await ahead.choose(SETUP, Promise.resolve());
  assert.deepEqual(made[0].sent, [{ ...REQUEST, setup: SETUP, ahead: true }]);
  assert.equal(ahead.take(), made[0]);
});

test("nothing is fetched before the page and the card's picture are there", async () => {
  const picture = Promise.withResolvers();
  const { made, ahead } = aheadWith();
  const chosen = ahead.choose(SETUP, picture.promise);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(made.length, 0);
  picture.resolve();
  await chosen;
  assert.equal(made.length, 1);
});

test("of quick changes only the last is fetched, and later ones by the same worker", async () => {
  const { made, ahead } = aheadWith();
  await Promise.all([ahead.choose(setupOf("first")), ahead.choose(setupOf("second"))]);
  await ahead.choose(setupOf("third"));
  assert.equal(made.length, 1);
  assert.deepEqual(
    made[0].sent.map(({ setup }) => setup.name),
    ["second", "third"],
  );
});

test("what is to come first is there before the worker begins", async () => {
  const early = Promise.withResolvers();
  const { made, ahead } = aheadWith({ first: () => early.promise });
  const chosen = ahead.choose(SETUP);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(made.length, 0);
  early.resolve();
  await chosen;
  assert.equal(made.length, 1);
});

test("another map than the first is not fetched ahead", async () => {
  const { made, ahead } = aheadWith();
  await ahead.choose(setupOf("other", { fileName: "hooked_1.1.1" }));
  assert.equal(made.length, 0);
  assert.equal(ahead.take(), null);
});

test("another map than the first ends what is on its way", async () => {
  const { made, ahead } = aheadWith();
  await ahead.choose(SETUP);
  await ahead.choose(setupOf("other", { fileName: "hooked_1.1.1" }));
  assert.deepEqual(made[0].sent.at(-1), { endAhead: true });
});

test("a start pressed before anything was begun takes nothing, and nothing begins after it", async () => {
  const { made, ahead } = aheadWith();
  const chosen = ahead.choose(SETUP);
  assert.equal(ahead.take(), null);
  await chosen;
  assert.equal(made.length, 0);
});

test("a setup that cannot be made and a worker that fails leave the start to itself", async () => {
  const { made, ahead } = aheadWith();
  await ahead.choose(Promise.reject(new Error("no scenario")));
  assert.equal(ahead.take(), null);
  await ahead.choose(SETUP);
  made[0].onerror({ preventDefault() {} });
  assert.equal(ahead.take(), null);
});

test("not fetched ahead: data saved or paid for, a very slow link, a phone not asked yet", () => {
  assert.equal(mayFetchAhead({}), true);
  assert.equal(mayFetchAhead({ connection: { effectiveType: "4g", type: "wifi" } }), true);
  assert.equal(mayFetchAhead({ connection: { effectiveType: "3g" } }), true);
  assert.equal(mayFetchAhead({ connection: { effectiveType: "2g" } }), false);
  assert.equal(mayFetchAhead({ connection: { effectiveType: "4g", saveData: true } }), false);
  assert.equal(mayFetchAhead({ connection: { effectiveType: "4g", type: "cellular" } }), false);
  assert.equal(mayFetchAhead({ asksFirst: true }), false);
});
