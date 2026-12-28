// Makes the maps that a skirmish shows while its engine loads, into the site's
// content/early-maps/, which goes to the data host as it is.
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import type { Page } from "playwright-core";
import { EARLY_FOLDER } from "../../../pages/player/early/early-map.mjs";
import { launchHeadless } from "./browser.ts";
import { addEarlyMap, type Captured } from "./early-map-store.ts";
import { startServer } from "./static-server.ts";

const USAGE = `usage: browser-test.sh --make-early-maps [options] <site> [map...]
  <site>     a site folder of browser-replay.sh --skirmish --site-only
  <map>      a map as the skirmish page's map= names it (default: the page's own)
  --port <n>      port to serve the site on (default 8190)
  --profile <dir> browser profile, which keeps the game's files (default <site>/../early-profile)`;

const PAGE = "pages/player/skirmish/index.html?manifest=/manifest.json&start=1&early=0";
const LOAD_MS = 300_000;

// Runs in the page once the player can place a start. Bytes come back in base64.
async function readGame() {
  const page = globalThis as unknown as {
    // biome-ignore lint/suspicious/noExplicitAny: the page's handles for scripts
    ui: any;
    skirmish: { ask(request: string): Promise<string> };
  };
  const scene = "/renderer/ts/scene/dist/index.js";
  const { compactBlockCopy } = await import(scene);
  const { viewer } = page.ui;
  const { buffer, blockOffset } = viewer.reader;
  const text = (bytes: Uint8Array) =>
    new Promise<string>((done) => {
      const reader = new FileReader();
      reader.onload = () => done(String(reader.result).replace(/^[^,]*,/, ""));
      reader.readAsDataURL(new Blob([bytes as Uint8Array<ArrayBuffer>]));
    });
  return {
    map: viewer.map.name as string,
    block: await text(compactBlockCopy(buffer, blockOffset, { beforeStart: true })),
    smf: await text(await viewer.fetchAsset(viewer.map.fileName)),
    mapinfo: await text(await viewer.findAsset("mapinfo.lua")),
    spots: JSON.parse(await page.skirmish.ask("spots")),
    boxes: JSON.parse(await page.skirmish.ask("startboxes")).boxes,
  };
}

const bytesOf = (base64: string) => new Uint8Array(Buffer.from(base64, "base64"));

async function capture(page: Page, address: string): Promise<Captured> {
  await page.goto(address);
  await page.waitForFunction(
    "window.result?.error || document.querySelector('.start-panel:not([hidden])')",
    undefined,
    { timeout: LOAD_MS },
  );
  const error = await page.evaluate("window.result?.error");
  if (error) throw new Error(String(error));
  const { block, smf, mapinfo, ...told } = await page.evaluate(readGame);
  return { ...told, block: bytesOf(block), smf: bytesOf(smf), mapinfo: bytesOf(mapinfo) };
}

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { port: { type: "string", default: "8190" }, profile: { type: "string" } },
  });
  const [site, ...maps] = positionals;
  if (!site) throw new Error(USAGE);
  const folder = join(resolve(site), "content", EARLY_FOLDER);
  const server = await startServer(resolve(site), Number(values.port));
  const session = await launchHeadless({
    profile: resolve(values.profile ?? join(site, "../early-profile")),
  });
  try {
    for (const map of maps.length > 0 ? maps : [null]) {
      const query = map ? `&map=${encodeURIComponent(map)}` : "";
      const captured = await capture(
        session.page,
        `http://127.0.0.1:${values.port}/${PAGE}${query}`,
      );
      addEarlyMap(folder, captured);
      console.log(`==> ${captured.map} into ${folder}`);
    }
  } finally {
    await session.close();
    await server.close();
  }
}

await main();
