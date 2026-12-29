import assert from "node:assert/strict";
import { test } from "node:test";
import { listenTo } from "../../usage/track.mjs";
import { loadPart } from "./load-part.mjs";
import { PageProblem } from "./page-problem.mjs";

const PART = { part: 1 };

// A page on which one file failed, which the server then answers with `status`.
const page = ({ status = 200, onLine = true } = {}) => ({
  navigator: { onLine },
  location: { origin: "https://site.example" },
  performance: { getEntriesByType: () => [{ name: "https://site.example/code/part.mjs" }] },
  setTimeout: (done, ms) => ms < 10_000 && done(),
  fetch: async () => ({ status, arrayBuffer: async () => {} }),
});

// An import that fails `failures` times.
const failing = (failures) => async () => {
  if (failures-- > 0) throw new TypeError("Failed to fetch dynamically imported module");
  return PART;
};

const never = () => failing(Number.POSITIVE_INFINITY);

const problem = (kind) => (error) => error instanceof PageProblem && error.kind === kind;

async function toldBy(run) {
  const events = [];
  listenTo(() => {}); // takes what earlier tests said
  listenTo((name, fields) => events.push([name, fields]));
  await run().catch(() => {});
  listenTo(null);
  return events;
}

test("a part that loads is handed back", async () => {
  assert.equal(await loadPart(failing(0), page()), PART);
});

test("a part that fails once is asked for again", async () => {
  assert.equal(await loadPart(failing(1), page()), PART);
});

test("a part the server no longer has means the site was updated", async () => {
  await assert.rejects(loadPart(never(), page({ status: 404 })), problem("updated"));
});

test("a part that does not come for another reason is not called an update", async () => {
  await assert.rejects(loadPart(never(), page()), problem("partFailed"));
});

test("offline, it says so instead", async () => {
  await assert.rejects(loadPart(never(), page({ onLine: false })), problem("offline"));
});

test("whether the second try helped is told", async () => {
  const outcome = (outcome) => [["file_retry", { what: "part", outcome, tries: 1 }]];
  assert.deepEqual(await toldBy(() => loadPart(failing(0), page())), []);
  assert.deepEqual(await toldBy(() => loadPart(failing(1), page())), outcome("recovered"));
  assert.deepEqual(await toldBy(() => loadPart(never(), page())), outcome("gave_up"));
});
