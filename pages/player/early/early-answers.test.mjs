import assert from "node:assert/strict";
import { test } from "node:test";
import { createEarlyAnswers, isEarlySetup } from "./early-answers.mjs";

const BLUE = [0, 0, 1];
const RED = [1, 0, 0];
const MAP = { width: 6144, height: 3072 };
const setup = (over = {}) => ({
  map: { name: "Pinewood_Derby_V1" },
  ais: [{ allyTeam: 1 }],
  ...over,
});
const answers = () => createEarlyAnswers(setup(), MAP, [BLUE, RED]);

test("only one player against one AI, on a map with its own boxes, starts early", () => {
  assert.equal(isEarlySetup(setup()), true);
  assert.equal(isEarlySetup(setup({ ais: [{ allyTeam: 1 }, { allyTeam: 1 }] })), false);
  assert.equal(isEarlySetup(setup({ ais: [{ allyTeam: 0 }] })), false);
  assert.equal(isEarlySetup(setup({ scenario: {} })), false);
  assert.equal(isEarlySetup(setup({ map: { name: "no such map" } })), false);
  assert.equal(isEarlySetup(null), false);
});

test("the boxes are the engine's, in elmos and the teams' colours", async () => {
  const { boxes, placing, allyTeam } = await answers().query("startboxes");
  assert.equal(placing, true);
  assert.equal(allyTeam, 0);
  assert.deepEqual(
    boxes.map((b) => [b.color, Math.round(b.xmin), Math.round(b.xmax)]),
    [
      [BLUE, 0, 1229],
      [RED, 4915, 6144],
    ],
  );
});

test("a start placed and Ready are kept and told", async () => {
  const early = answers();
  assert.deepEqual(early.choice(), { place: null, ready: false });
  await early.query("place 600 1500");
  await early.query("ready");
  assert.deepEqual(early.choice(), { place: [600, 1500], ready: true });
  const { starts, ready } = await early.query("startboxes");
  assert.deepEqual([starts[0].team, starts[0].x, starts[0].z, ready], [0, 600, 1500, true]);
});

test("another request is refused", async () => {
  await assert.rejects(answers().query("units"), /not while the game loads/);
});
