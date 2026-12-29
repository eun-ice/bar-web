import assert from "node:assert/strict";
import { test } from "node:test";
import type { TextureData } from "../../../scene/dist/index.js";
import { PART_BYTES, uploadInParts } from "./textures.ts";

Object.assign(globalThis, { GPUTextureUsage: { TEXTURE_BINDING: 4, COPY_DST: 2 } });

// A texture of one level of 1024 x 1024 texels in 256 rows of blocks, `parts` parts large.
function textureOf(parts: number): TextureData {
  const bytesPerRow = (PART_BYTES * parts) / 256;
  const data = new Uint8Array(bytesPerRow * 256);
  const level = { width: 1024, height: 1024, data, bytesPerRow, rowsPerImage: 256 };
  return { format: "bc7-rgba-unorm", levels: [level] };
}

// What was done in order: each write's first row and height in texels, or a wait for the GPU.
async function uploaded(parts: number): Promise<string[]> {
  const done: string[] = [];
  const writeTexture = (to: { origin: number[] }, _data: object, _layout: object, size: number[]) =>
    done.push(`${to.origin[1]}+${size[1]}`);
  const queue = { writeTexture, onSubmittedWorkDone: async () => void done.push("done") };
  const device = { createTexture: () => ({}), queue } as unknown as GPUDevice;
  await uploadInParts(device, textureOf(parts));
  return done;
}

test("a texture is written in whole rows, one part below the other, each once the last is done", async () => {
  assert.deepEqual(await uploaded(2), ["0+512", "done", "512+512", "done"]);
});

test("one that is a single part is written at once", async () => {
  assert.deepEqual(await uploaded(1), ["0+1024", "done"]);
});
