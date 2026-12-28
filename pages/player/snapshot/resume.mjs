// Starts an engine from a snapshot (take.mjs) in place of a load.

import { WASM64 } from "../../ui/engine-support.mjs";
import { openStreams, putFiles } from "./files.mjs";
import { readImage } from "./image.mjs";
import { until } from "./until.mjs";

const UI_TIMEOUT_MS = 60_000;
const PAGE_BYTES = 65536;
const MAXIMUM_BYTES = { wasm32: 4 * 2 ** 30, wasm64: 16 * 2 ** 30 };

// As the engine declares its memory, with the snapshot's size.
export function snapshotMemory(memoryBytes, arch, Memory = globalThis.WebAssembly.Memory) {
  const wide = arch === WASM64;
  const pages = (bytes) => (wide ? BigInt(bytes / PAGE_BYTES) : bytes / PAGE_BYTES);
  return new Memory({
    initial: pages(memoryBytes),
    maximum: pages(MAXIMUM_BYTES[arch]),
    shared: true,
    ...(wide ? { address: "i64" } : {}),
  });
}

// {memory, state} from an image's stream.
export async function readSnapshot(stream, arch, onRead) {
  let memory;
  const makeMemory = ({ memoryBytes }) => {
    memory = snapshotMemory(memoryBytes, arch);
    return new Uint8Array(memory.buffer);
  };
  const state = await readImage(stream, makeMemory, onRead);
  return { memory, state };
}

export async function fetchSnapshot(url, arch, { fetchFn = fetch, onRead } = {}) {
  const response = await fetchFn(url);
  if (!response.ok) throw new Error(`the snapshot ${url}: ${response.status}`);
  return readSnapshot(response.body, arch, onRead);
}

// The Emscripten settings of such a start.
export const snapshotConfig = ({ memory }) => ({ wasmMemory: memory, noInitialRun: true });

// In the module's preRun, after the read-only mounts.
export function resumeFrom({ state }, module, threads) {
  putFiles(module.FS, state);
  module.resumeSnapshot(threads, () => openStreams(module.FS, state.streams));
}

// The game's LuaUI is loaded before the game runs on.
export const gameGoesOn = (module) =>
  until(() => module._recoil_snapshot_running() !== 0, "the game's LuaUI", UI_TIMEOUT_MS);
