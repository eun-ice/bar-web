import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { brotliDecompressSync, crc32, gzipSync } from "node:zlib";
import { buildS3o } from "../../../../renderer/ts/assets/src/testing/fixtures.ts";
import { engineModel } from "./engine-model.ts";
import { makeEngineModels } from "./engine-models.ts";

const md5Of = (bytes: Uint8Array) => createHash("md5").update(bytes).digest("hex");
const [tank, legtank] = ["tank", "legtank"].map((name) => buildS3o({ root: { name } })) as [
  Uint8Array,
  Uint8Array,
];
const FILES = [
  { name: "objects3d/tank.s3o", md5: md5Of(tank), size: tank.length },
  { name: "objects3d/legtank.S3O", md5: md5Of(legtank), size: legtank.length },
  { name: "units/tank.lua", md5: "script", size: 3 },
];
const GROUPS = {
  code: ["script"],
  models: [md5Of(tank)],
  legion: [md5Of(legtank)],
  rest: [],
  others: [],
};

test("each group's models are packed as the engine keeps them, named by the whole ones", async () => {
  const pool = new Map([tank, legtank].map((bytes) => [md5Of(bytes), gzipSync(bytes)]));
  const kept = new Map<string, Uint8Array>();
  const { models, legion } = await makeEngineModels(FILES, GROUPS, {
    read: async (md5) => pool.get(md5) as Uint8Array,
    put: async (path, bytes) => kept.set(path, bytes),
  });
  const slim = engineModel(tank);
  assert.deepEqual(models.files, {
    [md5Of(tank)]: { md5: md5Of(slim), crc32: crc32(slim), size: slim.length },
  });
  assert.deepEqual(Object.keys(legion.files), [md5Of(legtank)]);
  const sent = kept.get(`packs/${models.packs[0]?.sha256}.pack.br`) as Uint8Array;
  assert.deepEqual(new Uint8Array(brotliDecompressSync(sent)), new Uint8Array(slim));
});
