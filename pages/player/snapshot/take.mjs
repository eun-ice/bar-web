// Takes a snapshot of a running engine (engine/light, Platform/Wasm/Snapshot.cpp): the engine ends
// its threads but one and rests, the page copies memory and files, and the engine goes on.

import { filesOf } from "./files.mjs";
import { copyMemory, imageParts } from "./image.mjs";
import { recordPieces } from "./pieces.mjs";
import { gameGoesOn } from "./resume.mjs";
import { until } from "./until.mjs";

const REST_TIMEOUT_MS = 30_000;
const LOAD_TIMEOUT_MS = 600_000;

// Before the engine's main(): the load leaves out what differs from player to player.
export const planSnapshot = (module) => module._recoil_snapshot_plan();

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

// The engine's state while it rests, and a recording of its reads from where it goes on.
function copyAtRest(module, { folder, blockSize }) {
  try {
    const memory = copyMemory(new Uint8Array(module.wasmMemory.buffer));
    const files = filesOf(module.FS);
    return { memory, files, endReads: recordPieces(module, folder, blockSize) };
  } finally {
    module._recoil_snapshot_continue();
  }
}

// description: what the game was made from (description.mjs). threads: its pool's. content:
// {folder, blockSize}, the mount whose reads the snapshot carries (pieces.mjs). readFirst():
// resolves once the page has read what the renderer reads before it shows the map.
export async function takeSnapshot(module, { description, threads }, content, readFirst) {
  await rested(module);
  const { memory, files, endReads } = copyAtRest(module, content);
  await gameGoesOn(module);
  await readFirst();
  return imageParts(memory, { ...files, description, threads, pieces: endReads() });
}
