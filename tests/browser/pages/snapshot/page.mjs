// The skirmish page's game without its renderer, to take a snapshot, to go on from one and to
// compare both with a plain load. Address:
//   mode=play     load, start the game, play `frames`
//   mode=take     load, take a snapshot (a download); with frames, start and play on
//   mode=resume   go on from the snapshot that the data host has of this game, start and play
//   frames=N      the game ends at this frame (baked into a snapshot, as are logger and seed)
//   logger=1      write each frame's checksum
//   faction, map, teams, ai, ...   the skirmish page's choices (choices.mjs)
//   name=NAME     the player's (default the one that a snapshot has)
//   seed=N        the engine's random numbers
//   settle=MS     time between the load and the start or the snapshot (default 3000)
//   manifest, wasm, workers
// Without frames, logger and seed the game is the one that the skirmish page starts, and a run
// that goes on from a snapshot ends with frame 100.

import { startOfBarConfig } from "../../../../pages/player/barui/bar-config.mjs";
import { sourceFromParams } from "../../../../pages/player/replay/source-param.mjs";
import {
  addressChoicesFrom,
  choicesFrom,
  setupOf,
} from "../../../../pages/player/skirmish/choices.mjs";
import { WASM32_MAX_UNITS } from "../../../../pages/player/skirmish/setup.mjs";
import { barDefaults, workerRequest } from "../../../../pages/player/skirmish/worker-request.mjs";
import { firstMapFiles } from "../../../../pages/player/viewer/map-texture.mjs";
import { WASM32, WASM64 } from "../../../../pages/ui/engine-support.mjs";
import {
  AssetChannel,
  CommandChannel,
  InterfaceReader,
  locate,
} from "../../../../renderer/ts/scene/dist/index.js";

const LOG_TAIL = 400;
const NOTHING_KEPT = { getItem: () => null };
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function optionsFrom(params) {
  const number = (name, fallback) => Number(params.get(name) ?? fallback);
  return {
    mode: params.get("mode") ?? "play",
    arch: params.get("wasm") === "64" ? WASM64 : WASM32,
    frames: number("frames", 0),
    choices: choicesFrom(params, NOTHING_KEPT),
    address: addressChoicesFrom(params),
    logger: params.get("logger") === "1",
    settle: number("settle", 3000),
    workers: number("workers", 4),
    seed: number("seed", 0),
    name: params.get("name"),
    manifest: new URL(params.get("manifest") ?? "/manifest-barb.json", location.href).href,
    source: sourceFromParams(params),
  };
}

async function requestOf(options) {
  const start = startOfBarConfig(undefined, undefined, await barDefaults());
  const limits = options.arch === WASM32 ? { maxUnits: WASM32_MAX_UNITS } : {};
  const seed = options.seed ? { seed: options.seed } : {};
  const chosen = setupOf(options.choices, Math.random, { address: options.address });
  const named = options.name ? { playerName: options.name } : {};
  const setup = { ...chosen, ...limits, ...seed, ...named };
  const { manifest, arch, source, workers } = options;
  const request = workerRequest(
    manifest,
    { autoReady: false, workers },
    { setup, source, arch },
    start,
  );
  return {
    ...request,
    ...(options.logger ? { uiOptions: { ...request.uiOptions, logger: true } } : {}),
    ...(options.frames ? { frames: options.frames } : {}),
    ...(options.mode === "take" ? { takeSnapshot: { settleMs: options.settle } } : {}),
    snapshots: options.mode === "resume",
  };
}

async function openedInterface({ memory, renderInterface }) {
  for (;;) {
    const found = locate(memory.buffer, renderInterface);
    const reader = found && new InterfaceReader(memory.buffer, found.block, memory);
    if (reader?.running) return { reader, commands: found.commands };
    await wait(5);
  }
}

// What the skirmish page's renderer reads before it shows the map: the snapshot carries it.
async function readFirst(engine, port) {
  const { reader } = await openedInterface(engine);
  const assets = new AssetChannel(reader);
  for (const path of firstMapFiles(reader.mapInfo().fileName)) await assets.fetch(path);
  port.postMessage({ read: true });
}

function download(blob) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "engine.snap";
  link.click();
}

export async function run(params) {
  const options = optionsFrom(params);
  const began = performance.now();
  const steps = {};
  const step = (name) => {
    steps[name] ??= Math.round(performance.now() - began);
    document.getElementById("status").textContent = JSON.stringify(steps, null, 1);
  };
  const log = [];
  const worker = new Worker(
    new URL("../../../../pages/player/replay/sim-worker.mjs", import.meta.url),
    { type: "module", name: "sim" },
  );
  let snapshotKept;
  const kept = new Promise((resolve) => {
    snapshotKept = resolve;
  });

  async function start(engine) {
    const { reader, commands } = await openedInterface(engine);
    step("interface");
    if (options.mode === "take") await kept;
    if (options.mode === "play") await wait(options.settle);
    step("start-asked");
    new CommandChannel(engine.memory.buffer, commands).action(["forcestart"]);
    while (reader.publishCount < 2) await wait(5);
    step("first-frames");
    while (reader.publishCount < 100) await wait(5);
    step("frame-100");
  }

  let engine;
  const done = new Promise((resolve) => {
    worker.onerror = (event) => resolve({ error: `worker: ${event.message}` });
    worker.onmessage = ({ data }) => {
      if (data.log) {
        log.push(...data.log);
        for (const line of data.log) console.info(line);
      }
      if (data.note) console.info(`[note] ${data.note}`);
      if (data.waitingFor) console.info(`[waiting] ${data.waitingFor}`);
      if (data.phase) step(data.phase);
      if (data.mark) step(data.mark);
      if (data.engine) engine = data.engine;
      if (data.readFirst)
        readFirst(engine, data.readFirst).catch((error) => resolve({ error: String(error) }));
      if (data.engine)
        start(data.engine).then(
          () => options.frames || resolve({ played: true }),
          (error) => resolve({ error: String(error) }),
        );
      if (data.snapshot) {
        step("snapshot");
        download(data.snapshot);
        if (options.frames) snapshotKept();
        else resolve({ taken: data.snapshot.size });
      }
      if (data.done) resolve(data.done);
      if (data.error) resolve({ error: data.error });
    };
  });
  worker.postMessage(await requestOf(options));
  const result = await done;
  return { ...result, steps, log: log.slice(-LOG_TAIL) };
}
