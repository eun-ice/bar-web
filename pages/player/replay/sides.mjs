// What the names of a side's files in the game begin with, and the textures of its units.

const PREFIXES = { Armada: "arm", Cortex: "cor", Legion: "leg" };

export const prefixOf = (faction) => PREFIXES[faction];

// Of a setup's sides, each once, the player's first. None for a replay, whose sides it does not tell.
export const prefixesOf = ({ faction, ais = [], friends = [] }) =>
  [...new Set([faction, ...[...ais, ...friends].map((player) => player.faction)])]
    .map(prefixOf)
    .filter(Boolean);

export const texturesOf = (prefix) =>
  ["color", "other"].map((kind) => `unittextures/${prefix}_${kind}.dds`);
