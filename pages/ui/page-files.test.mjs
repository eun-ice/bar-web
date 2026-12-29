import assert from "node:assert/strict";
import { test } from "node:test";
import { memoryStorage } from "../shared/fake-storage.mjs";
import { toldTries } from "../usage/file-tries.mjs";
import { PageFiles } from "./page-files.mjs";

const HERE = "https://site.example/play?map=x#keep";
const ENTRY = { dataset: { entry: "" } };
const OPTIONAL = { dataset: {} };

// One visit to a page: its history entry lasts over the reloads. `answers`: whether the site does.
function visit({ answers = true, state = null } = {}) {
  const v = { did: [], sent: [], retry: null, answers };
  const site = JSON.stringify({ usage: { events: "/v1/logs" } });
  const env = {
    document: { getElementById: (id) => (id === "site-config" ? { textContent: site } : null) },
    history: { state, replaceState: (next) => Object.assign(env.history, { state: next }) },
    location: { href: HERE, origin: "https://site.example", pathname: "/play" },
    navigator: {},
    crypto,
    localStorage: memoryStorage(),
    performance: { getEntriesByType: () => [] },
    setTimeout: (done, ms) => {
      if (ms < 10_000) v.did.push(ms);
      if (ms < 10_000) done();
    },
    fetch: async (_address, { method, body }) => {
      if (method === "POST") return v.sent.push(body);
      if (!v.answers) throw new TypeError("Failed to fetch");
      return { status: 200, arrayBuffer: async () => {} };
    },
  };
  env.location.reload = () => v.did.push("reload");
  const card = (_env, retry) => {
    v.did.push("card");
    v.retry = retry;
  };
  v.env = env;
  v.files = new PageFiles(env, { card });
  return v;
}

const stylesheet = (tries) => ({
  rel: "stylesheet",
  href: "/code/ui.css",
  dataset: tries ? { tries } : {},
  cloneNode: () => stylesheet(),
  replaceWith(next) {
    this.next = next;
  },
});

test("a page whose script fails loads again, twice, then shows the card", async () => {
  const v = visit();
  for (let load = 0; load < 3; load++) await v.files.failed(ENTRY);
  assert.deepEqual(v.did, [1000, "reload", 3000, "reload", "card"]);
});

test("while the site does not answer, the page stays and is not loaded again", async () => {
  const v = visit({ answers: false });
  await v.files.failed(ENTRY);
  assert.deepEqual(v.did, [1000, 3000, "card"]);
});

test("a script the page can do without changes nothing", async () => {
  const v = visit();
  await v.files.failed(OPTIONAL);
  assert.deepEqual(v.did, []);
});

test("what else the history entry holds is kept", async () => {
  const v = visit({ state: { place: 7 } });
  await v.files.failed(ENTRY);
  assert.deepEqual(v.env.history.state, { place: 7, fileTries: 1 });
});

test("a try that helped is told, and the next failure starts from none", () => {
  const v = visit({ state: { fileTries: 2 } });
  v.files.loaded(ENTRY);
  assert.deepEqual(toldTries(v.env), [{ what: "script", outcome: "recovered", tries: 2 }]);
  assert.equal(v.files.tries, 0);
});

test("a page that loads at once tells nothing and leaves its history entry alone", () => {
  const v = visit();
  v.files.loaded(ENTRY);
  assert.deepEqual([toldTries(v.env), v.env.history.state], [[], null]);
});

test("giving up is sent by the page itself", async () => {
  const v = visit({ state: { fileTries: 2 } });
  await v.files.failed(ENTRY);
  assert.equal(v.sent.length, 1);
  assert.match(v.sent[0], /file_retry.*gave_up/);
});

test("the button loads the page again", async () => {
  const v = visit({ state: { fileTries: 2 } });
  await v.files.failed(ENTRY);
  await v.retry({});
  assert.deepEqual(v.did, ["card", 1000, "reload"]);
});

test("the button can be pressed again where the site does not answer", async () => {
  const v = visit({ state: { fileTries: 2 }, answers: false });
  await v.files.failed(ENTRY);
  const button = {};
  await v.retry(button);
  assert.deepEqual(button, { disabled: false, textContent: "Try again" });
});

test("a stylesheet is asked for again in its place", async () => {
  const v = visit();
  const link = stylesheet();
  await v.files.failed(link);
  assert.equal(link.next.dataset.tries, 1);
  assert.deepEqual(v.did, [1000]);
});

test("a stylesheet that came later is told, and so is one given up", async () => {
  const v = visit();
  v.files.loaded(stylesheet(1));
  await v.files.failed(stylesheet(2));
  assert.deepEqual(toldTries(v.env), [
    { what: "style", outcome: "recovered", tries: 1 },
    { what: "style", outcome: "gave_up", tries: 2 },
  ]);
});
