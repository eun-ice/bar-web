import assert from "node:assert/strict";
import { test } from "node:test";
import { goesOnFromSnapshots } from "./tried-browsers.mjs";

test("Safari and the iPhone's browsers load, Chrome and Firefox go on from snapshots", () => {
  assert.equal(goesOnFromSnapshots({ vendor: "Apple Computer, Inc." }), false);
  assert.equal(goesOnFromSnapshots({ vendor: "Google Inc." }), true);
  assert.equal(goesOnFromSnapshots({ vendor: "" }), true); // Firefox
});
