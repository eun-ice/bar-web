// The files of an early map (pages/player/early/early-map.mjs), from what the skirmish page's
// engine has of a map before the game starts.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import {
  EARLY_FOLDER,
  EARLY_FORMAT,
  earlyListPath,
} from "../../../pages/player/early/early-list.mjs";
import { fogColourOf } from "../../../pages/player/viewer/map-atmosphere.mjs";
import { readSmf } from "../../../renderer/ts/assets/src/index.ts";
import { writePausedStatus } from "../../../tools/replay/src/encode/paused-status.ts";

type Colour = [number, number, number];

export interface Captured {
  map: string;
  layout: number; // the block's, RenderInterface.LAYOUT_VERSION
  block: Uint8Array; // compactBlockCopy's, before the start
  smf: Uint8Array;
  mapinfo: Uint8Array;
  spots: unknown; // LuaUI's answer to "spots"
  boxes: { allyTeam: number; color: Colour }[]; // of its answer to "startboxes"
}

const minimapOf = (smf: Uint8Array) => Buffer.concat(readSmf(smf).minimap.map((l) => l.data));

export function coloursOf(boxes: Captured["boxes"]): Colour[] {
  const colours: Colour[] = [];
  for (const { allyTeam, color } of boxes) colours[allyTeam] = color;
  return colours;
}

function store(folder: string, bytes: Uint8Array): string {
  const packed = gzipSync(bytes, { level: 9 });
  const file = `${createHash("sha256").update(packed).digest("hex")}.gz`;
  writeFileSync(join(folder, file), packed);
  return file;
}

/** Adds the map to the list of the game version `packageMd5` in the content folder `content`, in place
 * of an older entry of it; returns the list's path there. */
export function addEarlyMap(content: string, packageMd5: string, captured: Captured): string {
  const folder = join(content, EARLY_FOLDER);
  mkdirSync(folder, { recursive: true });
  const list = earlyListPath(packageMd5, captured.layout);
  const path = join(content, list);
  const maps = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")).maps : {};
  writePausedStatus(captured.block, 0);
  maps[captured.map] = {
    block: store(folder, captured.block),
    minimap: store(folder, minimapOf(captured.smf)),
    spots: captured.spots,
    sky: fogColourOf(new TextDecoder().decode(captured.mapinfo)),
    colours: coloursOf(captured.boxes),
  };
  writeFileSync(path, JSON.stringify({ format: EARLY_FORMAT, maps }));
  return list;
}
