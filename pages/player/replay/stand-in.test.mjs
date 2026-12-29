import assert from "node:assert/strict";
import { test } from "node:test";
import { standIn, standInImage } from "./stand-in.mjs";

const bytes = async (blob) => new Uint8Array(await blob.arrayBuffer());

test("a stand-in is the image of its type, then zeros up to the file's size", async () => {
  const image = standInImage("a.png");
  const stand = standIn("a.png", 1000);
  const all = await bytes(stand.slice(0, 1000));
  assert.equal(stand.size, 1000);
  assert.deepEqual(all.subarray(0, image.length), image);
  assert.ok(all.subarray(image.length).every((b) => b === 0));
});

test("a slice holds what lies there, and ends with the file", async () => {
  const image = standInImage("a.dds");
  const stand = standIn("a.dds", 1000);
  assert.deepEqual(await bytes(stand.slice(4, 8)), image.subarray(4, 8));
  assert.equal(stand.slice(900, 1100).size, 100);
  assert.equal(stand.slice(1000, 2000).size, 0);
});

test("there is none for a type without one, or a file smaller than the image", () => {
  assert.equal(standIn("a.lua", 1000), null);
  assert.equal(standIn("a.png", 3), null);
});
