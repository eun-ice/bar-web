// What a snapshot was made from, and whether that is the game about to start. Everything that is
// baked into the engine's memory comes from what the page hands to the engine before its main(),
// so the description is made from exactly that, whole: a new input changes it by itself. The same
// function describes a snapshot when it is taken and a game when it starts, and only equal
// descriptions match.
//
// Not in it is what is set after the restore: LuaUI with its files and settings, which is loaded
// where the game goes on, and the number of pool threads (at most the snapshot's, which the index
// and the image name beside the description).

import { WORKER_KEY } from "../replay/workers.mjs";
import { IMAGE_VERSION } from "./image.mjs";

const hex = (buffer) =>
  Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, "0")).join("");

const sha256 = async (text) =>
  hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));

// JSON with sorted keys: the same text for the same value, however it was put together.
export function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  const entries = Object.keys(value)
    .filter((key) => value[key] !== undefined)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`);
  return `{${entries.join(",")}}`;
}

const filePrints = async (files) =>
  Object.fromEntries(
    await Promise.all(files.map(async ({ path, text }) => [path, await sha256(text)])),
  );

// engine: {package, arch}. args: the engine's command line. settings: its springsettings.cfg
// without the settings of LuaUI. files: the texts it finds before main() that are not LuaUI's,
// [{path, text}]: the start script, which names the game's version, the map, the sides, the AIs
// and the options.
export async function describeGame({ engine, args, settings, files }) {
  const { [WORKER_KEY]: _threads, ...baked } = settings;
  return {
    format: IMAGE_VERSION,
    engine,
    args: [...args], // Emscripten puts the program's name in front of its list
    settings: baked,
    files: await filePrints(files),
  };
}

export const keyOf = (description) => sha256(canonicalJson(description));

export const sameGame = (a, b) => canonicalJson(a) === canonicalJson(b);
