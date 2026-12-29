// Lays an engine's snapshot out so that it compresses well: each slice of the memory as records of
// the width that suits it (pages/player/snapshot/columns.mjs), slices of one width together.
import { zstdCompressSync } from "node:zlib";
import { toColumns } from "../../../pages/player/snapshot/columns.mjs";
import {
  copyMemory,
  imageParts,
  PAGE_BYTES,
  readImage,
  slicesOf,
} from "../../../pages/player/snapshot/image.mjs";

type Run = [first: number, count: number];

interface Group {
  width: number;
  runs: Run[];
}

const WIDTHS = [1, 8, 16, 24, 32, 40, 64, 96];
// Another width than 1 has to save this much: slices left as they are also share text with others.
const WORTH = 0.97;

export function bestWidth(bytes: Uint8Array): number {
  const size = (width: number) => zstdCompressSync(toColumns(bytes, width)).length;
  let [best, least] = [1, size(1) * WORTH];
  for (const width of WIDTHS.slice(1)) {
    const length = size(width);
    if (length < least) [best, least] = [width, length];
  }
  return best;
}

// Neighbours as one run.
export function joined(slices: Run[]): Run[] {
  const runs: Run[] = [];
  for (const [first, count] of slices) {
    const last = runs.at(-1);
    if (last && last[0] + last[1] === first) last[1] += count;
    else runs.push([first, count]);
  }
  return runs;
}

export function groupsOf(memory: Uint8Array, runs: Run[]): Group[] {
  const slices = new Map<number, Run[]>(WIDTHS.map((width) => [width, []]));
  for (const slice of slicesOf(runs) as Run[]) {
    const [first, count] = slice;
    const bytes = memory.subarray(first * PAGE_BYTES, (first + count) * PAGE_BYTES);
    slices.get(bestWidth(bytes))?.push(slice);
  }
  return [...slices]
    .filter(([, of]) => of.length > 0)
    .map(([width, of]) => ({ width, runs: joined(of) }));
}

// The same snapshot laid out anew: {image, head}.
export async function smallImage(stream: ReadableStream<Uint8Array>) {
  let memory = new Uint8Array(0);
  const { memoryBytes, groups, ...head } = await readImage(stream, (h: { memoryBytes: number }) => {
    memory = new Uint8Array(h.memoryBytes);
    return memory;
  });
  const runs = groups.flatMap((group: Group) => group.runs);
  const parts = await imageParts(copyMemory(memory, groupsOf(memory, runs)), head);
  return { image: await new Blob(parts).bytes(), head };
}
