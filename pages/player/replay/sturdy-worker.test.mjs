import assert from "node:assert/strict";
import { test } from "node:test";
import { sturdyWorker } from "./sturdy-worker.mjs";

const NOT_LOADED = {}; // the browser's event has no message

// A sturdy worker, the workers that it made, and what its owner heard. The pause passes by `wait`.
function made({ wait = (fn) => fn() } = {}) {
  const workers = [];
  const make = () => {
    const worker = {
      sent: [],
      postMessage: (message) => worker.sent.push(message),
      terminate: () => {
        worker.terminated = true;
      },
    };
    workers.push(worker);
    return worker;
  };
  const worker = sturdyWorker(make, { wait });
  const heard = [];
  worker.onmessage = ({ data }) => heard.push(data);
  worker.onerror = (event) => heard.push(event);
  return { worker, workers, heard };
}

test("a worker that did not load is made once more, and gets what the first was sent", () => {
  const { worker, workers, heard } = made();
  worker.postMessage("a");
  worker.postMessage("b");
  workers[0].onerror(NOT_LOADED);
  worker.postMessage("c");
  workers[1].onmessage({ data: "here" });
  assert.deepEqual(workers[1].sent, ["a", "b", "c"]);
  assert.deepEqual(heard, ["here"]);
});

test("the second that does not load either is told", () => {
  const { workers, heard } = made();
  workers[0].onerror(NOT_LOADED);
  workers[1].onerror(NOT_LOADED);
  assert.equal(workers.length, 2);
  assert.deepEqual(heard, [NOT_LOADED]);
});

test("a worker that loaded and failed is not made again", () => {
  const thrown = made();
  thrown.workers[0].onerror({ message: "no such function" });
  const spoken = made();
  spoken.workers[0].onmessage({ data: "here" });
  spoken.workers[0].onerror(NOT_LOADED);
  assert.deepEqual([thrown.workers.length, spoken.workers.length], [1, 1]);
  assert.deepEqual([thrown.heard.length, spoken.heard.length], [1, 2]);
});

test("a worker that got a port cannot be made again", () => {
  const { worker, workers, heard } = made();
  worker.postMessage("port", ["a port"]);
  workers[0].onerror(NOT_LOADED);
  assert.equal(workers.length, 1);
  assert.deepEqual(heard, [NOT_LOADED]);
});

test("one that was ended during the pause is not made again", () => {
  let pass;
  const wait = (fn) => {
    pass = fn;
  };
  const { worker, workers } = made({ wait });
  workers[0].onerror(NOT_LOADED);
  worker.terminate();
  pass();
  assert.equal(workers.length, 1);
});
