// Compares a skirmish that goes on from a snapshot with ones that loaded (docs/site.md): the
// pictures once the map shows and after 10 s of play. Writes them and the engine's logs to a
// folder and names the places to look at: trees in the wind, the music's title and the AI's name
// differ by chance, and more loads leave out more of that.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";
import type { Browser, BrowserContextOptions, Page } from "playwright-core";
import { NAME_KEY } from "../../../pages/player/spectate/player-name.mjs";
import { ACCEPTED_KEY } from "../../../pages/player/viewer/download-notice.mjs";
import { launchHeadless } from "./browser.ts";
import { differences, type Picture, type Region } from "./picture-difference.ts";

const USAGE = `usage: browser-test.sh --compare-starts [options] <address of the skirmish page>
  --size <w>x<h>       the window (default 1280x720)
  --phone              a touch screen of that size
  --setting <key=text> one of BAR's settings the player has kept, such as ui_scale_user=1.2 (repeatable)
  --name <name>        the player's name (default Visitor, which no snapshot has)
  --loads <n>          games that load, which show what is chance (default 2)
  --out <dir>          folder for the pictures and logs (default ./compare-starts)`;

const START_MS = 240_000;
const PLAY_MS = 180_000;
const SETTLE_MS = 5_000; // the panels' pictures and the map's finer textures come after the map
const FRAMES = 300; // 10 s of play
const MOMENTS = ["start", "played"] as const;
type Shots = Record<(typeof MOMENTS)[number], Buffer>;

function options() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      size: { type: "string", default: "1280x720" },
      phone: { type: "boolean", default: false },
      setting: { type: "string", multiple: true, default: [] },
      name: { type: "string", default: "Visitor" },
      loads: { type: "string", default: "2" },
      out: { type: "string", default: "compare-starts" },
    },
  });
  const [address] = positionals;
  const [width, height] = values.size.split("x").map(Number);
  if (!address || !width || !height) throw new Error(USAGE);
  return {
    address,
    viewport: { width, height },
    phone: values.phone,
    config: Object.fromEntries(values.setting.map((s) => s.split(/=(.*)/s).slice(0, 2))),
    name: values.name,
    loads: Number(values.loads),
    out: resolve(values.out),
  };
}

type Options = ReturnType<typeof options>;

function addressOf(address: string, fromSnapshot: boolean): string {
  const url = new URL(address);
  url.searchParams.set("start", "1");
  url.searchParams.set("snapshots", fromSnapshot ? "1" : "0");
  return url.href;
}

// A first visit, in a context of its own. The owner of a phone has agreed to the download.
async function visit(
  browser: Browser,
  userAgent: string,
  { viewport, phone, config, name }: Options,
) {
  const touch: BrowserContextOptions = phone ? { isMobile: true, hasTouch: true } : {};
  const context = await browser.newContext({ viewport, userAgent, ...touch });
  const kept = JSON.stringify({ config, widgetData: null });
  const stored = { "bar-web.bar-config": kept, [ACCEPTED_KEY]: "1", [NAME_KEY]: name };
  await context.addInitScript((entries) => Object.assign(localStorage, entries), stored);
  return context;
}

// What the skirmish page shows to scripts.
interface PageState {
  result?: { error?: string };
  ui?: { log: string[]; phases: { phase: string }[]; viewer: { units: { frame: number } } };
}

const errorOf = (page: Page) =>
  page.evaluate(() => (globalThis as unknown as PageState).result?.error);

const phasesOf = (page: Page) =>
  page.evaluate(
    () => (globalThis as unknown as PageState).ui?.phases.map(({ phase }) => phase) ?? [],
  );

const engineLogOf = (page: Page) =>
  page.evaluate(() => (globalThis as unknown as PageState).ui?.log ?? []);

async function gameShown(page: Page, fromSnapshot: boolean): Promise<void> {
  const shownOrFailed = () => {
    const { result, ui } = globalThis as unknown as PageState;
    return result?.error || ui?.phases.some(({ phase }) => phase === "shown");
  };
  await page.waitForFunction(shownOrFailed, undefined, { timeout: START_MS });
  const error = await errorOf(page);
  if (error) throw new Error(error);
  if ((await phasesOf(page)).includes("snapshot-read") !== fromSnapshot)
    throw new Error(fromSnapshot ? "the page did not use a snapshot" : "the page used a snapshot");
}

async function play(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Ready", exact: true }).click();
  const played = (frames: number) =>
    ((globalThis as unknown as PageState).ui?.viewer.units.frame ?? 0) >= frames;
  await page.waitForFunction(played, FRAMES, { timeout: PLAY_MS });
}

async function shotsOf(page: Page, fromSnapshot: boolean): Promise<Shots> {
  await gameShown(page, fromSnapshot);
  await sleep(SETTLE_MS);
  const start = await page.screenshot();
  await play(page);
  return { start, played: await page.screenshot() };
}

async function runStart(
  browser: Browser,
  userAgent: string,
  chosen: Options,
  name: string,
): Promise<Shots> {
  const fromSnapshot = name === "snapshot";
  const context = await visit(browser, userAgent, chosen);
  const page = await context.newPage();
  const lines: string[] = [];
  page.on("console", (message) => lines.push(message.text()));
  try {
    await page.goto(addressOf(chosen.address, fromSnapshot));
    const shots = await shotsOf(page, fromSnapshot);
    for (const moment of MOMENTS)
      writeFileSync(join(chosen.out, `${name}-${moment}.png`), shots[moment]);
    return shots;
  } finally {
    lines.push(...(await engineLogOf(page)));
    writeFileSync(join(chosen.out, `${name}.log`), `${lines.join("\n")}\n`);
    await context.close();
  }
}

// The browser decodes the picture.
async function decoded(page: Page, png: Buffer): Promise<Picture> {
  const { width, height, bytes } = await page.evaluate(
    async (address) => {
      const bitmap = await createImageBitmap(await (await fetch(address)).blob());
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("no canvas");
      context.drawImage(bitmap, 0, 0);
      const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
      return { width: bitmap.width, height: bitmap.height, bytes: Array.from(data) };
    },
    `data:image/png;base64,${png.toString("base64")}`,
  );
  return { width, height, data: bytes };
}

const described = ({ x, y, width, height }: Region) => `${width} × ${height} at ${x}, ${y}`;

async function compare(page: Page, snapshot: Shots, loaded: Shots[]): Promise<void> {
  for (const moment of MOMENTS) {
    const others = await Promise.all(loaded.map((shots) => decoded(page, shots[moment])));
    const regions = differences(await decoded(page, snapshot[moment]), others);
    console.log(`${moment}: ${regions.length} places differ`);
    for (const region of regions) console.log(`  ${described(region)}`);
  }
}

async function main(): Promise<void> {
  const chosen = options();
  mkdirSync(chosen.out, { recursive: true });
  const { browser, page, close } = await launchHeadless();
  if (!browser) throw new Error("no browser");
  try {
    const userAgent = await page.evaluate(() => navigator.userAgent);
    const start = (name: string) => runStart(browser, userAgent, chosen, name);
    const loaded: Shots[] = [];
    for (let i = 1; i <= chosen.loads; i++) loaded.push(await start(`load-${i}`));
    await compare(page, await start("snapshot"), loaded);
  } finally {
    await close();
  }
}

await main();
