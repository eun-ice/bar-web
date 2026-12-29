import assert from "node:assert/strict";
import { test } from "node:test";
import { OrbitCamera } from "../camera/orbit-camera.ts";
import { AWAKE_MS, CALM_FIRST_MS, CALM_MS, CameraWatch, DrawRest, REST_MS } from "./draw-rest.ts";

const PAUSED = true;
const FRAME_MS = 10;

// The frames drawn of a loop's, from `from` for `ms`.
function drawn(rest: DrawRest, from: number, ms: number, paused = PAUSED): number {
  let frames = 0;
  for (let now = from; now < from + ms; now += FRAME_MS) if (rest.due(now, paused)) frames++;
  return frames;
}

test("a running game draws every frame", () => {
  assert.equal(drawn(new DrawRest(), 0, 1000, !PAUSED), 100);
});

test("a paused game draws every frame for a while after a stir, then a few a second", () => {
  const rest = new DrawRest();
  rest.stir(0);
  assert.equal(drawn(rest, 0, AWAKE_MS), AWAKE_MS / FRAME_MS);
  assert.equal(drawn(rest, AWAKE_MS, 1000), 1000 / REST_MS);
});

test("a stir at rest is drawn with the next frame", () => {
  const rest = new DrawRest();
  assert.equal(rest.due(1000, PAUSED), true);
  assert.equal(rest.due(1010, PAUSED), false);
  rest.stir(1015);
  assert.equal(rest.due(1020, PAUSED), true);
});

test("the player's input stirs, until the listening ends", () => {
  for (const type of ["pointerdown", "pointermove", "pointerup", "wheel", "keydown", "keyup"]) {
    const rest = new DrawRest();
    const [target, listening] = [new EventTarget(), new AbortController()];
    rest.listen(target, listening.signal);
    const now = performance.now();
    rest.due(now, PAUSED);
    target.dispatchEvent(new Event(type));
    assert.equal(rest.due(now + 1, PAUSED), true, type);
    listening.abort();
    target.dispatchEvent(new Event(type));
    rest.due(now + 2 * AWAKE_MS, PAUSED);
    assert.equal(rest.due(now + 2 * AWAKE_MS + 1, PAUSED), false, `${type} after the end`);
  }
});

test("the camera's every move is seen once", () => {
  const camera = new OrbitCamera();
  const watch = new CameraWatch();
  watch.moved(camera);
  const moves: Record<string, () => void> = {
    pan: () => camera.pan(10, 0),
    turn: () => camera.rotate(0.1, 0),
    tilt: () => camera.rotate(0, 0.1),
    zoom: () => camera.zoom(0.9),
    "a place set": () => camera.target.set([1, 2, 3]),
    "the field of view": () => (camera.fovY = 1),
  };
  for (const [what, move] of Object.entries(moves)) {
    assert.equal(watch.moved(camera), false, `before ${what}`);
    move();
    assert.equal(watch.moved(camera), true, what);
  }
});

test("a picture that is not calm hurries while something is left out", () => {
  const rest = new DrawRest();
  assert.equal(rest.dueForLeftOut(true), true);
  assert.equal(rest.dueForLeftOut(false), false);
});

test("a calm picture is drawn now and then, and once when nothing is left out any more", () => {
  const rest = new DrawRest();
  rest.calm(0);
  assert.equal(rest.dueForLeftOut(true), false);
  assert.equal(drawn(rest, 0, 1000), 1000 / CALM_FIRST_MS);
  assert.equal(rest.dueForLeftOut(false), true);
  assert.equal(rest.dueForLeftOut(false), false);
  assert.equal(drawn(rest, 1000, CALM_MS), 1);
});

test("input does not stir a calm picture", () => {
  const rest = new DrawRest();
  const [target, listening] = [new EventTarget(), new AbortController()];
  rest.listen(target, listening.signal);
  const now = performance.now();
  rest.calm(now);
  assert.equal(rest.due(now, PAUSED), true);
  target.dispatchEvent(new Event("pointermove"));
  assert.equal(rest.due(now + FRAME_MS, PAUSED), false);
  listening.abort();
});

// The frames drawn in `ms` of a calm picture that is stirred all the time, each taking `frameMs`.
function drawnStirred(frameMs: number, ms: number): number {
  const rest = new DrawRest();
  rest.calm(0);
  let frames = 0;
  for (let now = 0; now < ms; ) {
    rest.stir(now);
    const due = rest.due(now, PAUSED);
    if (due) frames++;
    now += due ? frameMs : FRAME_MS;
  }
  return frames;
}

test("a calm picture with fast frames follows the camera with every one", () => {
  assert.equal(drawnStirred(FRAME_MS, 1000), 100);
});

test("one with slow frames rests the longer the slower they are", () => {
  assert.equal(drawnStirred(250, 10_000), 20); // half the time drawing
  assert.equal(drawnStirred(1000, 10_000), 2); // a fifth
});

test("where the camera stopped is drawn after the rest, however long that was", () => {
  const rest = new DrawRest();
  rest.calm(0);
  rest.stir(0);
  assert.equal(rest.due(0, PAUSED), true);
  const drawn = [];
  for (let now = 1000; now < 9000; now += FRAME_MS) {
    if (now === 1100) rest.stir(now); // the last move, a second's frame before
    if (rest.due(now, PAUSED)) drawn.push(now);
  }
  assert.equal(drawn[0], 5000);
});

test("a frame that is wanted does not wait for the rest after a slow one", () => {
  const rest = new DrawRest();
  rest.calm(0);
  rest.due(0, PAUSED);
  assert.equal(rest.due(1000, PAUSED), false); // the frame took a second
  rest.want();
  assert.equal(rest.due(1010, PAUSED), true);
  assert.equal(rest.due(1020, PAUSED), false);
});
