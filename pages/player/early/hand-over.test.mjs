import assert from "node:assert/strict";
import { test } from "node:test";
import { givePlace } from "./hand-over.mjs";

const quick = { waitMs: 200, pause: async () => {} };

// An engine that lets the player place from its `from`th answer on; `takes`: whether it does.
function engine({ from = 0, takes = true } = {}) {
  const sent = [];
  let asked = 0;
  let starts = [];
  return {
    sent,
    async query(request) {
      if (request === "startboxes") return { placing: asked++ >= from, team: 0, starts };
      sent.push(request);
      const [, x, z] = request.split(" ").map(Number);
      if (takes) starts = [{ team: 0, x, z }];
      return { ok: true };
    },
  };
}

test("the start is placed once the engine lets the player place", async () => {
  const { query, sent } = engine({ from: 2 });
  assert.equal(await givePlace(query, [600.4, 1500], quick), true);
  assert.deepEqual(sent, ["place 600 1500"]);
});

test("a start the engine does not take is told", async () => {
  assert.equal(await givePlace(engine({ takes: false }).query, [1, 2], quick), false);
});

test("without a start there is nothing to give", async () => {
  const { query, sent } = engine();
  assert.equal(await givePlace(query, null, quick), true);
  assert.deepEqual(sent, []);
});

test("an engine that never lets the player place gets nothing", async () => {
  const { query, sent } = engine({ from: 1e9 });
  assert.equal(await givePlace(query, [1, 2], quick), false);
  assert.deepEqual(sent, []);
});
