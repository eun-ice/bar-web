import assert from "node:assert/strict";
import { test } from "node:test";
import { bakedSetup, commanderToTell, nameToTell } from "./baked-setup.mjs";

test("a snapshot serves both sides: Cortex is told to the game", () => {
  assert.equal(bakedSetup({ faction: "Cortex", map: "m" }).faction, "Armada");
  assert.equal(commanderToTell({ faction: "Cortex" }), "corcom");
  assert.equal(commanderToTell({ faction: "Armada" }), null);
});

test("Legion keeps its own setup", () => {
  assert.equal(bakedSetup({ faction: "Legion" }).faction, "Legion");
  assert.equal(commanderToTell({ faction: "Legion" }), null);
});

test("a snapshot serves every name: a player's own is told to LuaUI", () => {
  const setup = { faction: "Armada", map: "m", playerName: "Ann" };
  assert.deepEqual(bakedSetup(setup), { ...setup, playerName: "Player" });
  assert.deepEqual(nameToTell(setup), { name: "Ann", baked: "Player" });
  assert.equal(nameToTell({ playerName: "Player" }), null);
});
