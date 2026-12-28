// The engine's program (its wasm file), compiled while it comes, as Emscripten's own loader does,
// and asked for again when the connection drops, which that loader does not do.

import { checkStatus, persist } from "./download.mjs";
import { AttemptError } from "./load-error.mjs";

// The program's address: the manifest's `wasm` (a built site's is on a data host), else beside the
// script.
export const programAddress = (manifest, base) =>
  new URL(manifest.wasm ?? String(manifest.engine).replace(/\.js$/, ".wasm"), base).href;

// How the program is asked for: with the hash of its bytes where the manifest names one (a built site's
// does), so that the browser refuses any other file under its address.
export const programRequest = ({ wasmIntegrity }) =>
  wasmIntegrity ? { integrity: wasmIntegrity } : {};

export async function programBytesOf(manifest, base, fetchFn = fetch) {
  try {
    const answer = await fetchFn(programAddress(manifest, base), { method: "HEAD" });
    return Number(answer.headers.get("content-length")) || 0;
  } catch {
    return 0;
  }
}

const isProgramsFault = (error) =>
  error instanceof WebAssembly.CompileError ||
  error instanceof WebAssembly.LinkError ||
  error instanceof WebAssembly.RuntimeError ||
  error instanceof RangeError; // no memory for it

async function instantiate(url, imports, { fetchFn, wasm, request }) {
  try {
    const response = await fetchFn(url, request);
    checkStatus(response);
    // a server without the type: the browser refuses to compile it while it comes
    return response.headers.get("content-type") === "application/wasm"
      ? await wasm.instantiateStreaming(response, imports)
      : await wasm.instantiate(await response.arrayBuffer(), imports);
  } catch (cause) {
    if (cause instanceof AttemptError || isProgramsFault(cause)) throw cause;
    const step = "loading the engine program";
    throw new AttemptError(cause?.message ?? String(cause), { reason: "network", step, cause });
  }
}

// The program, fetched and compiled while something else is waited for: programLoader's `compiled`.
// null when that did not work.
export async function compileAhead(
  url,
  { fetchFn = fetch, wasm = WebAssembly, request = {} } = {},
) {
  try {
    return await wasm.compileStreaming(await fetchFn(url, request));
  } catch {
    return null; // programLoader loads it itself, and tells what is wrong
  }
}

const instantiateCompiled = async (module, imports, wasm) => ({
  module,
  instance: await wasm.instantiate(module, imports),
});

// The Emscripten module's `instantiateWasm`, and `failed`, which rejects when there is no program
// to be had. options: persist's (download.mjs), fetchFn, `request` (programRequest), `compiled` (compileAhead), and onReady()
// once it is there.
export function programLoader(url, options) {
  const { fetchFn = fetch, wasm = WebAssembly, request = {}, compiled = null, ...others } = options;
  const { onReady = () => {}, ...persisting } = others;
  let fail;
  const failed = new Promise((_, reject) => {
    fail = reject;
  });
  failed.catch(() => {}); // whoever waits for the engine hears it
  const instantiateWasm = (imports, receive) => {
    const load = () =>
      persist(() => instantiate(url, imports, { fetchFn, wasm, request }), persisting);
    Promise.resolve(compiled)
      .then((module) => (module ? instantiateCompiled(module, imports, wasm) : load()))
      .then(({ instance, module }) => {
        onReady();
        receive(instance, module);
      })
      .catch(fail);
    return {};
  };
  return { instantiateWasm, failed };
}
