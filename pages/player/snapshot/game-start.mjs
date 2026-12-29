// What a start asks of the simulation worker (skirmish/worker-request.mjs), as the engine gets it, and
// the snapshot of that game on the data host. The worker starts from it, and the page tells a phone its
// size first (viewer/download-ask.mjs).

import { pinnedMap } from "../data/pinned-map.mjs";
import * as engineFs from "../replay/engine-fs.mjs";
import { poolThreads, workerSettings } from "../replay/workers.mjs";
import { startScriptOf } from "../skirmish/setup.mjs";
import { networkClientSettings } from "../spectate/worker/network-client.mjs";
import { describeRun, snapshotFor } from "./find.mjs";
import { bakedSetup } from "./side.mjs";

// Only a game on the first map has one (data/pinned-map.mjs).
export const mayHaveSnapshot = ({ setup, source, snapshots, hostRoom }) =>
  Boolean(setup && pinnedMap(setup.map)) &&
  source.kind === "http" &&
  snapshots !== false &&
  !hostRoom;

export function settingsOf(manifest, { interfaceSettings, defaultSettings, spectate, workers }) {
  return {
    ...engineFs.runSettings({ ...interfaceSettings, ...defaultSettings }, manifest.settings),
    ...(spectate ? networkClientSettings() : {}),
    ...workerSettings({
      requested: workers,
      manifestSettings: manifest.settings,
      cores: navigator.hardwareConcurrency,
    }),
  };
}

export const argumentsOf = (manifest, { spectate, hostRoom: hosting }) =>
  engineFs.engineArguments(manifest.dataDir, { onlyLocal: !spectate && !hosting });

// (snapshot/description.mjs) Without LuaUI and its settings: it is loaded where the game goes on.
export function describeSetup(manifest, request) {
  const files = engineFs.runFiles({ script: startScriptOf(bakedSetup(request.setup)) });
  return describeRun({
    enginePackage: manifest.id,
    arch: manifest.arch,
    args: argumentsOf(manifest, request),
    settings: engineFs.runSettings(request.defaultSettings, manifest.settings),
    files: files.filter((file) => !engineFs.isLuaUIFile(file)),
  });
}

// {url, bytes, description} (find.mjs), or null.
export async function findSnapshotOf(manifest, request, fetchFn = fetch) {
  const { setup, source, snapshots, takeSnapshot: taking, hostRoom: hosting } = request;
  if (!setup || snapshots === false || taking || hosting || source.kind !== "http") return null;
  const contentBase = new URL(source.base, globalThis.location?.href).href;
  const threads = poolThreads(settingsOf(manifest, request));
  return snapshotFor(await describeSetup(manifest, request), { contentBase, threads }, fetchFn);
}
