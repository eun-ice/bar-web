// An LRU read-through block cache for the read-only mounts: zlib's gzread asks for 8 KiB at
// a time, and each WORKERFS read is a synchronous FileReaderSync call.
// A block's memory is given back as soon as it is dropped, so `fetchBlock(start, end)` must give
// bytes nobody else holds.

import { letGo } from "../../../renderer/ts/scene/dist/reader/let-go.js";

export function createBlockCache({ blockSize = 1 << 20, maxBlocks = 64 } = {}) {
  const blocks = new Map(); // key -> Uint8Array, in order of last use
  const stats = { hits: 0, misses: 0 };
  let most = maxBlocks;

  function dropOldest() {
    const [id, bytes] = blocks.entries().next().value;
    blocks.delete(id);
    letGo(bytes);
  }

  function block(key, index, fetchBlock) {
    const id = `${key}:${index}`;
    let bytes = blocks.get(id);
    if (bytes) {
      blocks.delete(id);
      stats.hits++;
    } else {
      bytes = fetchBlock(index * blockSize, (index + 1) * blockSize);
      stats.misses++;
      if (blocks.size >= most) dropOldest();
    }
    blocks.set(id, bytes);
    return bytes;
  }

  function read(key, size, fetchBlock, buffer, offset, length, position) {
    const end = Math.min(size, position + length);
    let at = position;
    while (at < end) {
      const index = Math.floor(at / blockSize);
      const bytes = block(key, index, fetchBlock);
      const from = at - index * blockSize;
      const n = Math.min(end - at, bytes.length - from);
      buffer.set(bytes.subarray(from, from + n), offset + (at - position));
      at += n;
    }
    return Math.max(end - position, 0);
  }

  // Holds at most `count` blocks from now on (at least one), and lets go of the oldest above that.
  function shrink(count) {
    most = Math.max(count, 1);
    while (blocks.size > most) dropOldest();
  }

  return { read, shrink, stats };
}
