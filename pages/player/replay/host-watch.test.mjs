import assert from "node:assert/strict";
import { test } from "node:test";
import { createHostWatch } from "./host-watch.mjs";

// A watch whose time the test lets pass, and what it told.
function watchedHost() {
  const told = [];
  let pass;
  const wait = (then) => {
    pass = then;
  };
  const watched = createHostWatch((silent) => told.push(silent), { wait });
  return { told, watched, pass: () => pass() };
}

const answers = async () => "answer";
const refused = async () => {
  throw new TypeError("Failed to fetch");
};

test("a host that answers in time is not told of", async () => {
  const { told, watched, pass } = watchedHost();
  assert.equal(await watched(answers)("https://data/a"), "answer");
  pass();
  assert.deepEqual(told, []);
});

test("a host that refuses every request is silent, until its first answer", async () => {
  const { told, watched, pass } = watchedHost();
  await assert.rejects(watched(refused)("https://data/a"));
  pass();
  assert.deepEqual(told, [true]);
  await watched(answers)("https://data/a");
  await watched(answers)("https://data/b");
  assert.deepEqual(told, [true, false]);
});

test("a host that never answers is silent", () => {
  const { told, watched, pass } = watchedHost();
  watched(() => new Promise(() => {}))("https://data/a");
  pass();
  assert.deepEqual(told, [true]);
});
