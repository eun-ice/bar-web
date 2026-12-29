// The engine's own files on the device (docs/engine-port.md, "The engine's own files"): hundreds
// of small ones, which the site also has as one file, its pack: the files end to end in the
// order of the manifest's mounts. The pack is asked for once, also by a device that has the single
// files from before there was one: they cost thousands of calls of the store at each start, which a
// phone feels, and the pack a megabyte once. Where it cannot be had they are used, or fetched, singly.

import { cacheEntries } from "./mounts.mjs";
import { openCached, sortEntries, syncFiles } from "./opfs-cache.mjs";
import { memberPart } from "./pack-store.mjs";

// The pack's bytes come from the site's own host, where the single files do not: one refusal is enough.
const PACK_LIMITS = { attempts: 1 };

const packEntry = ({ url, size, stamp }) => ({
  path: "engine-files.pack",
  url,
  size,
  stamp,
  sha256: stamp,
  byStamp: true,
});

// Where each entry lies in the pack, by the entry's path.
export function packPlaces(entries) {
  let offset = 0;
  const places = new Map();
  for (const { path, size } of entries) {
    places.set(path, { offset, length: size });
    offset += size;
  }
  return places;
}

// What the device lacks of the engine's files, as entries: {kept, missing}.
export const lackingEngineFiles = (dir, { mounts, pack }) =>
  sortEntries(dir, pack ? [packEntry(pack)] : cacheEntries(mounts));

// The pack's stats and (entry) -> File, or null where it cannot be had.
async function fromPack(dir, { mounts, pack }, options) {
  if (!pack) return null;
  const entries = cacheEntries(mounts);
  const whole = packEntry(pack);
  try {
    const download = await syncFiles(dir, [whole], { ...options, limits: PACK_LIMITS });
    const [file] = await openCached(dir, [whole]);
    const places = packPlaces(entries);
    const open = (entry) => memberPart(file, pack.stamp, places.get(entry.path));
    return { download, open };
  } catch (error) {
    options.onNote?.(`the engine's files come singly: ${error?.message ?? error}`);
    return null;
  }
}

// Brings `entries` (of the manifest's cacheEntries). Resolves with {download: syncFiles' stats,
// openFiles() -> their Files, inPack: (entry) -> File for any entry, or null without the pack}.
export async function syncEngineFiles(dir, manifest, entries, options = {}) {
  const packed = await fromPack(dir, manifest, options);
  if (packed)
    return {
      download: packed.download,
      openFiles: async () => entries.map(packed.open),
      inPack: packed.open,
    };
  const download = await syncFiles(dir, entries, options);
  return { download, openFiles: () => openCached(dir, entries), inPack: null };
}
