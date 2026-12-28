import assert from "node:assert/strict";
import { test } from "node:test";
import { partsOf, recordPieces, sizeByPieces, wholeBlocks } from "./pieces.mjs";

test("ranges become whole blocks, neighbours one range, never past the end", () => {
  const ranges = [
    [250, 260],
    [5, 6],
    [11, 12],
  ];
  assert.deepEqual(wholeBlocks(ranges, 10, 255), [
    [0, 20],
    [250, 255],
  ]);
});

// A file's contents as recordPieces reads them: slices that the reader turns into bytes.
const contentsOf = (bytes) => ({ slice: (from, to) => bytes.slice(from, to) });
const node = (path, bytes) => ({ path, size: bytes.length, contents: contentsOf(bytes) });

function moduleWithReads() {
  const WORKERFS = {
    stream_ops: { read: (_stream, _buffer, _offset, length) => length },
    reader: { readAsArrayBuffer: (bytes) => bytes.buffer },
  };
  return { FS: { getPath: ({ path }) => path }, WORKERFS };
}

test("small files are recorded whole, a large one by the blocks read, other folders not", () => {
  const module = moduleWithReads();
  const small = node("/content/pool/a", new Uint8Array([1, 2, 3]));
  const large = node("/content/maps/m", new Uint8Array(2 ** 20 + 1).fill(7));
  const other = node("/engine/x", new Uint8Array(1));
  const end = recordPieces(module, "/content/", 1024);
  const read = (file, position, length) =>
    module.WORKERFS.stream_ops.read({ node: file }, null, 0, length, position);
  read(small, 1, 1);
  read(large, 2000, 100);
  read(other, 0, 1);
  const pieces = end();
  assert.deepEqual(
    pieces.map(({ path, of, at, bytes }) => [path, of, at, bytes.length]),
    [
      ["/content/pool/a", 3, 0, 3],
      ["/content/maps/m", 2 ** 20 + 1, 1024, 2048],
    ],
  );
});

test("a file's pieces are its parts, and tell its size", () => {
  const pieces = [{ path: "m", of: 90, at: 10, bytes: Uint8Array.of(1, 2) }];
  assert.deepEqual(partsOf(pieces, "m"), [{ from: 10, bytes: Uint8Array.of(1, 2) }]);
  assert.deepEqual(partsOf(pieces, "n"), []);
  assert.equal(sizeByPieces(pieces, "m"), 90);
  assert.equal(sizeByPieces(pieces, "n"), null);
});
