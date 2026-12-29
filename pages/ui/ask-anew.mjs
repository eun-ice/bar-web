// Files of the site asked for again after one did not load, past the browser's cache: it keeps an
// error answer for as long as it would have kept the file, and a reload or a second import then
// gets the same error from it.

export const PAUSES_MS = [1000, 3000]; // before each try the page makes by itself
const ANSWER_MS = 20_000;

export const pause = (ms, env = globalThis) =>
  new Promise((resolve) => env.setTimeout(resolve, ms));

async function answerOf(address, env) {
  try {
    const response = await env.fetch(address, { cache: "reload" });
    await response.arrayBuffer(); // the cache keeps what was read
    return response.status;
  } catch {
    return null;
  }
}

/** The HTTP status of each address, null where no answer came. */
export function askAnew(addresses, env = globalThis) {
  const late = pause(ANSWER_MS, env).then(() => null);
  return Promise.all(addresses.map((address) => Promise.race([answerOf(address, env), late])));
}

const came = ({ responseStatus }) => responseStatus >= 200 && responseStatus < 400;

/** The page's scripts and styles that failed. All of them where the browser does not say which. */
export function failedFiles({ performance, location } = globalThis) {
  const own = ({ name }) => name.startsWith(`${location.origin}/`) && /\.(mjs|css)$/.test(name);
  const files = performance.getEntriesByType("resource").filter((file) => own(file) && !came(file));
  return [...new Set(files.map(({ name }) => name))];
}
