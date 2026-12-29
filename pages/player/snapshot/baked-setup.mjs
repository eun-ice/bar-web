// What of a player's setup a snapshot has baked in another way than the player chose it, so that all of
// them start from the same one, and what makes up for it once the game goes on.
//
// The side: BAR's faction picker changes it until the game begins, by a message to the game
// (luarules/gadgets/game_initial_spawn.lua). So a snapshot has one side baked in, and a player of the
// other sends that message: the game is then the same, checksum for checksum, as one loaded with that
// side. Legion is another game: a game option adds it.
//
// The name: the engine and the game's own rules only show it. LuaUI, which is loaded where the game goes
// on, is told the player's (barui/lua/own-name.lua), and the page has it from the setup.

import { FIXED_SETUP } from "../skirmish/setup.mjs";

const BAKED_SIDE = "Armada";
const BAKED_NAME = FIXED_SETUP.playerName;
const COMMANDERS = { Armada: "armcom", Cortex: "corcom" };

// The setup that a snapshot of `setup` is made from.
export const bakedSetup = (setup) => ({
  ...setup,
  playerName: BAKED_NAME,
  ...(setup.faction in COMMANDERS && { faction: BAKED_SIDE }),
});

// The commander that a game from bakedSetup's snapshot has to be told, or null.
export const commanderToTell = ({ faction }) =>
  faction === BAKED_SIDE ? null : (COMMANDERS[faction] ?? null);

// {name, baked}: the player's own name and the one that such a game knows, or null.
export const nameToTell = ({ playerName }) =>
  playerName === BAKED_NAME ? null : { name: playerName, baked: BAKED_NAME };
