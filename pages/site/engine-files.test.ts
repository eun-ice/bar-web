import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { tempDir } from "../../tests/browser/src/testing.ts";
import { engineFiles, writeEngineFiles } from "./engine-files.ts";
import { packageManifest, sha256 } from "./engine-package.ts";

const FILES: Record<string, Buffer> = {
  "engine/base/a.sdz": Buffer.from("first"),
  "cont/b.png": Buffer.from("second"),
  "cont/c.lua": Buffer.from("third"),
};
const PACKAGE = packageManifest(
  "2026.09.03",
  12,
  Object.entries(FILES).map(([path, bytes]) => ({
    path,
    size: bytes.length,
    sha256: sha256(bytes),
  })),
);

// Answers the package's stored files, and counts what it is asked.
function storage(files = FILES) {
  const asked: string[] = [];
  const fetchFile = async (path: string) => {
    asked.push(path);
    return files[path.replace(/\.br$/, "")] as Buffer;
  };
  return { fetchFile, asked };
}

test("the engine's files lie end to end in the manifest's order", async () => {
  const bytes = await engineFiles(PACKAGE, storage().fetchFile);
  assert.equal(Buffer.from(bytes).toString(), "firstsecondthird");
});

test("a second package's files that the first has too are not fetched again", async () => {
  const known = new Map();
  const { fetchFile, asked } = storage();
  await Promise.all([1, 2].map(() => engineFiles(PACKAGE, fetchFile, known)));
  assert.equal(asked.length, 3);
});

test("a file that is not the one the package names ends the build", async () => {
  const other = storage({ ...FILES, "cont/b.png": Buffer.from("other") });
  await assert.rejects(engineFiles(PACKAGE, other.fetchFile), /cont\/b\.png\.br is not the one/);
});

test("the pack is a file of the site named by its content", () => {
  const out = tempDir();
  const bytes = Buffer.from("firstsecondthird");
  const pack = writeEngineFiles(out, bytes);
  assert.match(pack.url, /^\/code\/engine\/files-[A-Z2-7]{8}\.pack$/);
  assert.deepEqual([pack.size, pack.stamp], [bytes.length, sha256(bytes)]);
  assert.deepEqual(readFileSync(join(out, pack.url)), bytes);
});

test("only so many files are asked for at once", async () => {
  const many = Array.from({ length: 100 }, (_, i) => Buffer.from(`file ${i}`));
  const files = many.map((b, i) => ({ path: `cont/${i}`, size: b.length, sha256: sha256(b) }));
  let open = 0;
  let most = 0;
  const fetchFile = async (path: string) => {
    most = Math.max(most, ++open);
    await new Promise((done) => setTimeout(done, 1));
    open--;
    return many[Number(path.slice("cont/".length, -".br".length))] as Buffer;
  };
  await engineFiles(packageManifest("2026.09.03", 12, files), fetchFile);
  assert.equal(most, 24);
});
