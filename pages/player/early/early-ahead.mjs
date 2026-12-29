// A setup's early map (early-map.mjs), fetched while its setup card is still open and before all else
// of it (skirmish/start-ahead.mjs), so that it is there as the start is pressed.
//   const ahead = createEarlyAhead(read);   read(setup) -> Promise of the early map, or null
//   ahead.bring(setup)   resolves once it is there, or did not come
//   ahead.take(setup)    the start's: what was brought or is on its way, else fetched now. Not kept
//                        after it, as the block and the colours are some 5 MB

import { isEarlySetup } from "./early-answers.mjs";

const keyOf = ({ game, map }) => JSON.stringify([game, map.name]);

// `read` for a start: null where a whole snapshot of the game is there (snapshot/beside.mjs), as the
// game's own map then shows about as soon. snapshotThere: the worker's word on it, a promise.
export const unlessResumed = (read, snapshotThere) => async (setup) => {
  const [there, early] = await Promise.all([snapshotThere, read(setup)]);
  return there ? null : early;
};

export function createEarlyAhead(read) {
  let kept = null; // {key, map}
  return {
    async bring(setup) {
      if (!isEarlySetup(setup)) return;
      const key = keyOf(setup);
      if (kept?.key !== key) kept = { key, map: read(setup) };
      const mine = kept;
      await mine.map.catch(() => {
        if (kept === mine) kept = null; // the start tries again
      });
    },
    take(setup) {
      const brought = kept?.key === keyOf(setup) ? kept.map : null;
      kept = null;
      return brought ?? read(setup);
    },
  };
}
