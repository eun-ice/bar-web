import assert from "node:assert/strict";
import { test } from "node:test";
import { serveGameFiles } from "../replay/game-files.mjs";
import { previewName } from "../replay/game-previews.mjs";
import { pageReads } from "./page-reads.mjs";

const viewer = { findAsset: async (path) => `the engine's ${path}`, retryLost() {} };
const TEXTURE = "unittextures/arm_color.dds";

// The page's reads from a helper with the texture and its preview, each a file of `contents`.
function readsOf(contents, { page = viewer, mapStored } = {}) {
  const { port1, port2 } = new MessageChannel();
  const index = new Map([TEXTURE, previewName(TEXTURE)].map((name) => [name, { name }]));
  const missing = Object.assign(new Error("HTTP 404"), { reason: "missing" });
  serveGameFiles(port1, index, async ({ name }) => {
    if (!contents[name]) throw missing;
    return new Blob([contents[name]]);
  });
  const close = () => {
    port1.close();
    port2.close();
  };
  return { ...pageReads(page, port2, { mapStored }), close };
}

const text = (bytes) => bytes && new TextDecoder().decode(bytes);

test("a texture and its preview are read from the helper, a map's file from the engine", async () => {
  const reads = readsOf({ [TEXTURE]: "whole", [previewName(TEXTURE)]: "small" });
  assert.equal(text(await reads.read(TEXTURE)), "whole");
  assert.equal(text(await reads.preview(TEXTURE)), "small");
  assert.equal(await reads.read("maps/rock.dds"), "the engine's maps/rock.dds");
  reads.close();
});

// A map that is there once store() is called.
function comingMap() {
  let store;
  const mapStored = new Promise((resolve) => {
    store = resolve;
  });
  return { mapStored, store };
}

test("a model of the map's own fails until the map is stored, then it is asked for again", async () => {
  const { mapStored, store } = comingMap();
  let retries = 0;
  const page = { ...viewer, retryLost: () => retries++ };
  const reads = readsOf({ [TEXTURE]: "whole" }, { page, mapStored });
  await assert.rejects(reads.readModel("objects3d/rock.s3o"), /not there yet/);
  assert.equal(text(await reads.readModel(TEXTURE)), "whole");
  assert.equal(retries, 0);
  store();
  await mapStored;
  assert.equal(retries, 1);
  assert.equal(await reads.readModel("objects3d/rock.s3o"), "the engine's objects3d/rock.s3o");
  reads.close();
});

test("a whole texture waits for the map only where its preview is there", async () => {
  const { mapStored, store } = comingMap();
  const order = [];
  const contents = { [TEXTURE]: "whole", [previewName(TEXTURE)]: "small" };
  const reads = readsOf(contents, { mapStored });
  assert.equal(text(await reads.readModel(TEXTURE)), "whole");
  await reads.preview(TEXTURE);
  const whole = reads.readModel(TEXTURE).then(() => order.push("texture"));
  await reads.read(TEXTURE); // as long as the texture would take
  order.push("map");
  store();
  await whole;
  assert.deepEqual(order, ["map", "texture"]);
  reads.close();
});

test("a preview that the host does not have is null, as one of a texture without", async () => {
  const reads = readsOf({ [TEXTURE]: "whole" });
  assert.equal(await reads.preview(TEXTURE), null);
  assert.equal(await reads.preview("unittextures/small.dds"), null);
  reads.close();
});

test("without a helper the engine reads, one file at a time", async () => {
  const { read, preview, atOnce } = pageReads(viewer, null);
  assert.deepEqual([preview, atOnce], [undefined, 1]);
  assert.equal(await read(TEXTURE), `the engine's ${TEXTURE}`);
});
