// Textures' levels (texture-data.ts) uploaded to WebGPU, at once or part by part.
import {
  copyExtent,
  type TextureData,
  type TextureLevelData,
  textureSize,
} from "../../../scene/dist/index.js";
import type { UploadPace } from "./upload-pace.ts";

/** Writes a texture, each step a part of at most `pace.partBytes` (or one row), whose bytes it gives. */
type Writes = (pace: { partBytes: number }) => Iterable<number>;

/** A texture made, and what is still to be written to it. */
export interface Upload {
  texture: GPUTexture;
  writes: Writes;
}

/** Writes all of it now. */
export function writeAtOnce({ texture, writes }: Upload): GPUTexture {
  for (const _part of writes({ partBytes: Number.POSITIVE_INFINITY }));
  return texture;
}

/** Writes the parts as the GPU gets done with the last ones: resolves once the texture is whole. */
export async function writeInParts(
  device: GPUDevice,
  { texture, writes }: Upload,
  pace: UploadPace,
): Promise<GPUTexture> {
  let written = 0;
  for (const bytes of writes(pace)) {
    written += bytes;
    if (written < pace.partBytes) continue;
    await pace.wait(device.queue.onSubmittedWorkDone());
    written = 0;
  }
  return texture;
}

/** The textures, all of the first one's size and format, as the layers of one. */
export function textureUpload(
  device: GPUDevice,
  first: TextureData,
  ...others: TextureData[]
): Upload {
  const layers = [first, ...others];
  const texture = device.createTexture({
    size: [...textureSize(first), layers.length],
    format: first.format,
    mipLevelCount: first.levels.length,
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  return { texture, writes: layerWrites(device.queue, texture, layers) };
}

export function uploadTexture(device: GPUDevice, texture: TextureData): GPUTexture {
  return writeAtOnce(textureUpload(device, texture));
}

function layerWrites(queue: GPUQueue, texture: GPUTexture, layers: TextureData[]): Writes {
  return function* (pace) {
    for (const [layer, { format, levels }] of layers.entries()) {
      for (const [mipLevel, level] of levels.entries()) {
        const extent = copyExtent(format, level);
        yield* levelWrites(queue, { texture, mipLevel }, layer, level, extent)(pace);
      }
    }
  };
}

/** One level of one layer, a part of whole rows at a time. */
export function levelWrites(
  queue: GPUQueue,
  to: { texture: GPUTexture; mipLevel: number },
  layer: number,
  { data, bytesPerRow, rowsPerImage }: Omit<TextureLevelData, "width" | "height">,
  [width, height]: readonly [number, number],
): Writes {
  const texelsPerRow = height / rowsPerImage;
  return function* (pace) {
    for (let first = 0, rows = 0; first < rowsPerImage; first += rows) {
      const most = Math.max(1, Math.floor(pace.partBytes / bytesPerRow));
      rows = Math.min(most, rowsPerImage - first);
      queue.writeTexture(
        { ...to, origin: [0, first * texelsPerRow, layer] },
        data.subarray(first * bytesPerRow, (first + rows) * bytesPerRow),
        { bytesPerRow, rowsPerImage: rows },
        [width, rows * texelsPerRow],
      );
      yield rows * bytesPerRow;
    }
  };
}

/** A trilinear sampler, clamped at the edges or repeated, with up to `maxAnisotropy` samples. */
export function linearSampler(
  device: GPUDevice,
  address: GPUAddressMode = "clamp-to-edge",
  maxAnisotropy = 1,
): GPUSampler {
  return device.createSampler({
    magFilter: "linear",
    minFilter: "linear",
    mipmapFilter: "linear",
    addressModeU: address,
    addressModeV: address,
    maxAnisotropy,
  });
}
