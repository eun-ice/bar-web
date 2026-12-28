// Whether the data host has a snapshot of the game about to start (index-file.mjs), and its
// download. Whatever goes wrong here means the normal load.

import { describeGame, sameGame } from "./description.mjs";
import { findSnapshot, indexUrl, readIndex } from "./index-file.mjs";
import { fetchSnapshot } from "./resume.mjs";

// {url, description, arch} of the snapshot to start from, or null.
export async function snapshotFor(description, { contentBase, threads }, fetchFn = fetch) {
  const { package: enginePackage, arch } = description.engine;
  if (!enginePackage) return null;
  const index = indexUrl(contentBase, enginePackage);
  const found = await findSnapshot(await readIndex(index, fetchFn), description, threads);
  if (!found) return null;
  return {
    url: new URL(found.file, new URL(index, globalThis.location?.href)).href,
    description,
    arch,
    bytes: found.bytes,
  };
}

// enginePackage: the id in the engine's manifest. A development site's build has none, and so no
// snapshots.
export const describeRun = ({ enginePackage, arch, ...inputs }) =>
  describeGame({ engine: { package: enginePackage ?? null, arch }, ...inputs });

// The image names what it was made from too, so a wrong index starts no wrong game.
// onProgress(receivedBytes) counts the download's bytes as far as the image has been read.
export async function bringSnapshot(
  { url, description, arch, bytes = 0 },
  onFailure,
  { fetchFn = fetch, onProgress = () => {} } = {},
) {
  try {
    const onRead = (share) => onProgress(Math.round(share * bytes));
    const snapshot = await fetchSnapshot(url, arch, { fetchFn, onRead });
    if (!sameGame(snapshot.state.description, description))
      throw new Error("it was made from another game");
    return snapshot;
  } catch (error) {
    onFailure(error);
    return null;
  }
}
