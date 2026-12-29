// A snapshot fetched while the setup card is open, after all that a load needs. The start takes it
// if all of it is there. It waits for the rest only if that is short by the pace so far, and never
// longer than WAIT_MS, so a slow link costs a start next to nothing.
//   const beside = snapshotBeside(bring, signal);   bring({signal, onRead}) -> Promise of found
//   await beside.taken()   found, or NOTHING_FOUND, and the download ends
//   beside.whole()         whether all of a usable one is there now

// found: {snapshot: {memory, state} or null, refused: there was one, but it was not usable, inputs:
// the files of a start from it}.
export const NOTHING_FOUND = { snapshot: null, refused: false };

export const WAIT_MS = 3000;

// How long the rest takes at the pace so far. share: what has come in elapsedMs, from 0 to 1.
export const restMs = (share, elapsedMs) =>
  share > 0 ? (elapsedMs * (1 - share)) / share : Number.POSITIVE_INFINITY;

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function snapshotBeside(
  bring,
  signal,
  { now = () => performance.now(), wait = pause } = {},
) {
  const control = new AbortController();
  const end = () => control.abort();
  if (signal.aborted) end();
  signal.addEventListener("abort", end, { signal: control.signal });
  const began = now();
  let share = 0;
  let found = null;
  const onRead = (read) => {
    share = read;
  };
  const coming = bring({ signal: control.signal, onRead }).then(
    (answer) => {
      found = answer;
    },
    () => {
      found = NOTHING_FOUND;
    },
  );
  const nearlyThere = () => restMs(share, now() - began) <= WAIT_MS;
  return {
    whole: () => Boolean(found?.snapshot),
    async taken() {
      if (!found && nearlyThere()) await Promise.race([coming, wait(WAIT_MS)]);
      if (!found) end();
      return found ?? NOTHING_FOUND;
    },
  };
}
