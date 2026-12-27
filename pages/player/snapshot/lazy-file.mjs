// A file for a read-only mount (WORKERFS) that is fetched when the engine first reads it. A game
// that goes on from a snapshot has its files open but hardly reads one again.

// `fetchBytes()` blocks. WORKERFS uses a file's size and slice() alone.
export function lazyFile(size, fetchBytes) {
  let file = null;
  return {
    size,
    slice(start, end) {
      file ??= new Blob([fetchBytes()]);
      return file.slice(start, end);
    },
  };
}
