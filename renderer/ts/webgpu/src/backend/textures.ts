// A texture's levels (texture-data.ts) uploaded to WebGPU.
import {
  copyExtent,
  type TextureData,
  type TextureLevelData,
  textureSize,
} from "../../../scene/dist/index.js";

function emptyTexture(device: GPUDevice, texture: TextureData): GPUTexture {
  return device.createTexture({
    size: textureSize(texture),
    format: texture.format,
    mipLevelCount: texture.levels.length,
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
}

export function uploadTexture(device: GPUDevice, texture: TextureData): GPUTexture {
  const gpu = emptyTexture(device, texture);
  texture.levels.forEach((level, mip) => {
    const layout = { bytesPerRow: level.bytesPerRow, rowsPerImage: level.rowsPerImage };
    device.queue.writeTexture(
      { texture: gpu, mipLevel: mip },
      level.data,
      layout,
      copyExtent(texture.format, level),
    );
  });
  return gpu;
}

// Chrome keeps the buffers of large uploads for the next ones, up to 64 MB for as long as the page
// lives. Parts of this size share one of 2 MB. While that is full the page would stand still until
// the GPU has caught up, so a part follows only once the one before is done.
export const PART_BYTES = 1 << 20;

/** Uploads a large texture part by part, each when the GPU is done with the last: resolves once it is whole. */
export async function uploadInParts(device: GPUDevice, texture: TextureData): Promise<GPUTexture> {
  const gpu = emptyTexture(device, texture);
  for (const [mip, level] of texture.levels.entries()) {
    const extent = copyExtent(texture.format, level);
    for (const rows of partsOf(level)) {
      writeRows(device.queue, { texture: gpu, mipLevel: mip }, level, extent, rows);
      await device.queue.onSubmittedWorkDone();
    }
  }
  return gpu;
}

interface Rows {
  first: number;
  count: number;
}

function* partsOf({ bytesPerRow, rowsPerImage }: TextureLevelData): Generator<Rows> {
  const most = Math.max(1, Math.floor(PART_BYTES / bytesPerRow));
  for (let first = 0; first < rowsPerImage; first += most) {
    yield { first, count: Math.min(most, rowsPerImage - first) };
  }
}

function writeRows(
  queue: GPUQueue,
  to: GPUTexelCopyTextureInfo,
  { data, bytesPerRow, rowsPerImage }: TextureLevelData,
  [width, height]: readonly [number, number],
  { first, count }: Rows,
): void {
  const texelsPerRow = height / rowsPerImage;
  queue.writeTexture(
    { ...to, origin: [0, first * texelsPerRow] },
    data.subarray(first * bytesPerRow, (first + count) * bytesPerRow),
    { bytesPerRow, rowsPerImage: count },
    [width, count * texelsPerRow],
  );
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
