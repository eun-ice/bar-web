import assert from "node:assert/strict";
import { test } from "node:test";
import { sdpBytes } from "../../../tests/fixtures/player/replay-files.mjs";
import { packageOf, parseSdp, poolFiles, poolPath, withFilesReplaced } from "./rapid.mjs";

const A = "0123456789abcdef0123456789abcdef";
const B = "fedcba9876543210fedcba9876543210";

const versions = [
  "byar:git:e1cb,1fc9fa2b7dea1562a1d6839cdd92ef49,,Beyond All Reason test-32071-e1cbffe",
  "byar:test,ee4273a7c6d4469932e10dcb26a840a1,,Beyond All Reason test-32096-66fbac2",
  "byar:pr-1,3c4bc7083e8563592932d2e5b38d43b2,Beyond All Reason Assets test-7,Beyond All Reason pr-1",
].join("\n");

test("a game version's package comes from versions.gz", () => {
  assert.equal(
    packageOf(versions, "Beyond All Reason test-32096-66fbac2"),
    "ee4273a7c6d4469932e10dcb26a840a1",
  );
});

test("an unknown version or one with dependencies is refused", () => {
  assert.throws(() => packageOf(versions, "Beyond All Reason test-1"), /no rapid package/);
  assert.throws(() => packageOf(versions, "Beyond All Reason pr-1"), /depends on/);
});

test("pool files live under their md5", () => {
  assert.equal(poolPath(A), "pool/01/23456789abcdef0123456789abcdef.gz");
});

test("an .sdp lists name, md5, CRC-32 and size of each file", () => {
  const files = [
    { name: "modinfo.lua", md5: A, crc32: 0xdeadbeef, size: 120 },
    { name: "units/arm/armcom.lua", md5: B, crc32: 7, size: 70_000 },
  ];
  assert.deepEqual(parseSdp(sdpBytes(files)), files);
});

test("an .sdp with a file replaced names the other content under the same names", () => {
  const lua = { name: "a.lua", md5: A, crc32: 1, size: 5 };
  const model = { name: "objects3d/a.s3o", md5: B, crc32: 2, size: 900 };
  const file = { md5: "ab".repeat(16), crc32: 0xfffffffe, size: 90 };
  const sdp = sdpBytes([lua, model, { ...model, name: "objects3d/b.s3o" }]);
  assert.deepEqual(parseSdp(withFilesReplaced(sdp, { [B]: file })), [
    lua,
    { ...file, name: "objects3d/a.s3o" },
    { ...file, name: "objects3d/b.s3o" },
  ]);
  assert.equal(parseSdp(sdp)[1].md5, B);
});

test("files with the same content share one pool file", () => {
  const files = [
    { name: "a.lua", md5: A, crc32: 0, size: 1 },
    { name: "b.lua", md5: A, crc32: 0, size: 1 },
    { name: "c.lua", md5: B, crc32: 0, size: 2 },
  ];
  assert.deepEqual(
    poolFiles(files).map((f) => f.path),
    [poolPath(A), poolPath(B)],
  );
});
