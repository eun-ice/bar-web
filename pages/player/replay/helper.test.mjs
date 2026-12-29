import assert from "node:assert/strict";
import { test } from "node:test";
import { poolPath } from "../data/rapid.mjs";
import { openHelper } from "./helper.mjs";
import { packPlace } from "./pack-store.mjs";

const MD5 = "ab".repeat(16);
const PACK = { path: "packs/code", bundle: { sha256: "code", members: [[MD5, 1, 2]] } };
const SOURCE = { kind: "http", base: "/content", handle: "not cloned" };
const RUN = { onArrived() {}, gameFiles: new Map(), known: [] };

// A helper whose worker the test plays: `asked` what it was sent, `tell` what it says.
function opened() {
  const asked = [];
  const told = [];
  const worker = {
    postMessage: (message) => asked.push(message),
    terminate: () => asked.push("terminated"),
  };
  const post = (message) => told.push(message);
  const helper = openHelper({ source: SOURCE }, { post, makeWorker: () => worker });
  return { helper, worker, asked, told, tell: (data) => worker.onmessage({ data }) };
}

function closePorts({ asked, told }, running) {
  running.pagePort.close();
  for (const { news } of told) news?.close?.();
  for (const { serve } of asked) serve?.news.close();
}

test("the worker first hears where the content comes from", () => {
  const { asked } = opened();
  assert.deepEqual(asked[0].open.source, { kind: "http", base: "/content" });
});

test("a pack's files are there, in their places, once it has come", async () => {
  const run = opened();
  run.helper.bring([PACK], Promise.resolve());
  run.tell({ ready: true });
  const running = await run.helper.serve(RUN);
  const entry = { path: poolPath(MD5) };
  assert.equal(running.stored(entry), null);
  run.tell({ pack: { path: PACK.path, file: new Blob(["wxyz"]) } });
  await run.helper.whole;
  const file = running.stored(entry);
  assert.equal(await file.slice().text(), "xy");
  assert.equal(packPlace(file).id, "code");
  closePorts(run, running);
});

test("the packs are named at once, and come when they may", async () => {
  const { helper, asked } = opened();
  const { promise: when, resolve } = Promise.withResolvers();
  helper.bring([PACK], when);
  assert.deepEqual(asked.at(-1), { first: [PACK] });
  resolve();
  await when;
  assert.deepEqual(asked.at(-1), { go: true });
});

test("a pack that failed ends the wait for all, before any run", async () => {
  const { helper, tell } = opened();
  helper.bring([PACK], Promise.resolve());
  tell({ late: PACK.path });
  await assert.rejects(helper.whole, /packs\/code did not come/);
});

test("its downloads are told to the page before it has the port", () => {
  const { tell, told } = opened();
  tell({ news: { line: "lost" } });
  assert.deepEqual(told, [{ line: "lost" }]);
});

test("a worker whose program does not come fails the run", async () => {
  const run = opened();
  run.worker.onerror({ message: "" });
  assert.equal(run.helper.failed(), true);
  await assert.rejects(run.helper.serve(RUN), /did not start/);
  for (const { news } of run.told) news?.close();
  run.asked.at(-1).serve.news.close();
  run.asked.at(-1).serve.gameFiles.port.close();
});
