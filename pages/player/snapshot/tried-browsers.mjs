// Browsers of Apple's own engine (Safari, and every browser on an iPhone) load a game as usual, until
// a real Safari has been seen to go on from a snapshot. To end that, take this file away, and its
// one use in skirmish/options.mjs.

export const goesOnFromSnapshots = (nav = globalThis.navigator) =>
  nav?.vendor !== "Apple Computer, Inc.";
