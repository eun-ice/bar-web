// The pictures that a skirmish's page draws with from its start on. No pack has them (data/bundles.mjs),
// so the page fetches each by itself, and the question before a phone's download counts them: the
// ground's atlases, the textures of the sides that play, with their previews, and what the player's
// commander can build.
//   await startPictures(source, setup, {sdpFiles, copies}) -> their entries; the host tells their sizes
//     copies: replay-content.mjs copyEntries

import { DECAL_ATLAS, DECAL_NORMALS, PLATE_ATLAS } from "../../../renderer/ts/scene/dist/index.js";
import { poolContent } from "../data/gzip.mjs";
import { previewEntries, previewName } from "../replay/game-previews.mjs";
import { poolEntries } from "../replay/replay-content.mjs";

const GROUND = [DECAL_ATLAS, DECAL_NORMALS, PLATE_ATLAS];

// What the names of a side's files begin with.
const PREFIXES = { Armada: "arm", Cortex: "cor", Legion: "leg" };

const prefixesOf = ({ faction, ais = [], friends = [] }) =>
  [...new Set([faction, ...[...ais, ...friends].map((player) => player.faction)])]
    .map((side) => PREFIXES[side])
    .filter(Boolean);

const texturesOf = (prefix) => ["color", "other"].map((k) => `unittextures/${prefix}_${k}.dds`);

// The units that a unit's definition, a Lua file of the game, names as what it builds.
export function buildOptions(lua) {
  const list = /\bbuildoptions\s*=\s*\{([^}]*)\}/i.exec(lua)?.[1] ?? "";
  return [...list.matchAll(/"([^"]+)"/g)].map(([, unit]) => unit.toLowerCase());
}

const sizeAsked = ({ estimate: _rough, ...entry }) => ({ ...entry, askSize: true });

async function commandersOptions(source, sdpFiles, prefix) {
  const file = sdpFiles.find(({ name }) => name.toLowerCase().endsWith(`/${prefix}com.lua`));
  if (!file) return [];
  const [packed] = await source.files(poolEntries([file]));
  return buildOptions(new TextDecoder().decode(await poolContent(packed)));
}

export async function startPictures(source, setup, { sdpFiles, copies }) {
  const prefixes = prefixesOf(setup);
  const textures = prefixes.flatMap(texturesOf);
  const units = await commandersOptions(source, sdpFiles, PREFIXES[setup.faction]);
  const names = new Set([...GROUND, ...textures, ...units.map((u) => `unitpics/${u}.dds`)]);
  const files = sdpFiles.filter(({ name }) => names.has(name.toLowerCase()));
  const previews = previewEntries(sdpFiles);
  return [
    ...poolEntries(files).map((entry) => copies.get(entry.md5) ?? entry),
    ...textures.map((name) => previews.get(previewName(name))).filter(Boolean),
  ].map(sizeAsked);
}
