// Textures' levels (texture-data.ts) uploaded to WebGPU, at once or part by part.
import {
  copyExtent,
  type TextureData,
  type TextureLevelData,
  textureSize,
} from "../../../scene/dist/index.js";

/** A texture made, and what is still to be written to it: each step of `writes` writes a part and gives its bytes. */
export interface Upload {
  texture: GPUTexture;
  writes: Iterable<number>;
}

// Chrome keeps the buffers of large uploads for the next ones, up to 64 MB for as long as the page
// lives. Parts of this size share one of 2 MB. While that is full the page would stand still until
// the GPU has caught up, so a part follows only once the one before is done.
export const PART_BYTES = 1 << 20;

/** Writes all of it now. */
export function writeAtOnce({ texture, writes }: Upload): GPUTexture {
  for (const _part of writes);
  return texture;
}

/** Writes the parts as the GPU gets done with the last ones: resolves once the texture is whole. */
export async function writeInParts(device: GPUDevice, upload: Upload): Promise<GPUTexture> {
  let written = 0;
  for (const bytes of upload.writes) {
    written += bytes;
    if (written < PART_BYTES) continue;
    await device.queue.onSubmittedWorkDone();
    written = 0;
  }
  return upload.texture;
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

function* layerWrites(
  queue: GPUQueue,
  texture: GPUTexture,
  layers: TextureData[],
): Generator<number> {
  for (const [layer, { format, levels }] of layers.entries()) {
    for (const [mipLevel, level] of levels.entries()) {
      yield* levelWrites(queue, { texture, mipLevel }, layer, level, copyExtent(format, level));
    }
  }
}

/** One level of one layer, a part of whole rows at a time. */
export function* levelWrites(
  queue: GPUQueue,
  to: { texture: GPUTexture; mipLevel: number },
  layer: number,
  { data, bytesPerRow, rowsPerImage }: Omit<TextureLevelData, "width" | "height">,
  [width, height]: readonly [number, number],
): Generator<number> {
  const most = Math.max(1, Math.floor(PART_BYTES / bytesPerRow));
  const texelsPerRow = height / rowsPerImage;
  for (let first = 0; first < rowsPerImage; first += most) {
    const rows = Math.min(most, rowsPerImage - first);
    queue.writeTexture(
      { ...to, origin: [0, first * texelsPerRow, layer] },
      data.subarray(first * bytesPerRow, (first + rows) * bytesPerRow),
      { bytesPerRow, rowsPerImage: rows },
      [width, rows * texelsPerRow],
    );
    yield rows * bytesPerRow;
  }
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
