// The list of an engine package's snapshots on the data host, snapshots/<package>/index.json:
//   {format: 1, snapshots: [{key, threads, file, bytes}]}
// `file` is beside the list and named by its content. Snapshots come and go by a change of the
// list alone, without a new site or engine package.

import { keyOf } from "./description.mjs";

export const INDEX_FORMAT = 1;

export const indexUrl = (contentBase, enginePackage) =>
  `${contentBase.replace(/\/$/, "")}/snapshots/${encodeURIComponent(enginePackage)}/index.json`;

// The snapshots of an index's JSON; none for one this page cannot read.
export function snapshotsOf(index) {
  if (index?.format !== INDEX_FORMAT || !Array.isArray(index.snapshots)) return [];
  return index.snapshots;
}

const INDEX_MS = 5000; // the load would wait longer than the snapshot is worth

// No answer, a broken or late one and a missing index all mean that there are no snapshots.
export async function readIndex(url, fetchFn = fetch) {
  try {
    const response = await fetchFn(url, { signal: AbortSignal.timeout(INDEX_MS) });
    return response.ok ? snapshotsOf(await response.json()) : [];
  } catch {
    return [];
  }
}

// The snapshot of exactly this game, with at least as many pool threads as wanted, or null.
export async function findSnapshot(snapshots, description, threads) {
  if (snapshots.length === 0) return null;
  const key = await keyOf(description);
  return snapshots.find((s) => s.key === key && s.threads >= threads) ?? null;
}
