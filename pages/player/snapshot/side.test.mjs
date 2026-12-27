import assert from "node:assert/strict";
import { test } from "node:test";
import { bakedSetup, commanderToTell } from "./side.mjs";

test("a snapshot serves both sides: Cortex is told to the game", () => {
  assert.deepEqual(bakedSetup({ faction: "Cortex", map: "m" }), { faction: "Armada", map: "m" });
  assert.equal(commanderToTell({ faction: "Cortex" }), "corcom");
  assert.equal(commanderToTell({ faction: "Armada" }), null);
});

test("Legion keeps its own setup", () => {
  assert.deepEqual(bakedSetup({ faction: "Legion" }), { faction: "Legion" });
  assert.equal(commanderToTell({ faction: "Legion" }), null);
});
