// The packs of the game's code (start-packs.mjs `ahead`), brought by the helper (fallback-worker.mjs)
// while the engine starts: it opens the first of their files only after some seconds of its own, and
// then waits for the pack of the file it wants, not for all of them.
//   const packs = bringFirst(entries, {bring, again, onPack});
//     bring(entry) -> Promise of the stored pack's File;  again(entry) the one more try of a failed one
//   packs.has(md5)  whether one of them brings the file
//   packs.of(md5)   null, or a Promise of the file's bytes, which rejects when its pack cannot be had
//   packs.whole     once all are there; rejects with the first that cannot be had

import { errorText } from "./error-text.mjs";
import { StorageShort } from "./storage-full.mjs";

// The engine's thread hears an error's message alone, and the page tells a full store by its name.
function told(error) {
  if (error instanceof StorageShort) error.message = errorText(error).split("\n")[0];
  return error;
}

export function bringFirst(entries, { bring, again, onPack }) {
  const places = new Map(); // md5 -> {pack: Promise<File>, offset, length}
  const packs = entries.map((entry) => {
    const pack = bring(entry)
      .catch(() => again(entry))
      .then((file) => {
        onPack(entry, file);
        return file;
      })
      .catch((error) => {
        throw told(error);
      });
    for (const [md5, offset, length] of entry.bundle.members)
      places.set(md5, { pack, offset, length });
    return pack;
  });
  const whole = Promise.all(packs);
  whole.catch(() => {}); // told to the engine that asks for a file
  const bytesOf = async ({ pack, offset, length }) =>
    new Uint8Array(await (await pack).slice(offset, offset + length).arrayBuffer());
  return {
    whole,
    has: (md5) => places.has(md5),
    of: (md5) => (places.has(md5) ? bytesOf(places.get(md5)) : null),
  };
}
