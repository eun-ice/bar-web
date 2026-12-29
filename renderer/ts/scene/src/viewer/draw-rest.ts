// When the viewer may leave frames out. A paused game's time stands still, so every frame drawn is
// the last one again. The viewer rests once nothing has stirred the picture for a while, and even
// then draws a few times a second: a change that nobody told it of is seen that soon.
import type { OrbitCamera } from "../camera/orbit-camera.ts";

export const AWAKE_MS = 500; // a fog blend or a hover's follow-up is over by then

// Between two frames of a calm picture: at first, while a part of the map may be missing, and then.
export const CALM_FIRST_MS = 500;
export const CALM_MS = 10_000;
const CALM_FIRST_FOR_MS = 3000;
// A calm picture whose frames take longer than this takes the processor from the work beside it
// (drawn in software). It then rests the longer the slower they are: as long as a frame of this
// time took, four times as long after one of a second, but no longer than LONGEST_REST_MS.
export const SLOW_MS = 50;
const EQUAL_REST_MS = 250;
const LONGEST_REST_MS = 4000;
export const REST_MS = 100; // between two frames at rest

// What the player does may change the picture (selection, hover, settings, the camera).
const STIRRING = ["pointerdown", "pointermove", "pointerup", "wheel", "keydown", "keyup"];

export class DrawRest {
  private stirredAt = Number.NEGATIVE_INFINITY;
  private drawnAt = Number.NEGATIVE_INFINITY;
  private wanted = false;
  private calmFrom: number | null = null;
  private askedAt = Number.NEGATIVE_INFINITY;
  private frameMs = 0; // the longest time between two askings since the last frame: what it took
  private leftOut = false; // by the last frame

  /** From `now` on the picture is one that changes with the camera alone, beside work that needs the
   * processor: input does not stir it, nor does what is left out, only that it is there at last. */
  calm(now: number): void {
    this.calmFrom = now;
  }

  /** Whether the next frame is due at once for what the last one left out. */
  dueForLeftOut(leftOut: boolean): boolean {
    const complete = this.leftOut && !leftOut;
    this.leftOut = leftOut;
    return this.calmFrom === null ? leftOut : complete;
  }

  /** Stirs on every input on `target`, also what a page feature keeps from the others. */
  listen(target: EventTarget, signal: AbortSignal): void {
    const stir = () => {
      if (this.calmFrom === null) this.stir(performance.now());
    };
    for (const type of STIRRING)
      target.addEventListener(type, stir, { capture: true, passive: true, signal });
  }

  /** Something changed at time `now` (ms) that the picture may show. */
  stir(now: number): void {
    this.stirredAt = now;
  }

  /** The next frame is due at once, whatever the last one took: the player waits for an answer. */
  want(): void {
    this.wanted = true;
  }

  /** Whether a frame is due at `now`; it is then taken as drawn. */
  due(now: number, paused: boolean): boolean {
    const unseen = this.stirredAt > this.drawnAt; // by a frame, as one that rested has yet to show it
    const awake = !paused || unseen || now - this.stirredAt < AWAKE_MS;
    const recovers = this.calmFrom !== null && this.recovers(now);
    if (!this.wanted && recovers) return false;
    if (!this.wanted && !awake && now - this.drawnAt < this.restMs(now)) return false;
    this.drawnAt = now;
    this.wanted = false;
    this.frameMs = 0;
    return true;
  }

  private recovers(now: number): boolean {
    this.frameMs = Math.max(this.frameMs, now - Math.max(this.askedAt, this.drawnAt));
    this.askedAt = now;
    if (this.frameMs <= SLOW_MS) return false;
    const rest = Math.min(this.frameMs ** 2 / EQUAL_REST_MS, LONGEST_REST_MS);
    return now - this.drawnAt < this.frameMs + rest;
  }

  private restMs(now: number): number {
    if (this.calmFrom === null) return REST_MS;
    return this.leftOut && now - this.calmFrom < CALM_FIRST_FOR_MS ? CALM_FIRST_MS : CALM_MS;
  }
}

/** Tells when a camera has moved, whoever moved it. */
export class CameraWatch {
  private seen: number[] = [];

  /** Whether `camera` is elsewhere than at the last call. */
  moved({ target, yaw, pitch, distance, fovY }: OrbitCamera): boolean {
    const pose = [...target, yaw, pitch, distance, fovY];
    const moved = pose.some((value, i) => value !== this.seen[i]);
    this.seen = pose;
    return moved;
  }
}
