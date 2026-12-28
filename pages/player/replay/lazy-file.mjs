// A file for a read-only mount (WORKERFS) of which some parts are here, and the rest is waited for
// when the engine first reads it, as for any file it opens before it has come (fallback.mjs).

// parts: [{from, bytes}]. `whole()` blocks and gives the whole file as a Blob. WORKERFS uses a file's
// size and slice() alone.
export function lazyFile(size, parts, whole) {
  let file = null;
  const partWith = (start, end) =>
    parts.find(({ from, bytes }) => from <= start && end <= from + bytes.length);
  return {
    size,
    slice(start, end) {
      const to = Math.min(end, size);
      const part = file ? null : partWith(start, to);
      if (part) return new Blob([part.bytes.subarray(start - part.from, to - part.from)]);
      file ??= whole();
      return file.slice(start, to);
    },
  };
}
