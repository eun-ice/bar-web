// The simulation worker's side of the fallback's helper (fallback-worker.mjs), which serves the
// background files, the engine's blocking lookups and the page's game file reads (game-files.mjs).
//   const helper = openHelper({source, limits, memory}, {post, makeWorker});
//   helper.bring(packs, when)   the packs that the engine reads first (first-packs.mjs), once the
//                           Promise `when` is settled; the engine may ask for their files before. Their downloads are told through `post` until the page has a port for them
//   helper.whole            once those are stored; rejects when one failed, which serve() tries again
//   await helper.serve({background, later, resumed, gameFiles, known, onArrived}) -> what a run asks
//                           onArrived(path): a file that is stored from then on, or could not be fetched
//   helper.failed()         whether its program did not load;  helper.close() ends it and its downloads

import { poolPath } from "../data/rapid.mjs";
import { helperSummary } from "./helper-summary.mjs";
import { LoadError } from "./load-error.mjs";
import { memberPart } from "./pack-store.mjs";
import { sturdyWorker } from "./sturdy-worker.mjs";
import { createCaller, createShared } from "./sync-bridge.mjs";

const STOP_MS = 5000;

const makeHelper = () =>
  sturdyWorker(
    () =>
      new Worker(new URL("./fallback-worker.mjs", import.meta.url), {
        type: "module",
        name: "fallback",
      }),
  );

// A worker whose program did not come says so without a message.
const helperFailure = (message) =>
  new LoadError(`the download's helper did not start: ${message || "its program did not load"}`, {
    step: "fallback",
    reason: "network",
  });

function settledLater() {
  const later = {};
  later.promise = new Promise((resolve, reject) => Object.assign(later, { resolve, reject }));
  later.promise.catch(() => {}); // told where it is waited for
  return later;
}

// The files the helper has stored, by path, as the engine's mounts take them.
function storedFiles() {
  const files = new Map();
  return {
    of: (path) => files.get(path) ?? null,
    keep: (path, file) => files.set(path, file),
    keepPack({ bundle }, pack) {
      for (const [md5, offset, length] of bundle.members)
        files.set(poolPath(md5), memberPart(pack, bundle.sha256, { offset, length }));
    },
  };
}

export function openHelper(
  { source, limits, memory },
  { post = postMessage, makeWorker = makeHelper } = {},
) {
  const worker = makeWorker();
  const { kind, base, fallbacks } = source;
  const content = { kind, base, ...(fallbacks ? { fallbacks } : {}) };
  worker.postMessage({ open: { source: content, limits, memory } });

  const stored = storedFiles();
  const [ready, whole, stopped] = [settledLater(), settledLater(), settledLater()];
  const first = new Map(); // path -> the pack under way
  let failed = false;
  let arrived = () => {};

  const receive = {
    stored(files) {
      for (const { path, file } of files) {
        stored.keep(path, file);
        arrived(path);
      }
    },
    pack({ path, file }) {
      stored.keepPack(first.get(path), file);
      first.delete(path);
      if (first.size === 0) whole.resolve();
    },
    late: (path) => whole.reject(new Error(`${path} did not come`)),
    failed: (path) => arrived(path),
    ready: () => ready.resolve(),
    stopped: (summary) => stopped.resolve(summary),
    note: (line) => post({ note: line }),
    news: (message) => post(message),
  };
  worker.onmessage = ({ data }) => {
    for (const [kind, value] of Object.entries(data)) receive[kind]?.(value);
  };
  worker.onerror = ({ message }) => {
    failed = true;
    for (const waiting of [ready, whole]) waiting.reject(helperFailure(message)); // nothing once it is ready
  };

  return {
    whole: whole.promise,
    failed: () => failed,
    close: () => worker.terminate(),
    bring(packs, when) {
      for (const pack of packs) first.set(pack.path, pack);
      worker.postMessage({ first: packs });
      const go = () => worker.postMessage({ go: true });
      when.then(go, go);
    },
    async serve({ onArrived, gameFiles, ...plan }) {
      arrived = onArrived;
      const shared = createShared();
      const { port1, port2 } = new MessageChannel();
      const news = new MessageChannel();
      post({ news: news.port1 }, [news.port1]);
      worker.postMessage(
        {
          serve: {
            ...plan,
            shared,
            gameFiles: { port: port1, index: gameFiles },
            news: news.port2,
          },
        },
        [port1, news.port2],
      );
      await ready.promise;
      return {
        pagePort: port2,
        call: createCaller(shared, (entry) => worker.postMessage(entry)),
        stored: (entry) => stored.of(entry.path),
        begin: () => worker.postMessage({ begin: true }), // the background of a resumed game
        tidy: () => worker.postMessage({ tidy: true }),
        stop: () => helperSummary(worker, stopped.promise, STOP_MS),
      };
    },
  };
}
