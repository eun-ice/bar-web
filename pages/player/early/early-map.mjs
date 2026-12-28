// A map as the page can show it before the engine has loaded: the render interface block as the
// engine publishes it before the first frame, the map's colours and what BAR's scripts know of the
// map. tests/browser/src/make-early-maps.ts makes the files and their index beside the game's files:
//   early-maps/<layout version>/index.json   {format, maps: {name: {block, minimap, spots, sky, colours}}}
//   early-maps/<layout version>/<hash>.gz    a block, or the minimap's levels (watch/minimap-file.mjs)
// A map without an entry, or a file that does not come, means an ordinary load.

import { RenderInterface } from "../../../renderer/ts/scene/dist/index.js";
import { sourceFetch } from "../../shared/data-sources.mjs";
import { gunzipStream } from "../data/gzip.mjs";
import { minimapLevels } from "../watch/minimap-file.mjs";

export const EARLY_FORMAT = 1;
export const EARLY_FOLDER = `early-maps/${RenderInterface.LAYOUT_VERSION}`;

const FILE = /^[0-9a-f]{64}\.gz$/;

// The entry of `name` in an index, or null: no such map, or an index this page does not read.
export function entryIn(index, name) {
  if (index?.format !== EARLY_FORMAT || !Object.hasOwn(index.maps ?? {}, name)) return null;
  const entry = index.maps[name];
  return FILE.test(entry.block) && FILE.test(entry.minimap) ? entry : null;
}

async function answered(fetchFn, url) {
  const response = await fetchFn(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response;
}

// {block: ArrayBuffer, levels, spots, sky, colours}, or null where the source has none of the map.
export async function readEarlyMap(source, name, fetchFn = sourceFetch(source)) {
  if (source?.kind !== "http") return null;
  const folder = `${source.base.replace(/\/$/, "")}/${EARLY_FOLDER}`;
  const index = await fetchFn(`${folder}/index.json`);
  const entry = index.ok ? entryIn(await index.json(), name) : null;
  if (!entry) return null;
  const unpacked = async (file) =>
    gunzipStream((await answered(fetchFn, `${folder}/${file}`)).body);
  const [block, minimap] = await Promise.all([unpacked(entry.block), unpacked(entry.minimap)]);
  const { spots, sky, colours } = entry;
  return { block: block.buffer, levels: minimapLevels(minimap), spots, sky, colours };
}
