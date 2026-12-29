// The simulation worker, for the pages that run a game in it. Its own modules must not import this. The
// address is good from any folder beside this one: the site has this module in the bundles of those.

import { sturdyWorker } from "./sturdy-worker.mjs";

export const makeSimWorker = () =>
  sturdyWorker(
    () =>
      new Worker(new URL("../replay/sim-worker.mjs", import.meta.url), {
        type: "module",
        name: "sim",
      }),
  );
