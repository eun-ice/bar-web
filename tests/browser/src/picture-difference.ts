// Where a picture differs from others that should show the same, by blocks of BLOCK × BLOCK pixels.
// What differs among the others themselves (chance, a moving cloud) does not count.

/** RGBA, as a canvas gives it. */
export interface Picture {
  width: number;
  height: number;
  data: ArrayLike<number>;
}

/** In pixels. */
export interface Region {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const BLOCK = 16;
const CHANNEL_STEP = 48; // a pixel differs if a channel does by more
const PIXELS_OF_BLOCK = 13; // a block differs from this many pixels on, about 5 %

interface Grid {
  columns: number;
  rows: number;
  marked: boolean[];
}

function pixelDiffers(a: Picture, b: Picture, at: number): boolean {
  for (let c = 0; c < 3; c++)
    if (Math.abs((a.data[at + c] ?? 0) - (b.data[at + c] ?? 0)) > CHANNEL_STEP) return true;
  return false;
}

function differingBlocks(a: Picture, b: Picture): Grid {
  if (a.width !== b.width || a.height !== b.height) throw new Error("the pictures' sizes differ");
  const columns = Math.ceil(a.width / BLOCK);
  const rows = Math.ceil(a.height / BLOCK);
  const counts = new Array<number>(columns * rows).fill(0);
  for (let y = 0; y < a.height; y++)
    for (let x = 0; x < a.width; x++) {
      if (!pixelDiffers(a, b, 4 * (y * a.width + x))) continue;
      const block = Math.floor(y / BLOCK) * columns + Math.floor(x / BLOCK);
      counts[block] = (counts[block] ?? 0) + 1;
    }
  return { columns, rows, marked: counts.map((count) => count >= PIXELS_OF_BLOCK) };
}

const pairsOf = <T>(list: T[]): [T, T][] =>
  list.flatMap((a, i) => list.slice(i + 1).map((b): [T, T] => [a, b]));

/** The blocks touching `start`, corners included, which it unmarks. */
function takeCluster({ columns, rows, marked }: Grid, start: number): number[] {
  const cluster = [start];
  marked[start] = false;
  for (const block of cluster) {
    const [column, row] = [block % columns, Math.floor(block / columns)];
    for (let r = Math.max(0, row - 1); r <= Math.min(rows - 1, row + 1); r++)
      for (let c = Math.max(0, column - 1); c <= Math.min(columns - 1, column + 1); c++) {
        const next = r * columns + c;
        if (!marked[next]) continue;
        marked[next] = false;
        cluster.push(next);
      }
  }
  return cluster;
}

function regionOf(cluster: number[], columns: number): Region {
  const xs = cluster.map((block) => block % columns);
  const ys = cluster.map((block) => Math.floor(block / columns));
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return {
    x: x * BLOCK,
    y: y * BLOCK,
    width: (Math.max(...xs) - x + 1) * BLOCK,
    height: (Math.max(...ys) - y + 1) * BLOCK,
  };
}

function regionsOf(grid: Grid): Region[] {
  const left = { ...grid, marked: [...grid.marked] };
  return grid.marked.flatMap((_, block) =>
    left.marked[block] ? [regionOf(takeCluster(left, block), grid.columns)] : [],
  );
}

/** Where `picture` differs from every one of `others`, which agree among themselves there. */
export function differences(picture: Picture, others: Picture[]): Region[] {
  const own = others.map((other) => differingBlocks(picture, other));
  const chance = pairsOf(others).map(([a, b]) => differingBlocks(a, b));
  const [first] = own;
  if (!first) throw new Error("nothing to compare with");
  const marked = first.marked.map(
    (_, block) => own.every((g) => g.marked[block]) && !chance.some((g) => g.marked[block]),
  );
  return regionsOf({ ...first, marked });
}
