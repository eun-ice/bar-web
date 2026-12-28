// The early map (early-start.mjs) in a skirmish's load: begun beside the engine, it takes the
// loading screen's place while it shows, tells the load on its card, and gives way to the game.
// Where there is none, or it does not come in time, the load goes on as it always did.

import { markOnce } from "../viewer/load-timeline.mjs";
import { nextFrame, until } from "../viewer/waits.mjs";
import { readEarlyMap } from "./early-map.mjs";
import { startEarly } from "./early-start.mjs";
import { givePlace } from "./hand-over.mjs";

const CAMERA = ["yaw", "pitch", "distance"];

export function copyCamera(from, to) {
  to.camera.target.set(from.camera.target);
  for (const key of CAMERA) to.camera[key] = from.camera[key];
  to.cameraMoved();
}

const samePlace = (a, b) => a === b || (a?.[0] === b?.[0] && a?.[1] === b?.[1]);

async function drawnTwice(viewer) {
  const drawn = viewer.framesDrawn;
  await until(() => viewer.framesDrawn >= drawn + 2);
}

// Gives the engine the place chosen, again if the player has moved it meanwhile.
async function placeGiven(early, query) {
  for (;;) {
    const { place } = early.choice();
    const given = await givePlace(query, place);
    if (!given || samePlace(place, early.choice().place)) return given;
  }
}

// game: {source, setup, rendering, quality, lastMs}; loadScreen: ui/load-screen.mjs; phases: the
// run's; onShown, onHandedOver({placed, ready, taken}): for the usage statistics. `read` and `start`
// are replaced by tests.
export function beginEarly(
  game,
  {
    loadScreen,
    phases,
    onShown = () => {},
    onHandedOver = () => {},
    read = readEarlyMap,
    start = startEarly,
    parent = document.body,
  },
) {
  let shown = null; // startEarly's, while the layer shows
  let over = false;
  const stop = () => {
    over = true;
    shown?.stop();
    shown = null;
    loadScreen.hide(false);
  };
  const begun = (async () => {
    const early = await read(game.source, game.setup);
    if (!early || over) return;
    const layer = await start(parent, { ...game, early, onLost: stop });
    if (over) return layer.stop();
    shown = layer;
    loadScreen.hide(true);
    markOnce(phases, "early-map");
    onShown();
  })().catch((e) => console.warn(`[early] the map was not shown early: ${e?.message ?? e}`));

  return {
    begun,
    get layer() {
      return shown;
    },
    stop,
    // The load's news go to the card; one that failed is told on the loading screen.
    update(snap) {
      if (snap.error) return stop();
      shown?.showLoad(snap);
    },
    // From now on it is too late to show the map early. Whether it shows.
    settle() {
      over = true;
      return shown !== null;
    },
    // viewer: the game's, which draws by now; query: LuaUI's answers; cardShown: whether the
    // game's own start card is there.
    async handOver({ viewer, query, cardShown }) {
      const layer = shown;
      if (!layer) return;
      const [given] = await Promise.all([placeGiven(layer, query), until(cardShown)]);
      while (layer.pressed()) await nextFrame();
      copyCamera(layer.viewer, viewer);
      await drawnTwice(viewer);
      const taken = given && (await placeGiven(layer, query));
      const { place, ready } = layer.choice();
      if (taken && ready) await query("ready");
      shown = null;
      layer.leave();
      markOnce(phases, "handed-over");
      onHandedOver({ placed: place !== null, ready, taken });
    },
  };
}

// The loading screen, with its news told to the early map too.
export function withEarly(loadScreen, early) {
  return {
    ...loadScreen,
    update(snap, history) {
      loadScreen.update(snap, history);
      early.update(snap);
    },
  };
}
