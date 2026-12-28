import assert from "node:assert/strict";
import { test } from "node:test";
import { buildSmf } from "../../../renderer/ts/assets/src/testing/fixtures.ts";
import { groundFailure, loadMapTexture } from "./map-texture.mjs";

test("a ground that failed is said in the console and in the result", () => {
  const said = [];
  const result = groundFailure(new Error("WebGL2 cannot take bc7-rgba-unorm here"), (t) =>
    said.push(t),
  );
  assert.deepEqual(result, {
    error: "Error: WebGL2 cannot take bc7-rgba-unorm here",
    noConnection: false,
  });
  assert.match(said[0], /ground textures were not loaded: Error: WebGL2 cannot take bc7/);
});

test("the minimap is drawn at once, and the ground is read when the whole map is there", async () => {
  const shown = [];
  const viewer = {
    map: { fileName: "maps/a.smf" },
    supportsBc: true,
    fetchAsset: async () => buildSmf().bytes,
    findAsset: async () => null,
    setSky: () => {},
    setMapTexture: () => shown.push("minimap"),
    groundRecord: () => void shown.push("ground"),
  };
  let mapCame;
  const stored = new Promise((resolve) => {
    mapCame = resolve;
  });
  const loaded = loadMapTexture(viewer, { bc: true, stored });
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.deepEqual(shown, ["minimap"]);
  mapCame();
  await loaded;
  assert.deepEqual(shown, ["minimap", "ground"]);
});
