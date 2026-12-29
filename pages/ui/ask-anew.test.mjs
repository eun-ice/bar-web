import assert from "node:assert/strict";
import { test } from "node:test";
import { askAnew, failedFiles } from "./ask-anew.mjs";

const SITE = "https://site.example";

// A browser whose site answers each path with a status, or not at all.
const env = (answers) => ({
  setTimeout,
  fetch: async (address, { cache }) => {
    assert.equal(cache, "reload");
    if (!(address in answers)) throw new TypeError("Failed to fetch");
    return { status: answers[address], arrayBuffer: async () => {} };
  },
});

// A page that loaded these files: [path, status].
const pageWith = (files) => ({
  location: { origin: SITE },
  performance: {
    getEntriesByType: () =>
      files.map(([path, responseStatus]) => ({ name: `${SITE}${path}`, responseStatus })),
  },
});
const failedPaths = (files) => failedFiles(pageWith(files)).map((f) => f.replace(SITE, ""));

test("files are asked for past the cache, and what the server said is told", async () => {
  assert.deepEqual(await askAnew(["/a", "/b", "/c"], env({ "/a": 200, "/b": 404 })), [
    200,
    404,
    null,
  ]);
});

test("a site that never answers is waited for only so long", async () => {
  const silent = { setTimeout: (done) => setTimeout(done, 0), fetch: () => new Promise(() => {}) };
  assert.deepEqual(await askAnew(["/a"], silent), [null]);
});

test("the scripts and styles that failed are named, each once", () => {
  const files = [
    ["/code/a.mjs", 200],
    ["/code/b.mjs", 404],
    ["/code/b.mjs", 404],
    ["/code/c.css", 0],
    ["/views", 500],
  ];
  assert.deepEqual(failedPaths(files), ["/code/b.mjs", "/code/c.css"]);
});

test("a browser that does not tell the answers names all of them", () => {
  assert.deepEqual(failedPaths([["/a.mjs"], ["/b.css"]]), ["/a.mjs", "/b.css"]);
});

test("files of another site are left out", () => {
  const page = pageWith([]);
  page.performance.getEntriesByType = () => [{ name: "https://other.example/a.mjs" }];
  assert.deepEqual(failedFiles(page), []);
});
