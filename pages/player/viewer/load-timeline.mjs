// How long each part of a game's load took, from the run's phases ({phase, atMs} on the page's
// clock): the stretch from one milestone to the next one present. A milestone that never came
// leaves its stretch out, and its time counts in the next stretch that is there.

// [field, the phases of which the first to come ends its stretch]: in the order a load goes through
// them. Where the player places a start, the map shows before the game's first frame, which waits for
// the player.
const MILESTONES = [
  ["files", "load-engine"], // the files: looked up, checked against the stored ones, downloaded
  ["program", "prepared"], // the engine's script and program fetched, compiled and started
  ["boot", "engine-archive"], // the engine's own start until it opens the game's archives
  ["archive", "engine-map"], // the archives checked
  ["map", "engine-game"], // the map loaded
  ["game", "start", "shown"], // the game loaded, until its first frame or the map shows
  ["shown", "shown"], // from a first frame until the map shows
  ["ready", "first-picture"], // until a frame after the start is drawn: placing included
];

// A wall-clock time (a worker's timeOrigin + now) on this page's clock.
export const pageMs = (wallMs, origin = performance.timeOrigin) => Math.round(wallMs - origin);

// Adds {phase, atMs} to `phases` unless it is there already. Whether it was added.
export function markOnce(phases, phase, atMs = performance.now()) {
  if (phases.some((p) => p.phase === phase)) return false;
  phases.push({ phase, atMs: Math.round(atMs) });
  return true;
}

const firstAt = (phases, names) => {
  const times = phases.filter((p) => names.includes(p.phase)).map((p) => p.atMs);
  return times.length > 0 ? Math.min(...times) : undefined;
};

// How a game started from a snapshot (snapshot/find.mjs): "used", "refused" where it was found but
// not usable and the load took its place, undefined where there was none.
export function snapshotUse(phases) {
  if (phases.some((p) => p.phase === "snapshot-read")) return "used";
  return phases.some((p) => p.phase === "snapshot-refused") ? "refused" : undefined;
}

// {files_ms, program_ms, ...}: each stretch's milliseconds, from the first phase on.
export function loadTimeline(phases) {
  let from = phases.length > 0 ? Math.min(...phases.map((p) => p.atMs)) : undefined;
  const spans = {};
  for (const [field, ...ends] of MILESTONES) {
    const at = firstAt(phases, ends);
    if (at === undefined || from === undefined) continue;
    spans[`${field}_ms`] = Math.max(0, Math.round(at - from));
    from = at;
  }
  return spans;
}
