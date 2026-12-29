// The lists of early maps (early-map.mjs) beside the game's files on the data host:
//   early-maps/<package md5>-<layout version>.json
//       {format, maps: {name: {block, minimap, spots, sky, colours}}}
//   early-maps/<sha256>.gz   a block, or the minimap's levels (watch/minimap-file.mjs)
// A list is named by all that its files depend on besides the map: the game version and the layout
// of the render interface block. So a page never meets a set made for another. Without its lists the
// data host has the early maps switched off (bar-main's ops undo-early-maps).

export const EARLY_FORMAT = "bar-early-maps-1";
export const EARLY_FOLDER = "early-maps";

export const earlyListPath = (packageMd5, layout) => `${EARLY_FOLDER}/${packageMd5}-${layout}.json`;

const FILE = /^[0-9a-f]{64}\.gz$/;
const isEntry = (entry) => FILE.test(entry?.block) && FILE.test(entry?.minimap);

// {format, maps}, or null for text that is no such list.
export function parseEarlyList(text) {
  try {
    const { format, maps } = JSON.parse(text);
    return format === EARLY_FORMAT && Object.values(maps).every(isEntry) ? { format, maps } : null;
  } catch {
    return null;
  }
}

export const entryIn = (list, map) =>
  list && Object.hasOwn(list.maps, map) ? list.maps[map] : null;
