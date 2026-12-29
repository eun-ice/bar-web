import assert from "node:assert/strict";
import { test } from "node:test";
import { NOTHING_FOUND, snapshotBeside } from "./beside.mjs";

const FOUND = { snapshot: "snapshot", refused: false };
const turn = () => new Promise((resolve) => setImmediate(resolve));

function besideWith(answer) {
  const control = new AbortController();
  let given;
  const bring = (signal) => {
    given = signal;
    return answer;
  };
  const beside = snapshotBeside(bring, control.signal);
  return { beside, control, given: () => given };
}

test("a snapshot that is there is taken", async () => {
  const { beside, given } = besideWith(Promise.resolve(FOUND));
  await turn();
  assert.equal(beside.taken(), FOUND);
  assert.equal(given().aborted, false);
});

test("one still on its way is not waited for, and its download ends", () => {
  const { beside, given } = besideWith(new Promise(() => {}));
  assert.equal(beside.taken(), NOTHING_FOUND);
  assert.equal(given().aborted, true);
});

test("another choice on the card ends the download", () => {
  const { control, given } = besideWith(new Promise(() => {}));
  control.abort();
  assert.equal(given().aborted, true);
});

test("a failed download is nothing found", async () => {
  const { beside } = besideWith(Promise.reject(new Error("no network")));
  await turn();
  assert.equal(beside.taken(), NOTHING_FOUND);
});
