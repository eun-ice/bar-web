// The engine's own small files as one file of the site (docs/site.md, "The engine's files"): a
// first visit asks for one file and stores one, not hundreds. They are the package's files, end
// to end in the order of its manifest, so the manifest's sizes say where each lies.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { type EngineManifest, sha256 } from "./engine-package.ts";
import { hashedPath } from "./site-hash.ts";

const ENGINE_FILES = "code/engine/files.pack";
const AT_ONCE = 24;

// As the site's engine manifest names it.
export interface EnginePack {
  url: string;
  size: number;
  stamp: string; // the SHA-256 of its bytes
}

type Mounted = EngineManifest["mounts"]["/engine"][number];
export type FetchFile = (path: string) => Promise<Uint8Array>;
// Files by their stamp, shared by the packages of a build, which have nearly all in common.
export type KnownFiles = Map<string, Promise<Uint8Array>>;

function checked(file: Mounted, bytes: Uint8Array): Uint8Array {
  if (sha256(bytes) !== file.stamp)
    throw new Error(`the engine's file ${file.url} is not the one its package names`);
  return bytes;
}

export async function engineFiles(
  manifest: EngineManifest,
  fetchFile: FetchFile,
  known: KnownFiles = new Map(),
): Promise<Uint8Array> {
  const files = Object.values(manifest.mounts).flat();
  const bytesOf = (file: Mounted) => {
    const bytes = known.get(file.stamp) ?? fetchFile(file.url).then((b) => checked(file, b));
    known.set(file.stamp, bytes);
    return bytes;
  };
  const waiting = [...files];
  const lane = async () => {
    for (let file = waiting.shift(); file; file = waiting.shift()) await bytesOf(file);
  };
  await Promise.all(Array.from({ length: AT_ONCE }, lane));
  return Buffer.concat(await Promise.all(files.map(bytesOf)));
}

export function writeEngineFiles(out: string, bytes: Uint8Array): EnginePack {
  const path = hashedPath(ENGINE_FILES, bytes);
  mkdirSync(dirname(join(out, path)), { recursive: true });
  writeFileSync(join(out, path), bytes);
  return { url: `/${path}`, size: bytes.length, stamp: sha256(bytes) };
}
