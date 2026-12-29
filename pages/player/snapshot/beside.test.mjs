import assert from "node:assert/strict";
import { test } from "node:test";
import { NOTHING_FOUND, restMs, snapshotBeside, WAIT_MS } from "./beside.mjs";

const FOUND = { snapshot: "snapshot", refused: false };
const turn = () => new Promise((resolve) => setImmediate(resolve));

// A download of which `share` has come after `elapsedMs`. The test settles it, and ends the wait.
function download({ share = 0, elapsedMs = 0 } = {}) {
  const card = new AbortController();
  const answer = Promise.withResolvers();
  const waits = [];
  let ms = 0;
  let signal;
  const bring = (options) => {
    signal = options.signal;
    options.onRead(share);
    return answer.promise;
  };
  const wait = (limit) => new Promise((resolve) => waits.push({ limit, resolve }));
  const beside = snapshotBeside(bring, card.signal, { now: () => ms, wait });
  ms = elapsedMs;
  return { beside, card, answer, waits, ended: () => signal.aborted };
}

test("the rest is reckoned by the pace so far", () => {
  assert.equal(restMs(0.75, 9000), 3000);
  assert.equal(restMs(1, 9000), 0);
  assert.equal(restMs(0, 9000), Number.POSITIVE_INFINITY);
});

test("a snapshot that is there is taken at once", async () => {
  const { beside, answer, waits, ended } = download();
  answer.resolve(FOUND);
  await turn();
  assert.equal(await beside.taken(), FOUND);
  assert.deepEqual([waits.length, ended()], [0, false]);
});

test("a rest of more than 3 s is not waited for, and the download ends", async () => {
  const { beside, waits, ended } = download({ share: 0.7, elapsedMs: 9000 });
  assert.equal(await beside.taken(), NOTHING_FOUND);
  assert.deepEqual([waits.length, ended()], [0, true]);
});

test("one of which nothing has come is not waited for", async () => {
  const { beside, ended } = download({ elapsedMs: 100 });
  assert.equal(await beside.taken(), NOTHING_FOUND);
  assert.equal(ended(), true);
});

test("a rest of 3 s is waited for", async () => {
  const { beside, answer, ended } = download({ share: 0.75, elapsedMs: 9000 });
  const taken = beside.taken();
  answer.resolve(FOUND);
  assert.equal(await taken, FOUND);
  assert.equal(ended(), false);
});

test("the wait ends after 3 s, and the download with it", async () => {
  const { beside, waits, ended } = download({ share: 0.9, elapsedMs: 9000 });
  const taken = beside.taken();
  assert.equal(waits[0].limit, WAIT_MS);
  waits[0].resolve();
  assert.equal(await taken, NOTHING_FOUND);
  assert.equal(ended(), true);
});

test("a download that fails ends the wait", async () => {
  const { beside, answer } = download({ share: 0.9, elapsedMs: 9000 });
  const taken = beside.taken();
  answer.reject(new Error("no network"));
  assert.equal(await taken, NOTHING_FOUND);
});

test("another choice on the card ends the download", () => {
  const { card, ended } = download();
  card.abort();
  assert.equal(ended(), true);
});

test("it is whole once a usable one has come", async () => {
  const { beside, answer } = download({ share: 0.9 });
  assert.equal(beside.whole(), false);
  answer.resolve(FOUND);
  await turn();
  assert.equal(beside.whole(), true);
});

test("none found, or one that was refused, is not a whole one", async () => {
  const { beside, answer } = download();
  answer.resolve({ snapshot: null, refused: true });
  await turn();
  assert.equal(beside.whole(), false);
});
