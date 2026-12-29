// One event of a page whose reporter cannot run: the browser is too old for it, or the page's
// scripts did not load (docs/telemetry.md). Sent at once, without retries. Bundled into scripts
// built for old browsers: only library functions of 2017 here and in what it imports.

import { stored } from "../shared/settings-store.mjs";
import { SETTING, sessionId, switchedOff, usageConfig } from "./config.mjs";
import { drivenByTool } from "./events.mjs";
import { logRecord, logsRequest } from "./otlp.mjs";

const CONFIG_BLOCK = "site-config"; // site-config.mjs INLINE_CONFIG_ID

// The configuration a built page carries, or null.
function siteOf(document) {
  try {
    return JSON.parse(document.getElementById(CONFIG_BLOCK).textContent);
  } catch {
    return null;
  }
}

function pageOf(site, path) {
  if (path === "/" || path === site.home) return "landing";
  const watch = site.pages?.watch;
  return watch !== undefined && path.indexOf(watch) === 0 ? "watch" : "engine";
}

function requestOf(event, site, { location, navigator, crypto }, now) {
  const context = {
    page: pageOf(site, location.pathname),
    release: site.release,
    automated: drivenByTool(navigator) || undefined,
  };
  return logsRequest(sessionId(crypto), context, [logRecord(event, now)], { seq: 0 });
}

// Nothing when the site has no statistics or they are switched off.
export function tellAlone(window, storage, event, now = Date.now()) {
  const site = siteOf(window.document);
  const events = usageConfig(site, window.location.origin)?.events;
  if (!events || switchedOff(stored(SETTING, storage))) return;
  const sent = window.fetch(events, {
    method: "POST",
    body: JSON.stringify(requestOf(event, site, window, now)),
    headers: { "content-type": "application/json" },
    keepalive: true,
    credentials: "same-origin",
  });
  sent.catch(() => {});
}
