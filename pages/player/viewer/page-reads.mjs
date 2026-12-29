// How the page reads the game's files (docs/engine-port.md, "The page's reads").

import { patiently } from "../data/patient-read.mjs";
import { gameFileReader } from "../replay/game-files.mjs";
import { previewName } from "../replay/game-previews.mjs";
import { firstFound } from "./map-files.mjs";

const MODEL_FILES_AT_ONCE = 8;

// A model of the map's own cannot be read before the map is there. The read fails for now and does not
// wait, or the map's trees and rocks would hold all of the model loader's places and the units wait
// behind them. The loader asks again once the map is stored.
function readOnceStored(viewer, mapStored) {
  let stored = false;
  mapStored.then(() => {
    stored = true;
    viewer.retryLost();
  });
  return async (path) => {
    if (!stored) throw new Error(`${path}: the map is not there yet`);
    return viewer.findAsset(path);
  };
}

// The page reads game files itself where the worker offers them: the engine would wait for
// each download on its simulation thread (game-files.mjs). The rest goes through the engine.
// `readModel`: for the model loader, whose files do not wait behind the panels' many pictures;
// `preview`: a texture's small copy, or null (game-previews.mjs); `atOnce`: how many files the
// model loader may ask for at a time (the engine answers one).
// `mapStored`: resolves once the map's whole archive is there. The engine would stop the game to wait for it.
export function pageReads(viewer, gameFiles, { mapStored = Promise.resolve() } = {}) {
  const engineRead = (path) => mapStored.then(() => viewer.findAsset(path));
  if (!gameFiles) return { read: engineRead, readModel: engineRead, stats: null, atOnce: 1 };
  const files = gameFileReader(gameFiles);
  const read = (path, options) => patiently(() => files.read(path, options));
  const previewed = new Set(); // textures whose preview is there to be drawn
  const preview = async (path) => {
    const bytes = await files.readNow(previewName(path)).catch(() => null);
    if (bytes) previewed.add(path);
    return bytes;
  };
  // The whole of such a texture is large and shows little more: the map goes before it.
  const readModel = async (path) => {
    if (previewed.has(path)) await mapStored;
    return patiently(() => files.readNow(path));
  };
  return {
    read: firstFound(read, engineRead),
    readModel: firstFound(readModel, readOnceStored(viewer, mapStored)),
    preview,
    stats: files.stats,
    atOnce: MODEL_FILES_AT_ONCE,
  };
}
