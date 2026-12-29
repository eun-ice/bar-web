import assert from "node:assert/strict";
import { test } from "node:test";
import { FIXED_SETUP } from "../skirmish/setup.mjs";
import { createEarlyAhead, unlessResumed } from "./early-ahead.mjs";

const other = { ...FIXED_SETUP, game: "another game" };

function counting(answer = async () => "map") {
  const asked = [];
  const read = (setup) => {
    asked.push(setup.game);
    return answer();
  };
  return { asked, ahead: createEarlyAhead(read) };
}

test("a map brought ahead is the start's, and fetched once", async () => {
  const { asked, ahead } = counting();
  await ahead.bring(FIXED_SETUP);
  await ahead.bring({ ...FIXED_SETUP });
  assert.equal(await ahead.take(FIXED_SETUP), "map");
  assert.equal(asked.length, 1);
});

test("a map is not kept after the start has taken it", async () => {
  const { asked, ahead } = counting();
  await ahead.bring(FIXED_SETUP);
  await ahead.take(FIXED_SETUP);
  await ahead.take(FIXED_SETUP);
  assert.equal(asked.length, 2);
});

test("a start of another setup, or without one brought, fetches its own", async () => {
  const { asked, ahead } = counting();
  await ahead.bring(FIXED_SETUP);
  await ahead.take(other);
  assert.deepEqual(asked, [FIXED_SETUP.game, other.game]);
});

test("one that did not come holds nothing up, and the start tries again", async () => {
  const { asked, ahead } = counting(() => Promise.reject(new Error("HTTP 500")));
  await ahead.bring(FIXED_SETUP);
  await assert.rejects(ahead.take(FIXED_SETUP), /500/);
  assert.equal(asked.length, 2);
});

test("a setup that shows no early map brings none", async () => {
  const { asked, ahead } = counting();
  await ahead.bring({ ...FIXED_SETUP, scenario: {} });
  assert.deepEqual(asked, []);
});

test("a start with a whole snapshot shows no early map, any other does", async () => {
  const read = async () => "map";
  assert.equal(await unlessResumed(read, Promise.resolve(true))(FIXED_SETUP), null);
  assert.equal(await unlessResumed(read, Promise.resolve(false))(FIXED_SETUP), "map");
});
