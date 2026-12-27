// The folder of an engine package's snapshots, as the data host has it: compressed images named by
// their content, and index.json (pages/player/snapshot/index-file.mjs).
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, openAsBlob, readFileSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { brotliCompress, constants } from "node:zlib";
import { keyOf } from "../../../pages/player/snapshot/description.mjs";
import { headOf } from "../../../pages/player/snapshot/image.mjs";
import { INDEX_FORMAT, snapshotsOf } from "../../../pages/player/snapshot/index-file.mjs";

const compress = promisify(brotliCompress);

export interface SnapshotEntry {
  key: string;
  threads: number;
  file: string;
  bytes: number;
}

export interface SnapshotIndex {
  format: number;
  snapshots: SnapshotEntry[];
}

// The index with this snapshot, in place of an older one of the same game.
export function withSnapshot(index: unknown, entry: SnapshotEntry): SnapshotIndex {
  const others = (snapshotsOf(index) as SnapshotEntry[]).filter((s) => s.key !== entry.key);
  return { format: INDEX_FORMAT, snapshots: [...others, entry] };
}

// .br: the servers' name for a file that is sent with Content-Encoding br.
export const snapshotFileName = (image: Uint8Array): string =>
  `${createHash("sha256").update(image).digest("hex").slice(0, 16)}.snap.br`;

// The window is the largest that browsers decode (24 bits).
const brotliOptions = (size: number, quality: number) => ({
  params: {
    [constants.BROTLI_PARAM_QUALITY]: quality,
    [constants.BROTLI_PARAM_LGWIN]: 24,
    [constants.BROTLI_PARAM_SIZE_HINT]: size,
  },
});

const readIndexFile = (path: string): unknown =>
  existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : null;

// Adds the image at `imagePath` to the folder.
export async function addSnapshot(
  folder: string,
  imagePath: string,
  quality: number,
): Promise<SnapshotEntry> {
  const { description, threads } = await headOf((await openAsBlob(imagePath)).stream());
  const image = await readFile(imagePath);
  const packed = await compress(image, brotliOptions(image.length, quality));
  const file = snapshotFileName(image);
  const entry = { key: await keyOf(description), threads, file, bytes: packed.length };
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, file), packed);
  const indexPath = join(folder, "index.json");
  const index = withSnapshot(readIndexFile(indexPath), entry);
  writeFileSync(indexPath, `${JSON.stringify(index, null, 1)}\n`);
  return entry;
}
