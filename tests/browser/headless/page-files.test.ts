// The pages of a built site, under its policy, when one of their own files does not come
// (pages/ui/page-files.mjs): a page loads again by itself and then says so, with a button.
// PAGE_FILES_ENGINES=chromium,firefox,webkit runs it in the others too, where they are installed.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import type { Page } from "playwright-core";
import { buildSite } from "../../../pages/site/build-site.ts";
import { parseHeaders } from "../../../pages/site/site-headers.ts";
import { type Engine, launchHeadless } from "../src/browser.ts";
import { type StaticServer, startServer } from "../src/static-server.ts";

const REPO = new URL("../../../", import.meta.url).pathname;
const LOBBY = "/lobby?asked=1#kept";
const SCRIPT = /\/spectate\/spectate-page-\w+\.mjs$/;
const STYLE = /\/spectate\/spectate-\w+\.css$/;
const ASKED = (process.env.PAGE_FILES_ENGINES ?? "chromium").split(",") as Engine[];
const ALWAYS = Number.POSITIVE_INFINITY;

let folder: string;
let server: StaticServer;

before(async () => {
  folder = mkdtempSync(join(tmpdir(), "page-files-"));
  const site = join(folder, "site");
  await buildSite(REPO, site, { data: ["http://127.0.0.1:9/"], online: true });
  const siteHeaders = parseHeaders(readFileSync(join(site, "_headers"), "utf8"));
  server = await startServer(site, 0, undefined, { isolation: false, siteHeaders });
});

after(async () => {
  await server?.close();
  rmSync(folder, { recursive: true, force: true });
});

interface Visit {
  page: Page;
  loads: () => number;
  repair: () => void;
}

// Opens the lobby with the connection broken for the first `times` requests of `file`.
async function visit(
  { engine, file, times }: { engine: Engine; file: RegExp; times: number },
  body: (visit: Visit) => Promise<void>,
): Promise<void> {
  const session = await launchHeadless({ engine });
  try {
    const { page } = session;
    let left = times;
    let loads = 0;
    page.on("domcontentloaded", () => loads++);
    await page.route(file, (route) => (left-- > 0 ? route.abort() : route.continue()));
    await page.goto(`http://127.0.0.1:${server.port}${LOBBY}`);
    const repair = () => {
      left = 0;
    };
    await body({ page, loads: () => loads, repair });
  } finally {
    await session.close();
  }
}

const started = (page: Page) => page.locator("#login").waitFor();
const retryButton = (page: Page) => page.getByRole("button", { name: "Try again" });

for (const engine of ASKED)
  describe(engine, () => {
    test("a page whose script fails once starts by itself at the same address", async () => {
      await visit({ engine, file: SCRIPT, times: 1 }, async ({ page }) => {
        await started(page);
        assert.ok(page.url().endsWith(LOBBY));
      });
    });

    test("a page whose script never comes says so, and its button works later", async () => {
      await visit({ engine, file: SCRIPT, times: ALWAYS }, async ({ page, loads, repair }) => {
        await retryButton(page).waitFor();
        await page.waitForTimeout(1500);
        assert.equal(loads(), 3, "no more loads by itself");
        repair();
        await retryButton(page).click();
        await started(page);
      });
    });

    test("a page starts without a stylesheet, which comes later", async () => {
      await visit({ engine, file: STYLE, times: 1 }, async ({ page, loads }) => {
        await started(page);
        await page.locator("link[data-tries]").waitFor({ state: "attached" });
        assert.equal(loads(), 1);
      });
    });
  });
