import assert from "node:assert/strict";
import { test } from "node:test";
import { BLOCK, differences, type Picture, type Region } from "./picture-difference.ts";

const SIZE = 6 * BLOCK;
const block = (column: number, row: number, width = 1, height = 1): Region => ({
  x: column * BLOCK,
  y: row * BLOCK,
  width: width * BLOCK,
  height: height * BLOCK,
});

// A black picture with white areas.
function picture(...areas: Region[]): Picture {
  const data = new Uint8ClampedArray(4 * SIZE * SIZE);
  for (const { x, y, width, height } of areas)
    for (let row = y; row < y + height; row++)
      data.fill(255, 4 * (row * SIZE + x), 4 * (row * SIZE + x + width));
  return { width: SIZE, height: SIZE, data };
}

test("equal pictures have no differences", () => {
  assert.deepEqual(differences(picture(block(1, 1)), [picture(block(1, 1))]), []);
});

test("blocks that touch are one region, others are regions of their own", () => {
  const changed = picture(block(0, 0), block(1, 1), block(4, 4, 2, 1));
  assert.deepEqual(differences(changed, [picture()]), [block(0, 0, 2, 2), block(4, 4, 2, 1)]);
});

test("what differs among the others does not count", () => {
  const others = [picture(), picture(block(2, 2))];
  assert.deepEqual(differences(picture(block(2, 2), block(5, 0)), others), [block(5, 0)]);
});

test("a few pixels are no difference", () => {
  assert.deepEqual(differences(picture({ x: 3, y: 3, width: 3, height: 3 }), [picture()]), []);
});

test("pictures of two sizes cannot be compared", () => {
  assert.throws(() => differences({ ...picture(), width: SIZE - 1 }, [picture()]), /sizes/);
});
