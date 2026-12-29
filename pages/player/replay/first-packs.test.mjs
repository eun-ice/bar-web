import assert from "node:assert/strict";
import { test } from "node:test";
import { bringFirst } from "./first-packs.mjs";
import { StorageShort } from "./storage-full.mjs";

const pack = (path, ...members) => ({ path, bundle: { sha256: path, members } });
const CODE = pack("code", ["a", 0, 2], ["b", 2, 1]);
const MORE = pack("more", ["c", 0, 1]);

// The test settles each pack's download.
function bringing(entries, again = async () => assert.fail("asked again")) {
  const downloads = Object.fromEntries(entries.map((e) => [e.path, Promise.withResolvers()]));
  const arrived = [];
  const packs = bringFirst(entries, {
    bring: ({ path }) => downloads[path].promise,
    again,
    onPack: ({ path }) => arrived.push(path),
  });
  return { packs, downloads, arrived };
}

const refused = async () => {
  throw new Error("refused");
};

test("a file waits for its own pack alone", async () => {
  const { packs, downloads, arrived } = bringing([CODE, MORE]);
  const file = packs.of("b");
  downloads.code.resolve(new Blob(["xyz"]));
  assert.equal(new TextDecoder().decode(await file), "z");
  assert.deepEqual(arrived, ["code"]);
});

test("a file of no pack is not theirs", () => {
  const { packs } = bringing([CODE]);
  assert.deepEqual([packs.has("a"), packs.has("c"), packs.of("c")], [true, false, null]);
});

test("a pack that failed is asked for once more", async () => {
  const { packs, downloads, arrived } = bringing([CODE], async () => new Blob(["xyz"]));
  downloads.code.reject(new Error("no network"));
  await packs.whole;
  assert.deepEqual(arrived, ["code"]);
});

test("one that cannot be had fails whoever asks for a file of it", async () => {
  const { packs, downloads } = bringing([CODE], refused);
  downloads.code.reject(new Error("no network"));
  await assert.rejects(packs.of("a"), /refused/);
  await assert.rejects(packs.whole, /refused/);
});

test("a full store is told by name, as the page looks for it", async () => {
  const full = async () => {
    throw new StorageShort(7);
  };
  const { packs, downloads } = bringing([CODE], full);
  downloads.code.reject(new Error("full"));
  await assert.rejects(packs.of("a"), { message: "StorageShort: 7 bytes needed" });
});
