// The engine's own files on the device (docs/engine-port.md, "The engine's own files"): hundreds
// of small ones, which the site also has as one file, its pack: the files end to end in the
// order of the manifest's mounts. The pack is asked for once, and only by a device that has not
// got the single files. Where it cannot be had they are fetched singly.

import { cacheEntries } from "./mounts.mjs";
import { openCached, sortEntries, syncFiles } from "./opfs-cache.mjs";
import { memberFile } from "./pack-store.mjs";

// One file in so many tells whether the single files are stored: each costs a look.
const LOOKED_AT = 16;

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

const isStored = async (dir, entry) => (await sortEntries(dir, [entry])).missing.length === 0;

async function hasSingles(dir, entries) {
  const some = entries.filter((_, i) => i % LOOKED_AT === 0);
  const { kept, missing } = await sortEntries(dir, some);
  return kept.length > missing.length;
}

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
export async function lackingEngineFiles(dir, { mounts, pack }) {
  const whole = pack && packEntry(pack);
  if (whole && (await isStored(dir, whole))) return { kept: [whole], missing: [] };
  return sortEntries(dir, cacheEntries(mounts));
}

// The pack's stats and (entry) -> File, or null where the single files are to be used.
async function fromPack(dir, { mounts, pack }, options) {
  if (!pack) return null;
  const entries = cacheEntries(mounts);
  const whole = packEntry(pack);
  if (!(await isStored(dir, whole)) && (await hasSingles(dir, entries))) return null;
  try {
    const download = await syncFiles(dir, [whole], { ...options, limits: PACK_LIMITS });
    const [file] = await openCached(dir, [whole]);
    const places = packPlaces(entries);
    const open = (entry) =>
      memberFile(file, pack.stamp, places.get(entry.path), entry.path.split("/").pop());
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
