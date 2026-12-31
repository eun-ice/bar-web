import assert from "node:assert/strict";
import { test } from "node:test";
import { buildOf } from "./engine-name.mjs";

test("an engine's address names its build, with or without its pack's hash", () => {
  const build = "2026.09.03-i18-f054ce180601";
  assert.equal(buildOf(`https://site.example/engine/${build}/manifest.json`), build);
  assert.equal(buildOf(`/engine/${build}-WPGZ77EY/manifest.json`), build);
  assert.equal(buildOf("/manifest.json"), undefined);
});
