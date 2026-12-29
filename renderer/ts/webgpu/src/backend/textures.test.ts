import assert from "node:assert/strict";
import { test } from "node:test";
import type { TextureData } from "../../../scene/dist/index.js";
import { textureUpload, writeInParts } from "./textures.ts";
import { PART_BYTES, UploadPace } from "./upload-pace.ts";

Object.assign(globalThis, { GPUTextureUsage: { TEXTURE_BINDING: 4, COPY_DST: 2 } });

// A texture of one level of 1024 x 1024 texels in 256 rows of blocks, `parts` parts large.
function textureOf(parts: number): TextureData {
  const bytesPerRow = (PART_BYTES * parts) / 256;
  const data = new Uint8Array(bytesPerRow * 256);
  const level = { width: 1024, height: 1024, data, bytesPerRow, rowsPerImage: 256 };
  return { format: "bc7-rgba-unorm", levels: [level] };
}

// What was done in order: each write's layer, first row and height in texels, or a wait for the GPU.
async function uploaded(...layers: [TextureData, ...TextureData[]]): Promise<string[]> {
  const done: string[] = [];
  const writeTexture = (to: { origin: number[] }, _data: object, _layout: object, size: number[]) =>
    done.push(`${to.origin[2]}: ${to.origin[1]}+${size[1]}`);
  const queue = { writeTexture, onSubmittedWorkDone: async () => void done.push("wait") };
  const device = { createTexture: () => ({}), queue } as unknown as GPUDevice;
  await writeInParts(device, textureUpload(device, ...layers), new UploadPace());
  return done;
}

test("a texture is written in whole rows, one part below the other, each once the last is done", async () => {
  assert.deepEqual(await uploaded(textureOf(2)), ["0: 0+512", "wait", "0: 512+512", "wait"]);
});

test("small ones follow each other without a wait until they are a part together", async () => {
  const half = textureOf(0.5);
  assert.deepEqual(await uploaded(half, half, half), [
    "0: 0+1024",
    "1: 0+1024",
    "wait",
    "2: 0+1024",
  ]);
});
