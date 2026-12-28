import assert from "node:assert/strict";
import { test } from "node:test";
import { keepConfigKey, storedBarConfig } from "../barui/bar-config-store.mjs";
import { phoneQuality } from "./phone-quality.mjs";

const memory = () => {
  const kept = new Map();
  return { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
};

// The setting with `preset` kept from before, and the lines it sends.
function qualityWith(preset) {
  const storage = memory();
  if (preset) keepConfigKey("graphicsPreset", preset, storage);
  const lines = [];
  return { quality: phoneQuality({ act: (line) => lines.push(line), storage }), lines, storage };
}

test("a phone starts on low", () => {
  assert.equal(qualityWith(null).quality.name(), "Low");
});

test("the player's own choice is shown", () => {
  assert.equal(qualityWith("medium").quality.name(), "Medium");
  assert.equal(qualityWith("lowest").quality.name(), "Low");
});

test("a press raises the quality through BAR's setting and keeps it, the next lowers it", () => {
  const { quality, lines, storage } = qualityWith(null);
  quality.toggle();
  assert.equal(quality.name(), "Medium");
  assert.equal(storedBarConfig(storage).config.graphicsPreset, "medium");
  quality.toggle();
  assert.equal(quality.name(), "Low");
  assert.deepEqual(lines, ["option preset medium", "option preset low"]);
});
