import assert from "node:assert/strict";
import { test } from "node:test";
import { graphicsKind } from "./graphics-kind.mjs";

const WEBGL2 = { renderer: "webgl2", webgpu: "no-adapter" };

const kindOf = (renderer, vendor = null) =>
  graphicsKind(WEBGL2, { webgpu: null, webgl: { renderer, vendor } });

function assertCard(renderer, maker, family, layer) {
  const kind = kindOf(renderer);
  assert.deepEqual([kind.by, kind.maker, kind.family, kind.layer], ["card", maker, family, layer]);
}

test("a card is told by its maker, family and layer, without its model", () => {
  const name =
    "ANGLE (NVIDIA, NVIDIA GeForce RTX 3070 (0x00002484) Direct3D11 vs_5_0 ps_5_0, D3D11)";
  assert.deepEqual(kindOf(name), {
    with: "webgl2",
    webgpu: "no-adapter",
    by: "card",
    maker: "nvidia",
    family: "rtx",
    layer: "d3d11",
  });
});

test("other makers' cards are told apart", () => {
  assertCard(
    "ANGLE (AMD, AMD Radeon RX 6700 XT Direct3D11 vs_5_0, D3D11)",
    "amd",
    "radeon-rx",
    "d3d11",
  );
  assertCard(
    "ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0, D3D11)",
    "intel",
    "uhd",
    "d3d11",
  );
  assertCard("ANGLE (Apple, ANGLE Metal Renderer: Apple M4 Pro)", "apple", undefined, "metal");
  assertCard("Adreno (TM) 730", "qualcomm", undefined, undefined);
  assertCard("Mali-G68 MC4", "arm", undefined, undefined);
});

test("drawing in software is told, whatever draws it", () => {
  const names = [
    "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)",
    "ANGLE (Mesa, Vulkan 1.4.318 (llvmpipe (LLVM 20.1.2 128 bits)), llvmpipe)",
    "ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0, D3D11)",
  ];
  for (const name of names) assert.equal(kindOf(name).by, "software");
});

test("a WebGPU adapter that stands in for a card is software", () => {
  const choice = { renderer: "webgpu", webgpu: "ok" };
  assert.equal(
    graphicsKind(choice, { webgpu: { isFallbackAdapter: true }, webgl: null }).by,
    "software",
  );
});

test("a browser that names no card is unknown", () => {
  assert.equal(kindOf(null).by, "unknown");
  assert.equal(graphicsKind(WEBGL2, { webgpu: null, webgl: null }).by, "unknown");
});
