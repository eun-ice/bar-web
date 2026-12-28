import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { brotliDecompressSync } from "node:zlib";
import { copyMemory, imageParts, PAGE_BYTES } from "../../../pages/player/snapshot/image.mjs";
import { addSnapshot, withSnapshot } from "./snapshot-store.ts";

const entry = (key: string, file: string) => ({ key, threads: 4, file, bytes: 1 });

test("a snapshot takes the place of an older one of the same game", () => {
  const index = { format: 1, snapshots: [entry("a", "old"), entry("b", "other")] };
  assert.deepEqual(withSnapshot(index, entry("a", "new")).snapshots, [
    entry("b", "other"),
    entry("a", "new"),
  ]);
});

test("a missing index and one of another format begin anew", () => {
  for (const index of [null, { format: 0, snapshots: [entry("b", "other")] }])
    assert.deepEqual(withSnapshot(index, entry("a", "new")).snapshots, [entry("a", "new")]);
});

test("an image is compressed into the folder and listed", async () => {
  const dir = mkdtempSync(join(tmpdir(), "snapshots-"));
  try {
    const head = { description: { format: 1 }, threads: 3 };
    const image = await new Blob(
      imageParts(copyMemory(new Uint8Array(PAGE_BYTES).fill(1)), head),
    ).bytes();
    writeFileSync(join(dir, "engine.snap"), image);
    const added = await addSnapshot(join(dir, "out"), join(dir, "engine.snap"), 1);
    const listed = JSON.parse(readFileSync(join(dir, "out/index.json"), "utf8"));
    assert.deepEqual(listed, { format: 1, snapshots: [added] });
    assert.equal(added.threads, 3);
    const packed = readFileSync(join(dir, "out", added.file));
    assert.deepEqual(new Uint8Array(brotliDecompressSync(packed)), image);
  } finally {
    rmSync(dir, { recursive: true });
  }
});
