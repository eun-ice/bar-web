// Makes the snapshots that let a skirmish start without its load (docs/site.md), into the site's
// content/snapshots/<engine package>/, which goes to the data host as it is. Each is tried: a
// second page must find it, go on from it and play.
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import type { Page } from "playwright-core";
import {
  fetchEngine,
  writeEngineManifest,
  writeEngineScripts,
} from "../../../pages/site/engine-site.ts";
import { launchHeadless } from "./browser.ts";
import { addSnapshot } from "./snapshot-store.ts";
import { startServer } from "./static-server.ts";

const USAGE = `usage: browser-test.sh --make-snapshots [options] <site> <engine package> [setup...]
  <site>     a site folder of browser-replay.sh --skirmish --site-only
  <engine package>  the package's folder (package-engine.sh)
  <setup>    an address of the skirmish page, such as "wasm=64&map=pinewood&teams=1v1"; what it
             leaves out is the page's default. Default: the list in pages/snapshot/setups.json
  --quality <n>   Brotli's, 0 to 11 (default 11)
  --port <n>      port to serve the site on (default 8190)
  --profile <dir> browser profile, which keeps the game's files (default <site>/../snapshot-profile)`;

const PAGE = "tests/browser/pages/snapshot/index.html";
const PAGE_FOLDER = fileURLToPath(new URL("../pages/snapshot", import.meta.url));
const RUN_MS = 300_000;
const SETUPS = new URL("../pages/snapshot/setups.json", import.meta.url);

interface PageResult {
  error?: string;
  steps?: Record<string, number>;
}

function options() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      quality: { type: "string", default: "11" },
      port: { type: "string", default: "8190" },
      profile: { type: "string" },
    },
  });
  const [site, packageFolder, ...setups] = positionals;
  if (!site || !packageFolder) throw new Error(USAGE);
  const enginePackage = basename(resolve(packageFolder));
  return {
    site: resolve(site),
    enginePackage,
    packageFolder: resolve(packageFolder),
    manifest: `/engine/${enginePackage}/manifest.json`,
    folder: join(resolve(site), "content/snapshots", enginePackage),
    setups: setups.length > 0 ? setups : (JSON.parse(readFileSync(SETUPS, "utf8")) as string[]),
    quality: Number(values.quality),
    port: Number(values.port),
    profile: resolve(values.profile ?? join(site, "../snapshot-profile")),
  };
}

type Options = ReturnType<typeof options>;

// The page of this tool, and the package as a site's build has it.
async function layOut({ site, enginePackage, packageFolder, port }: Options): Promise<void> {
  const page = join(site, dirname(PAGE));
  mkdirSync(dirname(page), { recursive: true });
  if (!existsSync(page)) symlinkSync(PAGE_FOLDER, page);
  const stored = join(site, "data/engine", enginePackage);
  mkdirSync(join(site, "data/engine"), { recursive: true });
  if (!existsSync(stored)) symlinkSync(packageFolder, stored);
  rmSync(join(site, "engine", enginePackage), { recursive: true, force: true });
  const address = `http://127.0.0.1:${port}/data/engine/${enginePackage}/`;
  const engine = await fetchEngine(address);
  writeEngineManifest(site, writeEngineScripts(site, engine), engine.manifest, address);
}

async function resultOf(page: Page): Promise<PageResult> {
  await page.waitForFunction("window.result !== undefined", undefined, { timeout: RUN_MS });
  const result = (await page.evaluate("window.result")) as PageResult;
  if (result.error) throw new Error(result.error);
  return result;
}

async function open(page: Page, { port, manifest }: Options, mode: string, setup: string) {
  const address = `http://127.0.0.1:${port}/${PAGE}?mode=${mode}&manifest=${manifest}&${setup}`;
  const answer = await page.goto(address);
  if (!answer?.ok()) throw new Error(`${address}: ${answer?.status()}`);
}

async function take(page: Page, options: Options, setup: string, imagePath: string) {
  const download = page.waitForEvent("download", { timeout: RUN_MS });
  download.catch(() => {}); // a failed page says why
  await open(page, options, "take", setup);
  await resultOf(page);
  await (await download).saveAs(imagePath);
}

async function tryOut(page: Page, options: Options, setup: string): Promise<number> {
  await open(page, options, "resume", setup);
  const { steps } = await resultOf(page);
  if (steps?.["snapshot-read"] === undefined) throw new Error("the page did not use the snapshot");
  return steps.interface ?? 0;
}

async function make(page: Page, options: Options, setup: string): Promise<void> {
  const imagePath = join(options.profile, "engine.snap");
  console.log(`==> ${setup}`);
  await take(page, options, setup, imagePath);
  const { file, bytes } = await addSnapshot(options.folder, imagePath, options.quality);
  rmSync(imagePath);
  console.log(`    ${join(options.folder, file)}, ${(bytes / 1e6).toFixed(1)} MB`);
  console.log(`    ready ${await tryOut(page, options, setup)} ms after the page's start`);
}

async function main(): Promise<void> {
  const chosen = options();
  mkdirSync(chosen.profile, { recursive: true });
  const server = await startServer(chosen.site, chosen.port);
  const session = await launchHeadless({ profile: chosen.profile });
  try {
    await layOut(chosen);
    for (const setup of chosen.setups) await make(session.page, chosen, setup);
  } finally {
    await session.close();
    await server.close();
  }
}

await main();
