// A snapshot fetched while the setup card is open, after all that a load needs. The start takes it
// only if all of it is there, so a slow link never makes a start wait for it.
//   const beside = snapshotBeside(bring, signal);   bring(signal) -> Promise of found
//   beside.taken()   what is there now: found, or NOTHING_FOUND, and the download ends

// found: {snapshot: {memory, state} or null, refused: there was one, but it was not usable, inputs:
// the files of a start from it}.
export const NOTHING_FOUND = { snapshot: null, refused: false };

export function snapshotBeside(bring, signal) {
  const control = new AbortController();
  const end = () => control.abort();
  if (signal.aborted) end();
  signal.addEventListener("abort", end, { signal: control.signal });
  let found = null;
  bring(control.signal).then(
    (answer) => {
      found = answer;
    },
    () => {},
  );
  return {
    taken() {
      if (!found) end();
      return found ?? NOTHING_FOUND;
    },
  };
}
