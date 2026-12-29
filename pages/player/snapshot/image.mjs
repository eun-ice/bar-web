// The snapshot of an engine as one file, readable while it comes:
//   magic "BWSN", u32 format version, u32 length of the head, the head's SHA-256, the head (JSON),
//   then the contents of the head's `files` and `pieces` (pieces.mjs) and the memory's used pages,
//   in order. The head has their hash (running-hash.mjs), so an image with a wrong byte is refused.
// The head: {hash, memoryBytes, groups, files, pieces, links, directories, streams, ...}. `groups` are the
// used pages, [{width, runs}] with runs of [first page, count]; all others are zero, as a new memory
// is. A group's pages are stored slice by slice as records of `width` bytes (columns.mjs).

import { letGo } from "../../../renderer/ts/scene/dist/reader/let-go.js";
import { hex } from "../data/bytes.mjs";
import { fromColumns, toColumns } from "./columns.mjs";
import { RunningHash, sha256 } from "./running-hash.mjs";

export const IMAGE_VERSION = 3;
export const PAGE_BYTES = 4096;
const SLICE_PAGES = 8;
const MAGIC = 0x4e535742; // "BWSN"
const PREFIX_BYTES = 12;
const HASH_BYTES = 32;
const MOST_HEAD_BYTES = 2 ** 24; // a wrong length is not worth its memory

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

// The runs, cut where a slice of the memory ends.
export function slicesOf(runs) {
  const slices = [];
  for (const [first, count] of runs) {
    for (let page = first; page < first + count; ) {
      const end = Math.min(first + count, page - (page % SLICE_PAGES) + SLICE_PAGES);
      slices.push([page, end - page]);
      page = end;
    }
  }
  return slices;
}

const stored = (memory, { width, runs }) =>
  width === 1
    ? runs.map((run) => pagesOf(memory, run).slice())
    : slicesOf(runs).map((slice) => toColumns(pagesOf(memory, slice), width));

// A copy of the memory's used pages: {memoryBytes, groups, pages}.
export function copyMemory(memory, groups = [{ width: 1, runs: usedRuns(memory) }]) {
  return {
    memoryBytes: memory.length,
    groups,
    pages: groups.flatMap((group) => stored(memory, group)),
  };
}

const listed = (contents) =>
  contents.map(({ bytes, ...rest }) => ({ ...rest, size: bytes.length }));

async function hashOf(contents) {
  const hash = new RunningHash();
  for (const bytes of contents) await hash.add(bytes);
  return hash.result();
}

async function prefixOf(text) {
  const prefix = new Uint8Array(PREFIX_BYTES + HASH_BYTES);
  const view = new DataView(prefix.buffer);
  view.setUint32(0, MAGIC, true);
  view.setUint32(4, IMAGE_VERSION, true);
  view.setUint32(8, text.length, true);
  prefix.set(await sha256(text), PREFIX_BYTES);
  return prefix;
}

// copy: copyMemory's. `files`: [{path, bytes}], `pieces`: [{path, at, bytes}]. Answers the image in
// parts.
export async function imageParts({ pages, ...memory }, { files = [], pieces = [], ...head }) {
  const contents = [...[...files, ...pieces].map(({ bytes }) => bytes), ...pages];
  const lists = { files: listed(files), pieces: listed(pieces) };
  const hash = await hashOf(contents);
  const text = new TextEncoder().encode(JSON.stringify({ ...head, ...memory, ...lists, hash }));
  return [await prefixOf(text), text, ...contents];
}

// A chunk with a buffer of its own; others may share theirs with chunks still to come.
const ownsBuffer = (chunk) => chunk.length === chunk.buffer.byteLength;

// Fills byte arrays one after the other from the stream's chunks. A chunk's memory is given back once it
// is read: all of them together are as large as the engine's memory.
class Filler {
  #reader;
  #whole = new Uint8Array(0); // the chunk as it came
  #chunk = this.#whole; // what is left of it
  hash = null; // a RunningHash that hears what is filled from now on
  onFilled = () => {}; // hears how many bytes were filled

  constructor(stream) {
    this.#reader = stream.getReader();
  }

  async fill(target) {
    let filled = 0;
    while (filled < target.length) {
      if (this.#chunk.length === 0) await this.#next();
      const part = this.#chunk.subarray(0, target.length - filled);
      target.set(part, filled);
      await this.hash?.add(part);
      filled += part.length;
      this.onFilled(part.length);
      this.#chunk = this.#chunk.subarray(part.length);
    }
    return target;
  }

  async #next() {
    if (ownsBuffer(this.#whole)) letGo(this.#whole);
    const { done, value } = await this.#reader.read();
    if (done) throw new Error("the snapshot ends too early");
    this.#whole = value;
    this.#chunk = value;
  }
}

const DAMAGED = "the snapshot arrived damaged";

async function readHead(filler) {
  const prefix = new DataView((await filler.fill(new Uint8Array(PREFIX_BYTES))).buffer);
  if (prefix.getUint32(0, true) !== MAGIC) throw new Error("not a snapshot");
  const version = prefix.getUint32(4, true);
  if (version !== IMAGE_VERSION) throw new Error(`a snapshot of format ${version}`);
  const length = prefix.getUint32(8, true);
  if (length > MOST_HEAD_BYTES) throw new Error(DAMAGED);
  const hash = await filler.fill(new Uint8Array(HASH_BYTES));
  const text = await filler.fill(new Uint8Array(length));
  if (hex(await sha256(text)) !== hex(hash)) throw new Error(DAMAGED);
  return JSON.parse(new TextDecoder().decode(text));
}

// The head alone: what the image was made from.
export const headOf = (stream) => readHead(new Filler(stream));

// `block`: room for a slice's columns, used again for each.
async function fillRecords(filler, target, width, block) {
  const columns = await filler.fill(block.subarray(0, target.length));
  fromColumns(columns, width, target);
}

const pageCount = (runs) => runs.reduce((sum, [, count]) => sum + count, 0);

async function fillGroup(filler, memory, { width, runs }) {
  const block = new Uint8Array(SLICE_PAGES * PAGE_BYTES);
  for (const run of width === 1 ? runs : slicesOf(runs)) {
    const target = pagesOf(memory, run);
    await (width === 1 ? filler.fill(target) : fillRecords(filler, target, width, block));
  }
}

const sizeOf = (list) => list.reduce((sum, { size }) => sum + size, 0);

// Hears of an image's bytes and tells onRead(share) how much of its download has come, from 0 to 1. The
// files and pieces are a fortieth of the image but a quarter of the download, as they hardly compress:
// they count by their size, the memory's pages after them by what is left of `downloadBytes`.
function readShare({ files, pieces, groups }, downloadBytes, onRead) {
  const contents = sizeOf(files) + sizeOf(pieces);
  const pages = PAGE_BYTES * pageCount(groups.flatMap(({ runs }) => runs));
  const whole = Math.max(contents, downloadBytes);
  let read = 0;
  return (bytes) => {
    read += bytes;
    const ofContents = Math.min(read, contents);
    const ofPages = (read - ofContents) / pages;
    onRead((ofContents + ofPages * (whole - contents)) / whole);
  };
}

// Reads an image from a stream of bytes. `makeMemory(head)` gives the memory's bytes, all zero,
// once the head is there. Answers the head with the contents of the files and pieces.
// An image whose bytes are not the ones it was made with is refused at its end.
// onRead(share) hears how much of the download of `downloadBytes` has come, from 0 to 1.
export async function readImage(stream, makeMemory, { onRead = () => {}, downloadBytes = 1 } = {}) {
  const filler = new Filler(stream);
  const { hash, ...head } = await readHead(filler);
  const memory = makeMemory(head);
  filler.hash = new RunningHash();
  filler.onFilled = readShare(head, downloadBytes, onRead);
  const contents = async (list) => {
    const filled = [];
    for (const { size, ...rest } of list)
      filled.push({ ...rest, bytes: await filler.fill(new Uint8Array(size)) });
    return filled;
  };
  const files = await contents(head.files);
  const pieces = await contents(head.pieces);
  for (const group of head.groups) await fillGroup(filler, memory, group);
  if ((await filler.hash.result()) !== hash) throw new Error(DAMAGED);
  return { ...head, files, pieces };
}
