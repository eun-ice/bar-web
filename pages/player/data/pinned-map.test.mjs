import assert from "node:assert/strict";
import { test } from "node:test";
import { FIXED_SETUP } from "../skirmish/setup.mjs";
import { pinnedMap } from "./pinned-map.mjs";

const BLOCK = 128 * 1024; // the engine package's blockCache

test("the first setup's map is known, another is not", () => {
  assert.equal(pinnedMap(FIXED_SETUP.map)?.fileName, FIXED_SETUP.map.fileName);
  assert.equal(pinnedMap({ fileName: "other_map" }), null);
});

test("its parts are whole blocks of the archive, in order and apart", () => {
  const { size, parts } = pinnedMap(FIXED_SETUP.map);
  let after = -1;
  for (const [from, to] of parts) {
    assert.ok(from > after && to > from && to <= size);
    assert.equal(from % BLOCK, 0);
    assert.ok(to % BLOCK === 0 || to === size);
    after = to;
  }
});
