// The ground's textures beyond the minimap, on the GPU (render interface v6's
// ground record names them; the page reads and arranges them): the map's tiles at
// full resolution as pages of a BC1 texture array, the splat distribution, the
// four splat detail normal textures as one array, the map-wide blend normals and
// the map's specular texture.
// Whatever is missing is a 1x1 placeholder and its flag in the uniforms is off;
// the terrain shader (shaders/terrain.wgsl) does what the engine's SMF
// shader does with what is there.
import {
  blockOf,
  copyExtent,
  GROUND_UNIFORM_BYTES,
  GroundBlock,
  type GroundTextures,
  groundBytes,
  type TextureData,
  type TileArray,
  tileShape,
} from "../../../scene/dist/index.js";
import {
  levelWrites,
  textureUpload,
  type Upload,
  writeAtOnce,
  writeInParts,
} from "../backend/textures.ts";
import { UploadPace } from "../backend/upload-pace.ts";

export class GroundGpu {
  readonly uniforms: GPUBuffer;
  private textures: GPUTexture[] = [];
  private views: GPUTextureView[] = [];
  /** The specular texture's view (bound after the ground's normals). */
  specularView!: GPUTextureView;
  private readonly device: GPUDevice;
  private readonly block = new GroundBlock();
  private readonly prepared = new WeakMap<GroundTextures, GPUTexture[]>(); // for set to take
  private readonly pace = new UploadPace();
  private on = true;
  bytes = 0;

  constructor(device: GPUDevice) {
    this.device = device;
    this.uniforms = device.createBuffer({
      size: GROUND_UNIFORM_BYTES,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    this.set(null);
  }

  /** The views the terrain binds: tiles, distribution, splat normals, blend normals. */
  get resources(): GPUTextureView[] {
    return this.views;
  }

  /** Brings the textures over ahead of their set, without a long stop. */
  async prepare(ground: GroundTextures): Promise<void> {
    const textures = [];
    for (const upload of groundUploads(this.device, ground)) {
      textures.push(await writeInParts(this.device, upload, this.pace));
    }
    this.prepared.set(ground, textures);
  }

  // The old textures go only once the new ones are made: a texture that fails
  // to upload leaves the ground as it was, not bound to destroyed textures.
  set(ground: GroundTextures | null): void {
    const old = this.textures;
    const made =
      (ground && this.prepared.get(ground)) ?? groundUploads(this.device, ground).map(writeAtOnce);
    const [tiles, distribution, normals, blend, specular] = made as FiveTextures;
    this.textures = [tiles, distribution, normals, blend, specular];
    for (const t of old) t.destroy();
    this.specularView = specular.createView();
    const array: GPUTextureViewDescriptor = { dimension: "2d-array" };
    this.views = [tiles.createView(array), distribution.createView(), normals.createView(array)];
    this.views.push(blend.createView());
    this.block.set(ground);
    this.writeUniforms();
    this.bytes = ground ? groundBytes(ground) : 0;
  }

  /** Whether the textures are drawn (off: the minimap alone, the textures kept). */
  get enabled(): boolean {
    return this.on;
  }

  set enabled(on: boolean) {
    this.on = on;
    this.writeUniforms();
  }

  private writeUniforms(): void {
    this.device.queue.writeBuffer(this.uniforms, 0, this.block.bytes(this.on));
  }
}

type FiveTextures = [GPUTexture, GPUTexture, GPUTexture, GPUTexture, GPUTexture];

// Tiles, distribution, splat normals, blend normals and specular.
function groundUploads(device: GPUDevice, ground: GroundTextures | null): Upload[] {
  const one = (texture: TextureData | null | undefined) =>
    texture ? textureUpload(device, texture) : placeholder(device);
  const normals = ground?.splatNormals;
  return [
    ground?.tiles ? tileUpload(device, ground.tiles) : placeholder(device),
    one(ground?.distribution),
    normals ? normalsUpload(device, normals) : placeholder(device, 4),
    one(ground?.blendNormals),
    one(ground?.specular),
  ];
}

function normalsUpload(device: GPUDevice, [first, ...others]: TextureData[]): Upload {
  if (!first?.levels[0]) throw new Error("an array texture without layers");
  return textureUpload(device, first, ...others);
}

function tileUpload(device: GPUDevice, tiles: TileArray): Upload {
  const { format, size } = tileShape(tiles);
  const texture = device.createTexture({
    size: [size, size, tiles.pagesX * tiles.pagesZ],
    format,
    mipLevelCount: tiles.levels.length,
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  return { texture, writes: tileWrites(device.queue, texture, tiles) };
}

// A level's pages follow each other in its bytes.
function tileWrites(queue: GPUQueue, texture: GPUTexture, tiles: TileArray): Upload["writes"] {
  const { format, size } = tileShape(tiles);
  const block = blockOf(format);
  return function* (pace) {
    for (const [mipLevel, data] of tiles.levels.entries()) {
      const texels = Math.max(1, size >> mipLevel);
      const extent = copyExtent(format, { width: texels, height: texels });
      const bytesPerRow = (extent[0] / block.width) * block.bytes;
      const rowsPerImage = extent[1] / block.height;
      const pageBytes = bytesPerRow * rowsPerImage;
      for (let page = 0; page < tiles.pagesX * tiles.pagesZ; page++) {
        const level = {
          data: data.subarray(page * pageBytes, (page + 1) * pageBytes),
          bytesPerRow,
          rowsPerImage,
        };
        yield* levelWrites(queue, { texture, mipLevel }, page, level, extent)(pace);
      }
    }
  };
}

// A white 1x1 texture with `layers` layers.
function placeholder(device: GPUDevice, layers = 1): Upload {
  const texture = device.createTexture({
    size: [1, 1, layers],
    format: "rgba8unorm",
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  for (let z = 0; z < layers; z++)
    device.queue.writeTexture(
      { texture, origin: [0, 0, z] },
      Uint8Array.of(255, 255, 255, 255),
      {},
      [1, 1, 1],
    );
  return { texture, writes: () => [] };
}
