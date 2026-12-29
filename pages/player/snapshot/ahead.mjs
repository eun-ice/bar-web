// The snapshot that a start goes on from, fetched from the setup card on, before all that only a load
// needs. A start that is pressed before it is whole waits for it, and loads only if the rest takes too
// long: what is still to come of the snapshot and of the engine's program, at the pace of all downloads
// together.
//   const ahead = snapshotAhead(bring, signal, {others});
//                             bring({signal, onRead(came, all)}) -> Promise of found, in bytes
//                             others: {came(): the bytes that came for other files so far, program():
//                             those of the engine's program while it is on its way, else 0}
//   await ahead.taken()       found, for the start. Else NOTHING_FOUND, and the download ends
//   ahead.settled             a promise of found: it has come, or there is none to come
//   ahead.whole()             whether all of a usable one is there now

// found: {snapshot: {memory, state} or null, refused: there was one, but it was not usable, inputs:
// the files of a start from it, lost: why the game loads though the host has snapshots}.
export const NOTHING_FOUND = { snapshot: null, refused: false };
// lost: "too-far" or "gave-up" for one still on its way as the start loads after all, "none-fits" where
// the host has them of other games only.
export const lostTo = (lost) => ({ ...NOTHING_FOUND, lost });

// A load downloads some 6 MB less, but keeps a slow computer busy for 20 s more: up to this rest, from
// about 3 Mbit/s on, the snapshot is there first.
export const LIMIT_MS = 40_000;
export const JUDGE_MS = 1000; // a pace is known after this
// A start that waits goes by the pace of so many times JUDGE_MS: a gap of a second or two is no reason to
// give up.
export const RECENT_TURNS = 5;
export const ANSWER_MS = 5000; // the first byte comes within this

const NO_OTHERS = { came: () => 0, program: () => 0 };

// How long `left` takes at the pace that brought `took` in elapsedMs.
export function restMs(left, took, elapsedMs) {
  if (left === 0) return 0;
  return took > 0 ? (left * elapsedMs) / took : Number.POSITIVE_INFINITY;
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function settledLater() {
  const later = {};
  later.promise = new Promise((resolve) => {
    later.resolve = resolve;
  });
  return later;
}

// What the snapshot's download tells of the pace, from its first byte on. The browser does not tell how
// much of the program has come: it is taken to come as fast as the snapshot.
function paceOf(others, { now, wait }) {
  const { promise: answered, resolve: answer } = settledLater();
  let read = null;
  let programCame = 0;
  let first = null;
  // What has come of all downloads, and what is left to come.
  const look = () => {
    const program = others.program();
    if (program > 0) programCame = Math.min(program, read.came);
    return {
      came: read.came + others.came() + programCame,
      left: read.all - read.came + Math.max(0, program - programCame),
    };
  };
  const elapsed = () => now() - first.at;
  return {
    onRead(came, all) {
      read = { came, all };
      first ??= { at: now(), ...look() };
      answer();
    },
    look,
    // How long the rest takes, once that can be told.
    async restMs() {
      await Promise.race([answered, wait(ANSWER_MS)]);
      if (!first) return Number.POSITIVE_INFINITY;
      if (elapsed() < JUDGE_MS) await wait(JUDGE_MS - elapsed());
      const { came, left } = look();
      return restMs(left, came - first.came, elapsed());
    },
  };
}

export function snapshotAhead(
  bring,
  signal,
  { others = NO_OTHERS, now = () => performance.now(), wait = pause, tell = () => {} } = {},
) {
  const control = new AbortController();
  const end = () => control.abort();
  if (signal.aborted) end();
  signal.addEventListener("abort", end, { signal: control.signal });
  const pace = paceOf(others, { now, wait });
  let found = null;
  const settled = bring({ signal: control.signal, onRead: pace.onRead })
    .catch(() => NOTHING_FOUND)
    .then((answer) => {
      found = answer;
      return found;
    });
  const isFar = async () => {
    const rest = await Promise.race([pace.restMs(), settled]);
    if (found) return false;
    tell(rest);
    return rest > LIMIT_MS;
  };
  // Judged again every JUDGE_MS by the pace of the last turns. Turns are counted, not the clock: a page in
  // the background sleeps, and reads what came meanwhile only once it is awake.
  const growsFar = async () => {
    const looks = [pace.look()];
    while (!found) {
      await wait(JUDGE_MS);
      const { came, left } = pace.look();
      looks.push({ came, left });
      if (looks.length <= RECENT_TURNS) continue;
      if (restMs(left, came - looks.shift().came, RECENT_TURNS * JUDGE_MS) > LIMIT_MS) return;
    }
  };
  const giveUp = (lost) => {
    end();
    return lostTo(lost);
  };
  return {
    settled,
    whole: () => Boolean(found?.snapshot),
    async taken() {
      if (!found && (await isFar())) return giveUp("too-far");
      if (!found) await Promise.race([settled, growsFar()]);
      return found ?? giveUp("gave-up");
    },
  };
}
