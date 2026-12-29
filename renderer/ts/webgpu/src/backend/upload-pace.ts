// How much of a texture goes to the GPU before the page waits for it.

// Chrome keeps the buffers of large uploads for the next ones, up to 64 MB for as long as the page
// lives. Parts of this size share one of 2 MB. While that is full the page would stand still until
// the GPU has caught up, so a part follows only once the one before is done.
export const PART_BYTES = 1 << 20;
// A wait lasts until the pictures sent before are drawn too. Slow graphics would bring a texture
// late, a part for each picture: they get larger parts, and soon whole textures.
const SLOW_MS = 250;
const MOST_BYTES = 64 << 20;
const FACTOR = 8;
export const GIVE_UP_MS = 1000; // on hearing that a part is done

export class UploadPace {
  /** The next part's size at most. */
  partBytes = PART_BYTES;

  /** Resolves with `done`, or once that has taken too long, and sizes the next parts by the time. */
  async wait(done: Promise<void>, clock: () => number = () => performance.now()): Promise<void> {
    const started = clock();
    await withinLimit(done);
    const slow = clock() - started > SLOW_MS;
    this.partBytes = slow
      ? Math.min(MOST_BYTES, this.partBytes * FACTOR)
      : Math.max(PART_BYTES, this.partBytes / FACTOR);
  }
}

function withinLimit(done: Promise<void>): Promise<void> {
  return new Promise((resolve) => {
    const limit = setTimeout(resolve, GIVE_UP_MS);
    const finish = () => {
      clearTimeout(limit);
      resolve();
    };
    done.then(finish, finish);
  });
}
