import assert from "node:assert/strict";
import { test } from "node:test";
import { PageProblem } from "../ui/page-problem.mjs";
import { askAgainAfter, askableProblem, untilConverted } from "./conversion-wait.mjs";

const waiting = (n) => ({ state: "waiting", n, waitedMs: 0, expectedMs: 1000, answeredAt: 0 });

// Asks with `answers` in turn; what was shown on the way.
async function run(first, answers) {
  const shown = [];
  const end = await untilConverted(first, {
    ask: async () => answers.shift(),
    show: ({ n }) => shown.push(n),
    pause: async () => {},
  });
  return { shown, end: end.state };
}

test("the page asks until the replay is ready", async () => {
  const answers = [waiting(2), { state: "ready" }];
  assert.deepEqual(await run(waiting(1), answers), { shown: [1, 2], end: "ready" });
});

test("an answer that did not come changes nothing", async () => {
  const answers = [null, { state: "ready" }];
  assert.deepEqual(await run(waiting(1), answers), { shown: [1, 1], end: "ready" });
});

test("a request that is too old ends the wait", async () => {
  assert.deepEqual(await run(waiting(1), [{ state: "none" }]), { shown: [1], end: "none" });
});

test("a failed conversion ends the wait", async () => {
  assert.deepEqual(await run(waiting(1), [{ state: "failed" }]), { shown: [1], end: "failed" });
});

test("a hidden page and a late replay are asked about less often", () => {
  const often = askAgainAfter(waiting(1), { hidden: false, now: 0 });
  assert.equal(often, 20_000);
  assert.ok(askAgainAfter(waiting(1), { hidden: true, now: 0 }) > often);
  assert.ok(askAgainAfter(waiting(1), { hidden: false, now: 5000 }) > often);
});

const ID = "cbb8086b6cc2a20ac6cf46905768f95d";

// The kind of the card for a recording that did not open, where the Worker says `state`.
async function toldKind(kind, state) {
  const answers = { "/site.json": SITE, [`/api/conversions/${ID}`]: { ok: true, state } };
  const fetchFn = async (url) => Response.json(answers[new URL(url, HERE).pathname]);
  const problem = await askableProblem(new PageProblem(kind), { here: HERE, fetchFn });
  return problem.kind;
}
const HERE = `https://bar.example/replays/watch/${ID}`;
const SITE = { version: 2, data: "https://data.example/", conversions: "/api/conversions" };

test("a recording that has left the site can be asked for again", async () => {
  assert.equal(await toldKind("missing", "none"), "unconverted");
  assert.equal(await toldKind("withdrawn", "none"), "unconverted");
});

test("one the site still counts as there, or that failed otherwise, cannot", async () => {
  assert.equal(await toldKind("missing", "ready"), "missing");
  assert.equal(await toldKind("offline", "none"), "offline");
});
