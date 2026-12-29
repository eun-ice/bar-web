// A map as the page can show it before the engine has loaded: the render interface block as the
// engine publishes it before the first frame, the map's colours and what BAR's scripts know of the
// map. tests/browser/src/make-early-maps.ts makes the files (early-list.mjs). Where there is no list
// for this game version and block layout, no entry, or a file does not come, the load is an ordinary
// one.

import { RenderInterface } from "../../../renderer/ts/scene/dist/index.js";
import { sourceFetch } from "../../shared/data-sources.mjs";
import { gunzipStream } from "../data/gzip.mjs";
import { knownPackage } from "../data/pinned-game.mjs";
import { minimapLevels } from "../watch/minimap-file.mjs";
import { EARLY_FOLDER, earlyListPath, entryIn, parseEarlyList } from "./early-list.mjs";

async function answered(fetchFn, url) {
  const response = await fetchFn(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response;
}

// setup: the skirmish's. {block: ArrayBuffer, levels, spots, sky, colours}, or null where the
// source has none of the map.
export async function readEarlyMap(source, { game, map }, fetchFn = sourceFetch(source)) {
  const md5 = knownPackage(game);
  if (source?.kind !== "http" || !md5) return null;
  const base = source.base.replace(/\/$/, "");
  const list = await fetchFn(`${base}/${earlyListPath(md5, RenderInterface.LAYOUT_VERSION)}`);
  const entry = list.ok ? entryIn(parseEarlyList(await list.text()), map.name) : null;
  if (!entry) return null;
  const unpacked = async (file) =>
    gunzipStream((await answered(fetchFn, `${base}/${EARLY_FOLDER}/${file}`)).body);
  const [block, minimap] = await Promise.all([unpacked(entry.block), unpacked(entry.minimap)]);
  const { spots, sky, colours } = entry;
  return { block: block.buffer, levels: minimapLevels(minimap), spots, sky, colours };
}
