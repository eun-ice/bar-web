// The snapshot of an engine as one file, readable while it comes:
//   magic "BWSN", u32 format version, u32 length of the head, the head (JSON), then the contents
//   of the head's `files` and `pieces` (pieces.mjs) and the memory's used pages, in order.
// The head: {memoryBytes, runs, files, pieces, links, directories, streams, ...}. `runs` are the used
// pages as [first page, count]; all others are zero, as a new memory is.

export const IMAGE_VERSION = 1;
export const PAGE_BYTES = 4096;
const MAGIC = 0x4e535742; // "BWSN"
const PREFIX_BYTES = 12;

function isZero(words, from, to) {
  for (let i = from; i < to; i++) if (words[i] !== 0n) return false;
  return true;
}

// The pages of `bytes` (whole pages, 8-byte aligned) that are not all zero.
export function usedRuns(bytes) {
  const words = new BigUint64Array(bytes.buffer, bytes.byteOffset, bytes.length / 8);
  const wordsPerPage = PAGE_BYTES / 8;
  const runs = [];
  for (let page = 0; page * wordsPerPage < words.length; page++) {
    if (isZero(words, page * wordsPerPage, (page + 1) * wordsPerPage)) continue;
    const last = runs.at(-1);
    if (last && last[0] + last[1] === page) last[1]++;
    else runs.push([page, 1]);
  }
  return runs;
}

const pagesOf = (memory, [page, count]) =>
  memory.subarray(page * PAGE_BYTES, (page + count) * PAGE_BYTES);

// A copy of the memory's used pages: {memoryBytes, runs, pages}.
export function copyMemory(memory) {
  const runs = usedRuns(memory);
  return {
    memoryBytes: memory.length,
    runs,
    pages: runs.map((run) => pagesOf(memory, run).slice()),
  };
}

const listed = (contents) =>
  contents.map(({ bytes, ...rest }) => ({ ...rest, size: bytes.length }));

// copy: copyMemory's. `files`: [{path, bytes}], `pieces`: [{path, at, bytes}]. Answers the image in
// parts.
export function imageParts({ pages, ...memory }, { files = [], pieces = [], ...head }) {
  const text = new TextEncoder().encode(
    JSON.stringify({ ...head, ...memory, files: listed(files), pieces: listed(pieces) }),
  );
  const prefix = new DataView(new ArrayBuffer(PREFIX_BYTES));
  prefix.setUint32(0, MAGIC, true);
  prefix.setUint32(4, IMAGE_VERSION, true);
  prefix.setUint32(8, text.length, true);
  return [
    new Uint8Array(prefix.buffer),
    text,
    ...[...files, ...pieces].map(({ bytes }) => bytes),
    ...pages,
  ];
}

// Fills byte arrays one after the other from the stream's chunks.
class Filler {
  #reader;
  #chunk = new Uint8Array(0);

  constructor(stream) {
    this.#reader = stream.getReader();
  }

  async fill(target) {
    let filled = 0;
    while (filled < target.length) {
      if (this.#chunk.length === 0) await this.#next();
      const part = this.#chunk.subarray(0, target.length - filled);
      target.set(part, filled);
      filled += part.length;
      this.#chunk = this.#chunk.subarray(part.length);
    }
    return target;
  }

  async #next() {
    const { done, value } = await this.#reader.read();
    if (done) throw new Error("the snapshot ends too early");
    this.#chunk = value;
  }
}

async function readHead(filler) {
  const prefix = new DataView((await filler.fill(new Uint8Array(PREFIX_BYTES))).buffer);
  if (prefix.getUint32(0, true) !== MAGIC) throw new Error("not a snapshot");
  const version = prefix.getUint32(4, true);
  if (version !== IMAGE_VERSION) throw new Error(`a snapshot of format ${version}`);
  const text = await filler.fill(new Uint8Array(prefix.getUint32(8, true)));
  return JSON.parse(new TextDecoder().decode(text));
}

// The head alone: what the image was made from.
export const headOf = (stream) => readHead(new Filler(stream));

const pageCount = (runs) => runs.reduce((sum, [, count]) => sum + count, 0);

// Reads an image from a stream of bytes. `makeMemory(head)` gives the memory's bytes, all zero,
// once the head is there. Answers the head with the contents of the files and pieces.
// onRead(share) hears how much of the memory has come, from 0 to 1.
export async function readImage(stream, makeMemory, onRead = () => {}) {
  const filler = new Filler(stream);
  const head = await readHead(filler);
  const memory = makeMemory(head);
  const contents = async (list) => {
    const filled = [];
    for (const { size, ...rest } of list)
      filled.push({ ...rest, bytes: await filler.fill(new Uint8Array(size)) });
    return filled;
  };
  const files = await contents(head.files);
  const pieces = await contents(head.pieces);
  const pages = pageCount(head.runs);
  let read = 0;
  for (const run of head.runs) {
    await filler.fill(pagesOf(memory, run));
    read += run[1];
    onRead(read / pages);
  }
  return { ...head, files, pieces };
}
