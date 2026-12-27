// What a game reads of its content files from where it goes on until the map shows: recorded when a
// snapshot is taken, and carried in it, so that a start from it waits for no other content.
// A piece is {path, of, at, bytes}: `bytes` from the offset `at` of a file of `of` bytes. Small files are carried
// whole, of a large one (the map's archive) only the blocks that were read.

const WHOLE_BYTES = 2 ** 20;

// [[from, to]] with the ranges that touch or overlap put together, on whole blocks.
export function wholeBlocks(ranges, blockSize, size) {
  const rounded = ranges
    .map(([from, to]) => [
      Math.floor(from / blockSize) * blockSize,
      Math.min(size, Math.ceil(to / blockSize) * blockSize),
    ])
    .sort((a, b) => a[0] - b[0]);
  const joined = [];
  for (const [from, to] of rounded) {
    const last = joined.at(-1);
    if (last && from <= last[1]) last[1] = Math.max(last[1], to);
    else joined.push([from, to]);
  }
  return joined;
}

const bytesOf = (reader, blob) => new Uint8Array(reader.readAsArrayBuffer(blob));

// Records the reads of the files under `folder` from now on. Answers a function that ends it and
// gives the pieces. blockSize: the unit in which a mount is read (engine-fs.mjs cacheReads).
export function recordPieces({ FS, WORKERFS }, folder, blockSize) {
  const reads = new Map(); // node -> [[from, to]]
  const ops = WORKERFS.stream_ops;
  const read = ops.read;
  ops.read = (stream, buffer, offset, length, position) => {
    const n = read(stream, buffer, offset, length, position);
    if (!reads.has(stream.node)) reads.set(stream.node, []);
    if (n > 0) reads.get(stream.node).push([position, position + n]);
    return n;
  };
  const piecesOf = ([node, ranges]) => {
    const { size, contents } = node;
    const path = FS.getPath(node);
    const parts = size <= WHOLE_BYTES ? [[0, size]] : wholeBlocks(ranges, blockSize, size);
    return parts.map(([from, to]) => ({
      path,
      of: size,
      at: from,
      bytes: bytesOf(WORKERFS.reader, contents.slice(from, to)),
    }));
  };
  return () => {
    ops.read = read;
    return [...reads].filter(([node]) => FS.getPath(node).startsWith(folder)).flatMap(piecesOf);
  };
}

// How large the file at `path` is, by the pieces of it, or null.
export const sizeByPieces = (pieces, path) => pieces.find((p) => p.path === path)?.of ?? null;

// The part [start, end) of the file at `path` if one piece has it, or null.
export function pieceOf(pieces, path, start, end) {
  const piece = pieces.find(
    (p) => p.path === path && p.at <= start && end <= p.at + p.bytes.length,
  );
  return piece ? piece.bytes.subarray(start - piece.at, end - piece.at) : null;
}
