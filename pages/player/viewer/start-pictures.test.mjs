import assert from "node:assert/strict";
import { test } from "node:test";
import { gzip } from "../../../tests/fixtures/player/replay-files.mjs";
import { copyEntries } from "../replay/replay-content.mjs";
import { FIXED_SETUP } from "../skirmish/setup.mjs";
import { buildOptions, startPictures } from "./start-pictures.mjs";

const LUA = `return { armcom = { buildoptions = {
  [1] = "armsolar",
  [2] = "armMex",
}, customparams = { normaltex = "unittextures/Arm_normal.dds" } } }`;
const LARGE = 2 ** 24;
const DECALS = "luaui/images/decals_gl4/decalsgl4_atlas_diffuse.dds";

// A game's files by name and size, their hashes numbered.
const listed = (files) =>
  Object.entries(files).map(([name, size], i) => ({
    name,
    size,
    md5: String(i).padStart(32, "0"),
    crc32: i,
  }));

const GAME = listed({
  "units/armcom.lua": 100,
  "unitpics/armsolar.dds": 100,
  "unitpics/armmex.dds": 100,
  "unitpics/corsolar.dds": 100,
  "unittextures/arm_color.dds": LARGE,
  "unittextures/cor_other.dds": LARGE,
  "unittextures/leg_color.dds": LARGE,
  [DECALS]: LARGE,
});
const source = { files: async () => [new Blob([gzip(new TextEncoder().encode(LUA))])] };
const md5Of = (name) => GAME.find((f) => f.name === name).md5;

async function pictures(setup = FIXED_SETUP, copies = new Map()) {
  const entries = await startPictures(source, setup, { sdpFiles: GAME, copies });
  return { entries, names: entries.map((e) => e.name).filter(Boolean) };
}

test("a commander's definition names what it builds", () => {
  assert.deepEqual(buildOptions(LUA), ["armsolar", "armmex"]);
  assert.deepEqual(buildOptions("return {}"), []);
});

test("the pictures are the ground's, both sides' textures and what the player's commander builds", async () => {
  const { names } = await pictures();
  assert.deepEqual(names, [
    "unitpics/armsolar.dds",
    "unitpics/armmex.dds",
    "unittextures/arm_color.dds",
    "unittextures/cor_other.dds",
    DECALS,
  ]);
});

test("a side that nobody plays is left out, and each texture has its preview", async () => {
  const ais = [{ ...FIXED_SETUP.ais[0], faction: "Legion" }];
  const { entries, names } = await pictures({ ...FIXED_SETUP, ais });
  assert.ok(names.includes("unittextures/leg_color.dds"));
  assert.ok(!names.includes("unittextures/cor_other.dds"));
  assert.equal(entries.filter(({ path }) => path.startsWith("preview/")).length, 2);
});

test("the host is asked for each size, that of the smaller copy where there is one", async () => {
  const smaller = { [md5Of(DECALS)]: { md5: "f".repeat(32), crc32: 1, size: 5 } };
  const { entries } = await pictures(FIXED_SETUP, copyEntries(GAME, smaller));
  assert.ok(entries.every((e) => e.askSize && e.estimate === undefined));
  assert.equal(entries.find((e) => e.name === DECALS).md5, "f".repeat(32));
});
