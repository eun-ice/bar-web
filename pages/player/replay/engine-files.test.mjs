import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { fakeDirectory } from "../../../tests/fixtures/player/fake-opfs.mjs";
import { lackingEngineFiles, syncEngineFiles } from "./engine-files.mjs";
import { cacheEntries } from "./mounts.mjs";

const TEXTS = { "base/a.sdz": "first", "b.png": "second", "c.lua": "third" };
const WHOLE = Object.values(TEXTS).join("");
const PACK_URL = "https://site.example/files.pack";
const sha256 = (text) => createHash("sha256").update(text).digest("hex");

const MANIFEST = {
  mounts: {
    "/cont": Object.entries(TEXTS).map(([path, text]) => ({
      path,
      url: `https://data.example/${path}`,
      size: text.length,
      stamp: sha256(text),
    })),
  },
  pack: { url: PACK_URL, size: WHOLE.length, stamp: sha256(WHOLE) },
};
const { pack: _pack, ...SINGLES } = MANIFEST;
const ENTRIES = cacheEntries(MANIFEST.mounts);

// Answers the single files, and `pack` (a text, a function, or null: not there) as the pack.
function host(pack = WHOLE) {
  const asked = [];
  const fetchFn = async (url) => {
    asked.push(url);
    if (url !== PACK_URL) return new Response(TEXTS[url.slice("https://data.example/".length)]);
    return pack === null ? new Response("", { status: 404 }) : new Response(pack);
  };
  return { fetchFn, asked };
}

const sync = (dir, manifest, { fetchFn }) => syncEngineFiles(dir, manifest, ENTRIES, { fetchFn });
const textOf = (file) => file.slice(0, file.size).text();
const textsOf = async ({ openFiles }) => Promise.all((await openFiles()).map(textOf));

test("a first visit asks for the pack alone, and has every file", async () => {
  const served = host();
  const files = await sync(fakeDirectory("first"), MANIFEST, served);
  assert.deepEqual(served.asked, [PACK_URL]);
  assert.deepEqual(await textsOf(files), Object.values(TEXTS));
});

test("a file of the pack is read on its own", async () => {
  const { inPack } = await sync(fakeDirectory("member"), MANIFEST, host());
  assert.equal(await textOf(inPack(ENTRIES[0])), "first");
});

test("a stored pack is not asked for again, and nothing is lacking", async () => {
  const dir = fakeDirectory("again");
  await sync(dir, MANIFEST, host());
  const served = host();
  const files = await sync(dir, MANIFEST, served);
  assert.deepEqual(served.asked, []);
  assert.deepEqual(await textsOf(files), Object.values(TEXTS));
  assert.deepEqual((await lackingEngineFiles(dir, MANIFEST)).missing, []);
});

test("a device that has the single files takes the pack all the same, once", async () => {
  const dir = fakeDirectory("singles");
  await sync(dir, SINGLES, host());
  const served = host();
  await sync(dir, MANIFEST, served);
  const files = await sync(dir, MANIFEST, served);
  assert.deepEqual(served.asked, [PACK_URL]);
  assert.deepEqual(await textsOf(files), Object.values(TEXTS));
});

test("a device that has the single files uses them where the pack cannot be had", async () => {
  const dir = fakeDirectory("singles alone");
  await sync(dir, SINGLES, host());
  const served = host(null);
  const files = await sync(dir, MANIFEST, served);
  assert.deepEqual(served.asked, [PACK_URL]);
  assert.deepEqual(await textsOf(files), Object.values(TEXTS));
});

for (const [what, pack] of [
  ["not there", null],
  ["cut off", WHOLE.slice(0, 5)],
  ["another file of its size", "x".repeat(WHOLE.length)],
])
  test(`a pack that is ${what} is asked for once, and the files come singly`, async () => {
    const served = host(pack);
    const files = await sync(fakeDirectory(`broken ${what}`), MANIFEST, served);
    assert.equal(served.asked.filter((url) => url === PACK_URL).length, 1);
    assert.equal(served.asked.length, 1 + ENTRIES.length);
    assert.deepEqual(await textsOf(files), Object.values(TEXTS));
  });

test("without the pack in the manifest the files come singly", async () => {
  const served = host();
  const { inPack } = await sync(fakeDirectory("no pack"), SINGLES, served);
  assert.equal(inPack, null);
  assert.equal(served.asked.length, ENTRIES.length);
});
