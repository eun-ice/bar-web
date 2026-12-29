import assert from "node:assert/strict";
import { test } from "node:test";
import { createOutbox } from "./outbox.mjs";

function outboxWithSent() {
  const sent = [];
  return { sent, outbox: createOutbox((message) => sent.push(message), { now: () => 99 }) };
}

const batch = (n, receivedBytes) => ({ progress: { batch: n, receivedBytes } });

test("messages go at once when nothing is held", () => {
  const { sent, outbox } = outboxWithSent();
  outbox.post({ note: "a" });
  outbox.release();
  assert.deepEqual(sent, [{ note: "a" }]);
});

test("held: each batch as far as it is, in the order they came, and the step with the time of the start", () => {
  const { sent, outbox } = outboxWithSent();
  outbox.hold();
  outbox.post({ phase: "content", at: 1 });
  outbox.post(batch(1, 0));
  outbox.post({ plan: { bytes: 5 } });
  outbox.post(batch(2, 0));
  outbox.post({ note: "not worth keeping" });
  outbox.post(batch(1, 7));
  outbox.post({ phase: "download", at: 2 });
  assert.deepEqual(sent, []);
  outbox.release();
  assert.deepEqual(sent, [
    { phase: "download", at: 99 },
    batch(1, 7),
    { plan: { bytes: 5 } },
    batch(2, 0),
    { ahead: true },
  ]);
});

test("after the release messages go at once", () => {
  const { sent, outbox } = outboxWithSent();
  outbox.hold();
  outbox.release();
  outbox.post(batch(1, 7));
  assert.deepEqual(sent, [{ ahead: true }, batch(1, 7)]);
});

test("nothing is told of work that was given up", () => {
  const { sent, outbox } = outboxWithSent();
  const control = new AbortController();
  const post = outbox.of(control.signal);
  outbox.hold();
  post({ plan: { bytes: 5 } });
  outbox.post(batch(1, 7));
  control.abort();
  post(batch(2, 3));
  outbox.release();
  post(batch(2, 4));
  assert.deepEqual(sent, [batch(1, 7), { ahead: true }]);
});

test("held: a data host that is silent as the start is pressed is told then", () => {
  const { sent, outbox } = outboxWithSent();
  outbox.hold();
  outbox.post({ silentHost: "data.example" });
  outbox.release();
  assert.deepEqual(sent, [{ silentHost: "data.example" }, { ahead: true }]);
});
