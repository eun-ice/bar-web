// The player's side in a snapshot. BAR's faction picker changes the side until the game begins, by
// a message to the game (luarules/gadgets/game_initial_spawn.lua). So a snapshot has one side
// baked in, and a player of the other sends that message: the game is then the same, checksum for
// checksum, as one loaded with that side. Legion is another game: a game option adds it.

const BAKED = "Armada";
const COMMANDERS = { Armada: "armcom", Cortex: "corcom" };

// The setup that a snapshot of `setup` is made from.
export const bakedSetup = (setup) =>
  setup.faction in COMMANDERS ? { ...setup, faction: BAKED } : setup;

// The commander that a game from bakedSetup's snapshot has to be told, or null.
export const commanderToTell = ({ faction }) =>
  faction === BAKED ? null : (COMMANDERS[faction] ?? null);
