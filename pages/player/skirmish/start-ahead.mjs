// While a visitor has the setup card open, what the chosen setup needs until its map shows is fetched
// by the simulation worker that then runs the game (replay/sim-worker.mjs `ahead`), so that pressing
// start waits for less. It begins once the page, the card and its map's picture are there, SETTLE_MS
// after the last change. Only for the first map (data/pinned-map.mjs), of which a start needs some parts:
// any other is needed whole, up to 138 MB, too much for somebody who may only be looking. Choosing one
// ends what is on its way.
//   const ahead = createStartAhead(request, options);   request: {manifest, arch, source, origins}
//                                   options.first(setup): what is fetched before all else, a promise
//   ahead.choose(setup, pictured)   the card's choice now, a promise, and when it is drawn
//   ahead.take()                    the worker, for the start, or null where nothing was begun

import { pinnedMap } from "../data/pinned-map.mjs";

export const SETTLE_MS = 500;

export const makeSimWorker = () =>
  new Worker(new URL("../replay/sim-worker.mjs", import.meta.url), { type: "module", name: "sim" });

// Below this the card's own pictures need all of the link.
const TOO_SLOW = new Set(["slow-2g", "2g"]);

// Not where data is to be saved or is likely paid for (only Chrome on a phone tells a cellular link),
// nor before a phone's owner has agreed to the download (viewer/download-ask.mjs). A 3g-like link is
// where waiting costs most, and who leaves the card early has got little over it. A browser that
// tells nothing of its link (Safari, Firefox) counts as fine.
export function mayFetchAhead({ connection, asksFirst = false }) {
  if (asksFirst || connection?.saveData || connection?.type === "cellular") return false;
  return !TOO_SLOW.has(connection?.effectiveType);
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function pageLoaded() {
  if (document.readyState === "complete") return Promise.resolve();
  return new Promise((resolve) => addEventListener("load", resolve, { once: true }));
}

// A tab opened behind another shows its card to nobody yet.
function pageSeen() {
  if (!document.hidden) return Promise.resolve();
  return new Promise((resolve) => {
    document.addEventListener("visibilitychange", resolve, { once: true });
  });
}

export function createStartAhead(
  request,
  {
    makeWorker = makeSimWorker,
    pageReady = Promise.all([pageLoaded(), pageSeen()]),
    settle = () => wait(SETTLE_MS),
    first = async () => {},
  } = {},
) {
  let worker = null;
  let latest = null; // the last choice
  const begin = (setup) => {
    worker ??= makeWorker();
    worker.onerror = (event) => {
      event.preventDefault(); // the start tells of its own
      worker = null;
    };
    worker.postMessage({ ...request, setup, ahead: true });
  };
  const choose = async (setup, pictured) => {
    const choice = {};
    latest = choice;
    const [chosen] = await Promise.all([setup, pictured, pageReady, settle()]);
    if (latest !== choice) return;
    if (!pinnedMap(chosen.map)) return worker?.postMessage({ endAhead: true });
    await first(chosen);
    if (latest === choice) begin(chosen);
  };
  return {
    choose: (setup, pictured) => choose(setup, pictured).catch(() => {}),
    take() {
      latest = null;
      return worker;
    },
  };
}
