// Takes a snapshot of a running engine (engine/light, Platform/Wasm/Snapshot.cpp): the engine ends
// its threads but one and rests, the page copies memory and files, and the engine goes on.

import { filesOf } from "./files.mjs";
import { imageParts } from "./image.mjs";

const POLL_MS = 5;
const REST_TIMEOUT_MS = 30_000;
const LOAD_TIMEOUT_MS = 600_000;

async function until(condition, what, timeoutMs) {
  const end = performance.now() + timeoutMs;
  while (!condition()) {
    if (performance.now() > end) throw new Error(`${what} took too long`);
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
}

// The workers of ended threads go only once this thread has heard of each.
async function rested(module) {
  module._recoil_snapshot_request();
  await until(
    () => module._recoil_snapshot_resting() !== 0 && module.snapshotThreads() === 1,
    "the engine's rest",
    REST_TIMEOUT_MS,
  );
}

// The locator's blockAddress (docs/snapshot.md), set once the game is loaded.
const BLOCK_ADDRESS = 8;

// The game is loaded and has run for `settleMs`, still waiting for its start.
export async function gameLoaded(module, locator, settleMs) {
  const address = new BigUint64Array(module.wasmMemory.buffer, locator + BLOCK_ADDRESS, 1);
  await until(() => Atomics.load(address, 0) !== 0n, "the game's load", LOAD_TIMEOUT_MS);
  await new Promise((resolve) => setTimeout(resolve, settleMs));
}

// description: what the game was made from (description.mjs). threads: its pool's.
export async function takeSnapshot(module, { description, threads }) {
  await rested(module);
  try {
    const memory = new Uint8Array(module.wasmMemory.buffer);
    return imageParts(memory, { ...filesOf(module.FS), description, threads });
  } finally {
    module._recoil_snapshot_continue();
  }
}
