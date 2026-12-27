// A file for a read-only mount (WORKERFS) that is fetched when the engine first reads a part of it
// that is not here. The engine waits for it, as for any file it opens before it has come.

// `fetchBytes()` blocks. `part(start, end)`: the bytes that are here already, or null
// (pieces.mjs). WORKERFS uses a file's size and slice() alone.
export function lazyFile(size, fetchBytes, part = () => null) {
  let file = null;
  return {
    size,
    slice(start, end) {
      const to = Math.min(end, size);
      const here = file ? null : part(start, to);
      if (here) return new Blob([here]);
      file ??= new Blob([fetchBytes()]);
      return file.slice(start, to);
    },
  };
}
