import assert from "node:assert/strict";
import { type TestContext, test } from "node:test";
import { GIVE_UP_MS, PART_BYTES, UploadPace } from "./upload-pace.ts";

// The part sizes, in parts, after waits that took so long each.
async function paced(...waitsMs: number[]): Promise<number[]> {
  const pace = new UploadPace();
  const sizes = [];
  for (const ms of waitsMs) {
    const times = [0, ms];
    await pace.wait(Promise.resolve(), () => times.shift() ?? 0);
    sizes.push(pace.partBytes / PART_BYTES);
  }
  return sizes;
}

test("quick graphics get small parts", async () => {
  assert.deepEqual(await paced(5, 30, 5), [1, 1, 1]);
});

test("after two slow waits a part is a whole texture, and stays one while they are slow", async () => {
  assert.deepEqual(await paced(800, 800, 800), [8, 64, 64]);
});

test("a single slow wait is made up for by the next quick one", async () => {
  assert.deepEqual(await paced(800, 5), [8, 1]);
});

test("a part that is never told of is waited for only so long", async (t: TestContext) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const waited = new UploadPace().wait(new Promise(() => {}));
  t.mock.timers.tick(GIVE_UP_MS);
  await waited;
});

test("a wait that fails ends", async () => {
  await new UploadPace().wait(Promise.reject(new Error("the device is lost")));
});
