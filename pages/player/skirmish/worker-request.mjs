// What the skirmish page asks of the simulation worker (replay/sim-worker.mjs). The snapshot tool
// asks the same, so that a snapshot is made from exactly the game that the page starts.

import { DEFAULT_PRESET } from "../../../renderer/ts/scene/dist/index.js";
import { detectLayout } from "../barui/keyboard-layout.mjs";
import { ADMITTED_PANELS } from "../barui/luaui-barui.mjs";
import { phoneBarSettings, phonePanels, startPreset } from "../ui/phone-defaults.mjs";
import { viewerSettings } from "../viewer/options.mjs";

const LUA_UI = "barui";

export const screenNow = () => ({
  coarse: globalThis.matchMedia?.("(pointer: coarse)").matches === true,
  width: innerWidth,
  height: innerHeight,
});
export const presetNow = () => startPreset(screenNow().coarse, DEFAULT_PRESET);

// What BAR's settings start from where nothing is kept.
export async function barDefaults() {
  const layout = await detectLayout();
  return {
    graphicsPreset: presetNow(),
    ...(layout && { KeyboardLayout: layout }),
    ...phoneBarSettings(screenNow()),
  };
}

// What a start fetches follows from this and the setup (skirmish/start-ahead.mjs).
export const startRequest = (options) => ({
  phone: screenNow().coarse,
  defaultSettings: viewerSettings({ luaUI: LUA_UI }),
  workers: options.workers,
  snapshots: options.snapshots,
});

export function workerRequest(
  manifestUrl,
  options,
  { setup, net, source, origins, arch, hostRoom },
  start,
) {
  return {
    manifest: manifestUrl,
    arch,
    ...startRequest(options),
    source: net?.source ?? source,
    origins,
    ...(net ? net.request : { setup }),
    ...(hostRoom ? { hostRoom } : {}),
    interfaceSettings: start.config,
    luaUI: LUA_UI,
    uiOptions: {
      profile: options.uiProfile,
      panels:
        options.uiPanels ??
        phonePanels(
          screenNow().coarse,
          ADMITTED_PANELS.map((p) => p.file),
        ),
      settingFiles: start.files,
      probes: false, // order probes would move the player's units
    },
    placeStart: !options.autoReady,
    background: options.background,
    memoryCensus: options.memory,
  };
}
