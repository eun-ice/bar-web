// Records of `width` bytes, stored column by column: all first bytes, all second bytes and so on.
// An engine's memory is mostly arrays of small records, and like bytes side by side compress
// better. Bytes after the last whole record stay as they are. Width 1 changes nothing.

export function toColumns(bytes, width) {
  const columns = new Uint8Array(bytes.length);
  const records = Math.floor(bytes.length / width);
  let to = 0;
  for (let column = 0; column < width; column++)
    for (let record = 0; record < records; record++) columns[to++] = bytes[record * width + column];
  columns.set(bytes.subarray(to), to);
  return columns;
}

// Puts the records back into `target`, of the same length.
export function fromColumns(columns, width, target) {
  const records = Math.floor(columns.length / width);
  const end = records * width;
  let from = 0;
  for (let column = 0; column < width; column++)
    for (let to = column; to < end; to += width) target[to] = columns[from++];
  target.set(columns.subarray(end), end);
}
