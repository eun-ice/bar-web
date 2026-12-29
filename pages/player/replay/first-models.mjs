// The files of what a skirmish shows first, by name and in their order: each side's commander, the
// small previews of its textures, and what the player's commander is likely to build first. They come
// before the map's archive. Asked for once the units are there, each would wait behind the
// megabytes of the map that the host has sent on their way by then.

import { previewName } from "./game-previews.mjs";
import { prefixesOf, prefixOf, texturesOf } from "./sides.mjs";

const COMMANDER = "com";
const BUILT = [
  "mex",
  "win",
  "solar",
  "lab",
  "vp",
  "ap",
  "rad",
  "llt",
  "rl",
  "makr",
  "estor",
  "mstor",
];

const modelOf = (unit) => `objects3d/units/${unit}.s3o`;

// None for a game that tells no sides. A name that a side has not got is no harm.
export function firstModels(setup) {
  const sides = prefixesOf(setup);
  const own = prefixOf(setup.faction);
  return [
    ...sides.map((side) => modelOf(`${side}${COMMANDER}`)),
    ...sides.flatMap(texturesOf).map(previewName),
    ...(own ? BUILT.map((unit) => modelOf(`${own}${unit}`)) : []),
  ];
}
