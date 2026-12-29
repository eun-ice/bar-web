// The load's progress on the start card: a thin bar, and in a few words what the load is at. The
// whole loading screen lies behind it, for a load that fails.

import { element } from "../../ui/dom.mjs";

// How much of a load each stage (replay/load-stages.mjs) takes for a first visit, from the usage
// statistics: the engine reading the game is half of it and more.
const SHARES = { fetch: 0.25, prepare: 0.05, engine: 0.05, world: 0.65, start: 0 };
const WORDS = {
  fetch: "Downloading the game",
  prepare: "Preparing the game",
  engine: "Starting the engine",
  world: "Loading the game",
  start: "Starting",
};

// stages: load-stages.mjs stagesOf. `expected`: how far the clock says it is (0..1), which moves
// the bar on inside a stage that tells no share.
export function loadProgress(stages, expected = 0) {
  const done = stages.reduce((sum, { key, fill }) => sum + (SHARES[key] ?? 0) * fill, 0);
  const active = stages.findIndex((s) => s.state === "active");
  const ends = stages.slice(0, active + 1).reduce((sum, { key }) => sum + (SHARES[key] ?? 0), 0);
  const most = active < 0 ? done : ends * 0.98; // never past the stage it is in
  return Math.max(done, Math.min(expected, most));
}

export function loadWords(snap) {
  if (snap.quiet) return snap.quiet;
  if (snap.awaited) return WORDS.fetch; // the engine has started, and waits for them
  const active = snap.stages.find((s) => s.state === "active");
  return WORDS[active?.key] ?? "Loading the game";
}

// lastMs: how long this device's last load took, or null.
export function mountLoadLine({ lastMs = null, now = () => performance.now() } = {}) {
  const started = now();
  const words = element("span", { className: "early-load-words" });
  const time = element("span", { className: "early-load-time" });
  const bar = element("div", { className: "early-load-bar" });
  const root = element("div", { className: "early-load" }, [
    element("div", { className: "early-load-text" }, [words, time]),
    bar,
  ]);
  let shown = 0;
  return {
    root,
    update(snap) {
      const spent = now() - started;
      shown = Math.max(shown, loadProgress(snap.stages, lastMs ? spent / lastMs : 0));
      bar.style.setProperty("--fill", `${Math.round(shown * 100)}%`);
      words.textContent = loadWords(snap);
      time.textContent = timeWords(spent, lastMs);
    },
  };
}

export function timeWords(spentMs, lastMs) {
  const spent = `${Math.round(spentMs / 1000)} s`;
  return spentMs < lastMs ? `${spent} of about ${Math.round(lastMs / 1000)} s` : spent;
}
