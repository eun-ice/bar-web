// Asks a phone, before the engine or skirmish page downloads anything, whether to go on, with
// the size of what the device still lacks (download-notice.mjs). A computer, a phone that said
// yes before, or one that has nearly all of it is not asked. Resolves when the person goes on.

import { CACHE_NAME } from "../../shared/content-store/cache-layout.mjs";
import { heldInMemory } from "../../shared/content-store/storage-root.mjs";
import { readSite } from "../../shared/site-config.mjs";
import { engineDevice } from "../../ui/engine-support.mjs";
import { clearProblem, showProblem } from "../../ui/problem.mjs";
import { lackingEngineFiles } from "../replay/engine-files.mjs";
import { openCache, openContent } from "../replay/opfs-cache.mjs";
import { programBytesOf } from "../replay/program.mjs";
import { contentToDownload } from "../replay/replay-content.mjs";
import { lookupSource } from "../replay/sources.mjs";
import { storeFetch } from "../replay/store-fetch.mjs";
import { findSnapshotOf, mayHaveSnapshot } from "../snapshot/game-start.mjs";
import { homeAddress } from "../ui/home-link.mjs";
import {
  accepted,
  bytesSoon,
  bytesToDownload,
  FIRST_VISIT,
  GAME_STORED_FILES,
  noticeCard,
  remember,
  SKIP_BELOW_BYTES,
} from "./download-notice.mjs";
import { startPictures } from "./start-pictures.mjs";

const sumOf = (entries) => entries.reduce((n, { size }) => n + (size ?? 0), 0);

// The engine's files not stored yet; the program counts when any file is missing (the browser's cache keeps it).
async function engineMissing(manifest, manifestUrl, dir) {
  const { kept, missing } = await lackingEngineFiles(dir, manifest);
  const program = missing.length > 0 ? await programBytesOf(manifest, manifestUrl) : 0;
  return { bytes: sumOf(missing) + program, stored: kept.length > 0 };
}

const contentSource = async (source, dir) =>
  lookupSource(source.base, await openContent(dir), storeFetch(source));

async function contentMissing({ setup, ...content }, dir) {
  const source = await contentSource(content.source, dir);
  const missing = await contentToDownload(source, setup, (game) =>
    startPictures(source, setup, game),
  );
  return { bytes: missing.bytes, stored: missing.storedFiles > 0 };
}

// Where the page does not know the game and map: a typical amount, unless many game files are stored.
async function typicalContent(dir) {
  const stored = await (await contentSource({ kind: "http", base: "" }, dir)).stored();
  const files = [...stored].filter((path) => path.startsWith("pool/")).length;
  return { bytes: files >= GAME_STORED_FILES ? 0 : GAME_TYPICAL_BYTES, stored: files > 0 };
}

// The download of the snapshot that the game goes on from, on top of its files, which come once it runs.
// A phone that is asked has none stored yet: it fetches one only after its yes.
async function snapshotBytes(manifest, content) {
  if (!content || !mayHaveSnapshot(content) || heldInMemory()) return 0;
  const { snapshot } = await findSnapshotOf({ ...manifest, arch: content.arch }, content);
  return snapshot?.bytes ?? 0;
}

async function lackOf(manifestUrl, content) {
  const dir = await openCache(CACHE_NAME);
  const manifest = await (await fetch(manifestUrl)).json();
  const asked = snapshotBytes(manifest, content).catch(() => 0);
  const engine = await engineMissing(manifest, manifestUrl, dir);
  const game = await (content ? contentMissing(content, dir) : typicalContent(dir));
  const snapshot = await bytesSoon(asked);
  return {
    engine: engine.bytes,
    content: game.bytes + snapshot,
    contentKnown: Boolean(content),
    stored: engine.stored || game.stored,
  };
}

// Whether this device's owner is asked before a large download, and has not said yes yet.
export const asksFirst = (env = globalThis) => engineDevice(env).coarse && !accepted();

// content: {source, setup, arch, ...startRequest(options)} (skirmish/worker-request.mjs) of a known game.
export async function askDownload(
  manifestUrl,
  what = "replay",
  { content, light = false, env = globalThis } = {},
) {
  if (!asksFirst(env)) return;
  const lack = await lackOf(manifestUrl, content).catch(() => FIRST_VISIT);
  if (bytesToDownload(lack) < SKIP_BELOW_BYTES) return;
  const home = homeAddress(await readSite(env.location.href), env.location.href);
  await new Promise((proceed) => {
    showProblem(env.document.body, noticeCard(lack, { proceed, home, what, light }), {
      over: true,
    });
  });
  clearProblem(env.document.body);
  remember();
}
