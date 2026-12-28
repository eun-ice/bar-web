// A game version's models as the engine keeps them (engine-model.ts), in packs of their own, for
// the pack list's `engineModels` (pages/player/data/bundles.mjs).
import { createHash } from "node:crypto";
import { crc32 } from "node:zlib";
import type {
  EngineModelGroup,
  EngineModels,
  PackGroup,
  SmallerFile,
} from "../../../../pages/player/data/bundles.mjs";
import { packPath } from "../../../../pages/player/data/bundles.mjs";
import { engineModel } from "./engine-model.ts";
import type { GameFile } from "./groups.ts";
import { contentOf, type PackStore, packOf } from "./make.ts";

const isS3o = ({ name, size }: GameFile) => size > 0 && name.toLowerCase().endsWith(".s3o");

const fileOf = (bytes: Uint8Array): SmallerFile => ({
  md5: createHash("md5").update(bytes).digest("hex"),
  crc32: crc32(bytes),
  size: bytes.length,
});

/** One group's: far less than a pack holds (make.ts PACK_BYTES), so they are one pack. */
async function modelsOf(files: GameFile[], store: PackStore): Promise<EngineModels> {
  const models: Record<string, SmallerFile> = {};
  const contents = new Map<string, Uint8Array>();
  for (const { md5 } of files) {
    const model = engineModel(contentOf(md5, await store.read(md5)));
    models[md5] = fileOf(model);
    contents.set(models[md5].md5, model);
  }
  if (contents.size === 0) return { packs: [], files: {} };
  const { pack, sent } = await packOf([...contents]);
  await store.put(packPath(pack.sha256), sent);
  return { packs: [pack], files: models };
}

/** The models of the version's groups (groups.ts) that a game opens while it loads. */
export async function makeEngineModels(
  files: GameFile[],
  groups: Record<PackGroup, string[]>,
  store: PackStore,
): Promise<Record<EngineModelGroup, EngineModels>> {
  const s3o = new Map(files.filter(isS3o).map((file) => [file.md5, file]));
  const inGroup = (group: EngineModelGroup) => groups[group].flatMap((md5) => s3o.get(md5) ?? []);
  return {
    models: await modelsOf(inGroup("models"), store),
    legion: await modelsOf(inGroup("legion"), store),
  };
}
