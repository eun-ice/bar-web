import assert from "node:assert/strict";
import { test } from "node:test";
import { remembered } from "./remembered.mjs";

test("the same key is asked for once, another by itself", async () => {
  const asked = [];
  const size = remembered(async (name) => asked.push(name));
  await Promise.all([size("a"), size("a"), size("b")]);
  assert.deepEqual(asked, ["a", "b"]);
});

test("a failed answer is asked for again", async () => {
  let asked = 0;
  const flaky = remembered(async () => {
    asked++;
    if (asked === 1) throw new Error("no network");
    return "here";
  });
  await assert.rejects(flaky("a"), /no network/);
  assert.equal(await flaky("a"), "here");
});

test("keyOf tells by which arguments, settled where the promise is", async () => {
  let asked = 0;
  const part = remembered(() => ({ bytes: Promise.resolve(++asked) }), {
    keyOf: (url, from) => `${from} ${url}`,
    settled: ({ bytes }) => bytes,
  });
  assert.equal(await part("map", 0).bytes, 1);
  assert.equal(await part("map", 0).bytes, 1);
  assert.equal(await part("map", 8).bytes, 2);
});
