// The map in front of a game that still loads: the page draws it from an early map
// (early-map.mjs), the player looks around, places the commander and presses Ready, and the
// engine gets the choice once it is there (hand-over.mjs). Everything lies in one layer over the
// page, so that the game's own picture and panels are ready behind it when it goes.

import {
  CameraTouch,
  InterfaceReader,
  PLAY_CAMERA_KEYS,
  preset,
} from "../../../renderer/ts/scene/dist/index.js";
import { element } from "../../ui/dom.mjs";
import { blockContextMenu } from "../features/context-menu.mjs";
import { attachHost, createHost } from "../features/host.mjs";
import { metalSpots } from "../features/metal-spots.mjs";
import { minimapSize } from "../features/minimap-size.mjs";
import { TOP_BAR_LEFT } from "../features/minimap-size-model.mjs";
import { overlayContext } from "../features/overlays.mjs";
import { startBoxes } from "../features/start-boxes.mjs";
import { lookAtBox, startPlacing } from "../features/start-placing.mjs";
import { ownBox } from "../features/start-placing-model.mjs";
import { startOutlines } from "../skirmish/setup.mjs";
import { createPlaySink } from "../skirmish/touch-play.mjs";
import { wireTouchCamera } from "../ui/touch-camera.mjs";
import { createViewer } from "../viewer/create-viewer.mjs";
import { mountMinimap } from "../viewer/minimap-panel.mjs";
import { showMapColours } from "../viewer/page-shell.mjs";
import { profileAndScale } from "../watch/device.mjs";
import { createEarlyAnswers } from "./early-answers.mjs";
import { mountLoadLine } from "./load-line.mjs";

const FEATURES = [metalSpots, minimapSize, startBoxes, startPlacing];
const WHERE = { mode: "skirmish", device: "desktop", offers: ["luaData", "uiPanels"] };
const FADE_MS = 250; // early.css

const touchScreen = () => matchMedia("(pointer: coarse)").matches;

// The renderer's start is shared; the canvas is the layer's own, so a WebGL2 context is too.
async function earlyViewer(canvas, early, rendering, quality, onLost) {
  const started = rendering.then((start) => ({ ...start, webgl2: undefined }));
  const reader = new InterfaceReader(early.block, 0);
  const { samples } = preset(quality);
  const { viewer, gpu } = await createViewer(canvas, reader, {
    samples,
    started,
    onLost,
    usage: false,
  });
  viewer.setQuality(preset(quality));
  // as sharp as the game's picture will be, and no larger in memory
  const device = profileAndScale(viewer, gpu, new URLSearchParams(location.search));
  showMapColours(viewer, early.levels, true);
  viewer.setSky(early.sky);
  viewer.showFeatures = false; // their models are in the map's archive
  viewer.calm(); // nothing moves by itself, and the engine needs the processor
  viewer.cameraKeys = PLAY_CAMERA_KEYS;
  viewer.edgeScroll = true;
  viewer.leftButtonPans = false;
  viewer.rightButtonRotates = false;
  return { viewer, device };
}

function mountTouch(canvas, viewer, host) {
  const touch = new CameraTouch(viewer.camera);
  touch.bounds = viewer.mapSize();
  const never = () => false;
  const sink = createPlaySink({
    host,
    canvas,
    idle: () => true,
    selected: never,
    overPanel: never,
  });
  const wired = wireTouchCamera(canvas, { viewer, touch, play: sink });
  return () => {
    wired.stop();
    sink.stop();
  };
}

// A press in progress would be cut off by the layer's end.
function watchPresses(root) {
  const down = new Set();
  root.addEventListener("pointerdown", (e) => down.add(e.pointerId), true);
  for (const type of ["pointerup", "pointercancel"])
    root.addEventListener(type, (e) => down.delete(e.pointerId), true);
  return () => down.size > 0;
}

// early: readEarlyMap's; rendering: startRendering's promise; quality: a preset's name; lastMs:
// the last load's time on this device; onLost: the graphics device went.
export async function startEarly(parent, { setup, early, rendering, quality, lastMs, onLost }) {
  const canvas = element("canvas", { className: "battle-canvas" });
  const root = element("div", { className: "early-start" }, [canvas]);
  parent.append(root);
  const { viewer, device } = await earlyViewer(canvas, early, rendering, quality, onLost).catch(
    (e) => {
      root.remove();
      throw e;
    },
  );
  const answers = createEarlyAnswers(setup, viewer.mapSize(), early.colours);
  const { query } = answers;
  // before the first frame, which can take seconds where there is no real graphics card
  lookAtBox(viewer, ownBox(await query("startboxes")));
  const line = mountLoadLine({ lastMs });
  const minimap = mountMinimap(root, viewer, canvas);
  const known = { spots: Promise.resolve(early.spots), units: Promise.resolve(new Map()) };
  const host = createHost(FEATURES, WHERE, {
    ...overlayContext({ viewer, canvas, root, gameData: { query, ...known } }),
    minimap,
    topBarLeft: touchScreen() ? null : TOP_BAR_LEFT, // a phone shows no top bar of BAR's
    startOutlines: startOutlines(setup),
    footer: line.root,
  });
  const detach = attachHost(host, canvas);
  const stopTouch = mountTouch(canvas, viewer, host);
  const unblockMenu = blockContextMenu(document);
  const pressed = watchPresses(root);
  let stopped = false;

  function stop() {
    if (stopped) return;
    stopped = true;
    detach();
    stopTouch();
    unblockMenu();
    host.stop();
    minimap.stop();
    device.profile.stop();
    viewer.dispose();
    root.remove();
  }

  return {
    viewer,
    query,
    choice: answers.choice,
    boxes: () => host.part("start-boxes")?.report().boxes ?? [],
    pressed,
    showLoad: line.update,
    stop,
    // Gives way to what is behind.
    leave() {
      root.classList.add("early-leaving");
      setTimeout(stop, FADE_MS);
    },
  };
}
