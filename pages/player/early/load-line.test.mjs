import assert from "node:assert/strict";
import { test } from "node:test";
import { loadProgress, loadWords, timeWords } from "./load-line.mjs";

const KEYS = ["fetch", "prepare", "engine", "world", "start"];
// The stages with `active` under way, done to `fill`.
const at = (active, fill = 0) =>
  KEYS.map((key, i) => {
    const place = i - KEYS.indexOf(active);
    if (place === 0) return { key, state: "active", fill };
    return { key, state: place < 0 ? "done" : "waiting", fill: place < 0 ? 1 : 0 };
  });

test("the bar goes with what is done", () => {
  assert.equal(loadProgress(at("fetch")), 0);
  assert.ok(Math.abs(loadProgress(at("fetch", 0.5)) - 0.125) < 1e-9);
  assert.ok(Math.abs(loadProgress(at("world")) - 0.35) < 1e-9);
});

test("the clock moves the bar on within a stage, never past it", () => {
  assert.equal(loadProgress(at("world"), 0.6), 0.6);
  assert.ok(loadProgress(at("fetch"), 0.9) < 0.25);
  assert.ok(loadProgress(at("world"), 5) < 1);
});

test("the words name what the load is at, a lost connection first", () => {
  assert.equal(loadWords({ stages: at("fetch") }), "Downloading the game");
  assert.equal(loadWords({ stages: at("world") }), "Loading the game");
  assert.equal(loadWords({ stages: at("engine"), awaited: true }), "Downloading the game");
  assert.equal(loadWords({ stages: at("fetch"), quiet: "No connection" }), "No connection");
});

test("the time to expect is told until it has passed", () => {
  assert.equal(timeWords(4200, 13000), "4 s of about 13 s");
  assert.equal(timeWords(17000, 13000), "17 s");
  assert.equal(timeWords(4200, null), "4 s");
});
