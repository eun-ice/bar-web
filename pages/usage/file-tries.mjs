// What became of the page's own files that were asked for again, left by the script every page
// carries (ui/page-files.mjs) for the reporter, which is in another bundle and starts later:
// [{what, outcome, tries}], the fields of the catalogue's file_retry.

const TOLD = Symbol.for("bar-web.file-tries");

export function toldTries(scope = globalThis) {
  scope[TOLD] ??= [];
  return scope[TOLD];
}
