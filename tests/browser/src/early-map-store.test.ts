import assert from "node:assert/strict";
import { test } from "node:test";
import { coloursOf } from "./early-map-store.ts";

test("the boxes' colours are kept by ally team, whatever the boxes' order", () => {
  const colours = coloursOf([
    { allyTeam: 1, color: [1, 0, 0] },
    { allyTeam: 0, color: [0, 0, 1] },
  ]);
  assert.deepEqual(colours, [
    [0, 0, 1],
    [1, 0, 0],
  ]);
});
