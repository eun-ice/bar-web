import assert from "node:assert/strict";
import { test } from "node:test";
import { ARCHIVE_MTIME, packageCache, STAND_IN_CHECKSUM } from "./archive-cache.mjs";

const cache = packageCache({ sdpName: "g.sdp", modinfo: 'return { name = "Game" }\n' });

test("a package cache names the game in the page's packages directory, with a fixed time", () => {
  assert.match(cache, /name = "g\.sdp",\n\t\t\tpath = "\/write\/packages\/",/);
  assert.match(cache, new RegExp(`modified = "${ARCHIVE_MTIME}",`));
  assert.match(cache, new RegExp(`checksum = "${STAND_IN_CHECKSUM}",`));
});

test("a package cache carries the game's own modinfo as its archive data", () => {
  assert.match(cache, /archivedata = \(function\(\)\nreturn \{ name = "Game" \}\nend\)\(\),/);
});

test("a package cache counts its one archive", () => {
  assert.match(cache, /archives = \{ {2}-- count = 1\n/);
});

test("a map whose entry is known is in the cache beside the game, with its own checksum", () => {
  const map = { fileName: "Some_Map", checksum: "ab12", archivedata: '{ name = "Some Map" }' };
  const both = packageCache({ sdpName: "g.sdp", modinfo: "return {}", map });
  assert.match(both, /archives = \{ {2}-- count = 2\n/);
  assert.match(both, /name = "some_map\.sd7",\n\t\t\tpath = "\/write\/maps\/",/);
  assert.match(both, /checksum = "ab12",\n\t\t\tarchivedata = \{ name = "Some Map" \},/);
});
