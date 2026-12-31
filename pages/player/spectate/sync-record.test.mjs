import assert from "node:assert/strict";
import { test } from "node:test";
import { checkedEvent } from "../../usage/catalogue.mjs";
import { logWithoutPeople, syncRecord } from "./sync-record.mjs";

const ERROR = { players: ["bob"], frame: 4500, got: "1a2b", correct: "3c4d" };
const GAME = {
  role: "watch",
  arch: "wasm32",
  manifest: "/engine/2026.09.03-i18-f054ce180601-WPGZ77EY/manifest.json",
  battle: { game: "Beyond All Reason test-1-abc", map: "Isidis crack 1.1" },
  log: ["[t=00:00:01.0][f=0004500] Sync error for bob in frame 4500 (got 1a2b, correct is 3c4d)"],
};

test("the record names the engine, the game and both checksums", () => {
  const { log, ...fields } = syncRecord(ERROR, GAME);
  assert.deepEqual(fields, {
    position: 150,
    frame: 4500,
    got: "1a2b",
    correct: "3c4d",
    role: "watch",
    arch: "wasm32",
    build: "2026.09.03-i18-f054ce180601",
    game: "Beyond All Reason test-1-abc",
    map: "Isidis crack 1.1",
  });
  assert.match(log, /Sync error for \(player\) in frame 4500/);
});

test("the usage statistics take the whole record, and one with only the error", () => {
  const record = syncRecord(ERROR, GAME);
  assert.deepEqual(checkedEvent("sync_error", record), { name: "sync_error", ...record });
  assert.equal(checkedEvent("sync_error", syncRecord(ERROR, { role: "play" })).frame, 4500);
});

const cleaned = (line, names = []) => logWithoutPeople([line], names)[0];

test("chat is left out, a player's and a spectator's", () => {
  assert.equal(cleaned("[t=00:00:01.0][f=0000009] <carol> hello"), undefined);
  assert.equal(cleaned("[t=00:00:01.0][f=0000009] > hello"), undefined);
  assert.equal(cleaned("[t=00:00:01.0][f=0000009] [carol] hello", ["carol"]), undefined);
});

test("the engine's own lines stay, without the players' names", () => {
  const section = "[t=00:00:01.0][f=0000009] [Pathing] 12 ms";
  assert.equal(cleaned(section, ["carol"]), section);
  assert.equal(cleaned("carol [x] left", ["carol", "carol [x]"]), "(player) left");
  assert.equal(cleaned("carolina", ["carol"]), "carolina");
});
