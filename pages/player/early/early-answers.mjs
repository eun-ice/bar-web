// Stands in for LuaUI's data source (skirmish/widgets/luaui-data-source.mjs) while the engine
// loads: it answers "startboxes", "place <x> <z>" and "ready" from the setup, and keeps what the
// player chose for the engine (hand-over.mjs).

import { arrangementOf, boundsOf } from "../skirmish/map-startboxes.mjs";
import { PLAYER_ALLY_TEAM, PLAYER_TEAM } from "../skirmish/setup.mjs";

const SPAN = 200; // map-startboxes.mjs: the boxes' coordinates over the map
const ALLY_TEAMS = 2;

// One player against one AI: the setup whose teams' colours the early map's file knows.
export const isEarlySetup = (setup) =>
  Boolean(setup) &&
  !setup.scenario &&
  !setup.playerAi &&
  !setup.friends &&
  setup.ais?.length === 1 &&
  setup.ais[0].allyTeam === 1 &&
  arrangementOf(setup.map.name, ALLY_TEAMS) !== null;

function boxIn(box, allyTeam, map, colours) {
  const [xmin, zmin, xmax, zmax] = boundsOf(box);
  return {
    allyTeam,
    color: colours[allyTeam],
    xmin: (xmin / SPAN) * map.width,
    zmin: (zmin / SPAN) * map.height,
    xmax: (xmax / SPAN) * map.width,
    zmax: (zmax / SPAN) * map.height,
  };
}

// map: {width, height} in elmos; colours: a colour ([r, g, b], 0..1) by ally team.
export function createEarlyAnswers(setup, map, colours) {
  const { boxes } = arrangementOf(setup.map.name, ALLY_TEAMS);
  const choice = { place: null, ready: false };
  const own = { team: PLAYER_TEAM, allyTeam: PLAYER_ALLY_TEAM };
  const startboxes = () => ({
    placing: true,
    loading: true,
    ready: choice.ready,
    ...own,
    boxes: boxes.map((box, allyTeam) => boxIn(box, allyTeam, map, colours)),
    starts: choice.place
      ? [{ ...own, x: choice.place[0], z: choice.place[1], color: colours[PLAYER_ALLY_TEAM] }]
      : [],
  });
  const requests = {
    startboxes,
    place(x, z) {
      choice.place = [Number(x), Number(z)];
      return { ok: true };
    },
    ready() {
      choice.ready = true;
      return { ok: true, placed: choice.place !== null };
    },
  };
  return {
    choice: () => ({ ...choice }),
    async query(text) {
      const [name, ...words] = text.split(" ");
      if (!Object.hasOwn(requests, name)) throw new Error(`${name}: not while the game loads`);
      return requests[name](...words);
    },
  };
}
