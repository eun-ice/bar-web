import assert from "node:assert/strict";
import { test } from "node:test";
import { graphicsKind } from "../../usage/graphics-kind.mjs";
import { adapterInfo, adapterLabel } from "./adapter-info.mjs";

test("an adapter names its maker and family", () => {
  const info = adapterInfo({ info: { vendor: "apple", architecture: "metal-3" } });
  assert.equal(adapterLabel(info), "apple metal-3");
  assert.equal(info.isFallbackAdapter, null);
});

test("an adapter without info, as in Chrome before 127, has an empty label", () => {
  const info = adapterInfo({ isFallbackAdapter: true });
  assert.equal(adapterLabel(info), "");
  assert.equal(info.isFallbackAdapter, true);
});

test("the usage event takes an adapter without info", () => {
  const gpu = { webgpu: adapterInfo({}), webgl: null };
  assert.equal(graphicsKind({ renderer: "webgpu" }, gpu).by, "unknown");
});
