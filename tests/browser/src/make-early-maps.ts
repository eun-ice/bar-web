// Makes the maps that a skirmish shows while its engine loads, into the site's
// content folder or --out, from where bar-main's ops early-maps takes them to the data host.
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import type { Page } from "playwright-core";
import { knownPackage, PINNED_GAME } from "../../../pages/player/data/pinned-game.mjs";
import { launchHeadless } from "./browser.ts";
import { addEarlyMap, type Captured } from "./early-map-store.ts";
import { startServer } from "./static-server.ts";

const USAGE = `usage: browser-test.sh --make-early-maps [options] <site> [map...]
  <site>     a site folder of browser-replay.sh --skirmish --site-only
  <map>      a map as the skirmish page's map= names it (default: the page's own)
  --out <dir>     the content folder written to (default <site>/content)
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
  const { compactBlockCopy, RenderInterface } = await import(scene);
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
    layout: RenderInterface.LAYOUT_VERSION as number,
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
    options: {
      port: { type: "string", default: "8190" },
      profile: { type: "string" },
      out: { type: "string" },
    },
  });
  const [site, ...maps] = positionals;
  if (!site) throw new Error(USAGE);
  const out = resolve(values.out ?? join(site, "content"));
  const md5 = knownPackage(PINNED_GAME) as string; // the page plays this version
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
      console.log(`==> ${captured.map}: ${addEarlyMap(out, md5, captured)} in ${out}`);
    }
  } finally {
    await session.close();
    await server.close();
  }
}

await main();
