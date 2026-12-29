// A download (download.mjs) kept in memory: a file on its way into a pack, or one read once.

import { letGo } from "../../../renderer/ts/scene/dist/reader/let-go.js";
import { downloadFile } from "./download.mjs";
import { bundleProblem, problemWith, sizeProblem } from "./verify-file.mjs";

export function memoryStore({ full = false } = {}) {
  let into;
  return {
    async open({ size }) {
      into = size === undefined ? pieces() : whole(size);
      return { write: into.write, finish: into.size, close() {} };
    },
    async verify(entry, written) {
      if (entry.bundle)
        return sizeProblem(written, entry) ?? bundleProblem(into.bytes(), entry.bundle.sha256);
      return problemWith(new File([into.bytes()], "download"), entry, written, { full });
    },
    bytes: () => into.bytes(),
  };
}

// A file of a known size is put together as it comes, so that it is held only once.
function whole(size) {
  const bytes = new Uint8Array(size);
  let end = 0;
  return {
    write(chunk) {
      bytes.set(chunk, end);
      end += chunk.length;
      letGo(chunk);
    },
    size: () => end,
    bytes: () => bytes.subarray(0, end),
  };
}

function pieces() {
  let chunks = [];
  let size = 0;
  return {
    write(chunk) {
      chunks.push(chunk);
      size += chunk.length;
    },
    size: () => size,
    bytes() {
      if (chunks.length > 1) chunks = [joined(chunks, size)];
      return chunks[0] ?? new Uint8Array();
    },
  };
}

function joined(chunks, size) {
  const bytes = whole(size);
  for (const chunk of chunks) bytes.write(chunk);
  return bytes.bytes();
}

// A file the load needs beside its game files. options: downloadFile's.
export async function downloadBytes(url, options) {
  const store = memoryStore();
  await downloadFile({ path: url, url }, store, options);
  return store.bytes();
}

export const downloadText = async (url, options) =>
  new TextDecoder().decode(await downloadBytes(url, options));
