// Whether the data host has a snapshot of the game about to start (index-file.mjs), and its
// download. Whatever goes wrong here means the normal load.

import { describeGame, sameGame } from "./description.mjs";
import { findSnapshot, indexUrl, readIndex } from "./index-file.mjs";
import { fetchSnapshot } from "./resume.mjs";

// {url, description} of the snapshot to start from, or null.
export async function snapshotFor(description, { contentBase, threads }, fetchFn = fetch) {
  const { package: enginePackage } = description.engine;
  if (!enginePackage) return null;
  const index = indexUrl(contentBase, enginePackage);
  const found = await findSnapshot(await readIndex(index, fetchFn), description, threads);
  if (!found) return null;
  return {
    url: new URL(found.file, new URL(index, globalThis.location?.href)).href,
    description,
  };
}

// enginePackage: the id in the engine's manifest. A development site's build has none, and so no
// snapshots.
export const describeRun = ({ enginePackage, arch, ...inputs }) =>
  describeGame({ engine: { package: enginePackage ?? null, arch }, ...inputs });

// The image names what it was made from too, so a wrong index starts no wrong game.
// options: `phone`, and fetchSnapshot's.
export async function bringSnapshot(
  { url, description },
  onFailure,
  { phone = false, ...options } = {},
) {
  const accept = (head) => {
    if (!sameGame(head.description, description)) throw new Error("it was made from another game");
  };
  try {
    const device = { arch: description.engine.arch, phone };
    return await fetchSnapshot(url, device, { ...options, accept });
  } catch (error) {
    onFailure(error);
    return null;
  }
}
