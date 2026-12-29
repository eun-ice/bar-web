import assert from "node:assert/strict";
import { test } from "node:test";
import { loadTimeline, markOnce, pageMs, snapshotUse } from "./load-timeline.mjs";

const phases = (entries) => entries.map(([phase, atMs]) => ({ phase, atMs }));

const FULL = phases([
  ["resolve", 100],
  ["download", 200],
  ["load-engine", 5100],
  ["engine-js", 5200],
  ["prepared", 6100],
  ["engine-archive", 7100],
  ["engine-map", 7600],
  ["engine-game", 9600],
  ["start", 20600],
  ["shown", 21000],
  ["first-picture", 31000],
]);

test("each stretch runs from one milestone to the next, from the first phase on", () => {
  assert.deepEqual(loadTimeline(FULL), {
    files_ms: 5000,
    program_ms: 1000,
    boot_ms: 1000,
    archive_ms: 500,
    map_ms: 2000,
    game_ms: 11000,
    shown_ms: 400,
    ready_ms: 10000,
  });
});

test("the time a player takes to place a start is no part of the game's load", () => {
  const placed = phases([
    ["engine-game", 9600],
    ["shown", 20600],
    ["start", 50600],
    ["first-picture", 51000],
  ]);
  assert.deepEqual(loadTimeline(placed), {
    map_ms: 0,
    game_ms: 11000,
    shown_ms: 0,
    ready_ms: 30400,
  });
});

test("a milestone that never came leaves its stretch out and its time goes to the next", () => {
  const noMap = FULL.filter((p) => p.phase !== "engine-game");
  const spans = loadTimeline(noMap);
  assert.equal(spans.map_ms, undefined);
  assert.equal(spans.game_ms, 13000);
});

test("a load that has not got far has only its first stretches", () => {
  assert.deepEqual(loadTimeline(FULL.slice(0, 4)), { files_ms: 5000 });
  assert.deepEqual(loadTimeline([]), {});
});

test("a worker's wall-clock time goes on the page's clock", () => {
  assert.equal(pageMs(1_000_250.4, 1_000_000), 250);
});

test("a phase is marked once, at its first time", () => {
  const marked = [];
  assert.equal(markOnce(marked, "shown", 100.4), true);
  assert.equal(markOnce(marked, "shown", 200), false);
  assert.deepEqual(marked, [{ phase: "shown", atMs: 100 }]);
});

test("a start tells whether it went on from a snapshot, refused one or had none", () => {
  assert.equal(snapshotUse([{ phase: "snapshot-found" }, { phase: "snapshot-read" }]), "used");
  assert.equal(snapshotUse([{ phase: "snapshot-refused" }, { phase: "content" }]), "refused");
  assert.equal(snapshotUse([{ phase: "snapshot-gave-up" }]), "gave_up");
  assert.equal(snapshotUse([{ phase: "snapshot-too-far" }]), "too_far");
  assert.equal(snapshotUse([{ phase: "snapshot-none-fits" }]), "none_fits");
  assert.equal(snapshotUse([{ phase: "content" }]), undefined);
});
