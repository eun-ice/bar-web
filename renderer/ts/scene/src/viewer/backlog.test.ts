import assert from "node:assert/strict";
import { test } from "node:test";
import { Backlog, GIVE_UP_MS } from "./backlog.ts";

// Sends a picture at `at`; the returned function ends it at a time.
function send(backlog: Backlog, at: number): (doneAt: number) => Promise<void> {
  const { promise, resolve } = Promise.withResolvers<void>();
  let time = at;
  backlog.sent(at, promise, () => time);
  return async (doneAt) => {
    time = doneAt;
    resolve();
    await promise;
  };
}

test("fast pictures may overlap freely", async () => {
  const backlog = new Backlog();
  await send(backlog, 0)(30);
  for (const at of [40, 50, 60]) send(backlog, at);
  assert.equal(backlog.full(70), false);
});

test("the third picture waits while the first is late", async () => {
  const backlog = new Backlog();
  const first = send(backlog, 0);
  assert.equal(backlog.full(500), false);
  send(backlog, 10);
  assert.equal(backlog.full(500), true);
  await first(600);
  assert.equal(backlog.full(600), false);
});

test("after a late picture the next ones do not pile up either", async () => {
  const backlog = new Backlog();
  await send(backlog, 0)(500);
  send(backlog, 500);
  send(backlog, 510);
  assert.equal(backlog.full(520), true);
});

test("a picture that failed is out of the way", async () => {
  const backlog = new Backlog();
  backlog.sent(0, Promise.reject(new Error("lost")));
  send(backlog, 10);
  await Promise.resolve();
  assert.equal(backlog.full(1000), false);
});

// Two pictures at 0 that nothing is heard of, and the hold that ends for them.
function unheard(): { backlog: Backlog; first: (doneAt: number) => Promise<void> } {
  const backlog = new Backlog();
  const first = send(backlog, 0);
  send(backlog, 0);
  assert.equal(backlog.full(GIVE_UP_MS), true);
  assert.equal(backlog.full(GIVE_UP_MS + 1), false);
  return { backlog, first };
}

test("a hold ends by itself, and none follows while nothing is heard", () => {
  const { backlog } = unheard();
  for (const at of [7000, 7010, 7020]) send(backlog, at);
  assert.equal(backlog.full(60_000), false);
});

test("pictures wait again once one is heard of", async () => {
  const { backlog, first } = unheard();
  await first(8000);
  send(backlog, 8000);
  send(backlog, 8010);
  assert.equal(backlog.full(8020), true);
});

test("a forgotten picture does not end the wait for a later one", async () => {
  const { backlog, first } = unheard();
  await send(backlog, 7000)(7500);
  send(backlog, 8000);
  send(backlog, 8010);
  await first(8100);
  assert.equal(backlog.full(8200), true);
});
