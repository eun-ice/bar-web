// The one event of a visit by a browser too old for the pages' bundles. Bundled into
// ui/old-browser.mjs, which is built for old browsers: only library functions of 2017 here.

import { browserMajor } from "./events.mjs";
import { tellAlone } from "./lone-event.mjs";

export function tellOldBrowser(window, storage) {
  const major = browserMajor(window.navigator.userAgent);
  tellAlone(window, storage, { name: "old_browser", browser_major: major });
}
