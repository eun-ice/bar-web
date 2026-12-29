// The hash of a long run of bytes, worked out beside the thread while they come: the SHA-256 of the
// SHA-256 of each of its blocks. The browser hashes only what it is given whole, and nothing in shared
// memory, so the bytes go through a block of their own.

import { hex } from "../data/bytes.mjs";

const BLOCK_BYTES = 2 ** 20;

export const sha256 = async (bytes) => new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));

export class RunningHash {
  #block = new Uint8Array(BLOCK_BYTES);
  #filled = 0;
  #hashes = [];

  async add(bytes) {
    for (let from = 0; from < bytes.length; ) {
      const part = bytes.subarray(from, from + BLOCK_BYTES - this.#filled);
      this.#block.set(part, this.#filled);
      this.#filled += part.length;
      from += part.length;
      if (this.#filled === BLOCK_BYTES) await this.#hashBlock();
    }
  }

  // The browser copies the block at once. One block at a time is hashed beside, so that copies do
  // not pile up on a slow processor.
  async #hashBlock() {
    await this.#hashes.at(-1);
    this.#hashes.push(sha256(this.#block.subarray(0, this.#filled)));
    this.#filled = 0;
  }

  async result() {
    await this.#hashBlock();
    const hashes = new Blob(await Promise.all(this.#hashes));
    return hex(await sha256(await hashes.arrayBuffer()));
  }
}
