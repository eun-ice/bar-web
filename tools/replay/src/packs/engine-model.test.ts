import assert from "node:assert/strict";
import { test } from "node:test";
import { readS3o } from "../../../../renderer/ts/assets/src/s3o.ts";
import { buildS3o, type PieceSpec } from "../../../../renderer/ts/assets/src/testing/fixtures.ts";
import { engineModel } from "./engine-model.ts";

const vertex = ([x, y, z]: number[]) => [x, y, z, 0, 1, 0, 0.5, 0.5] as number[];
const PLACES = [
  [1, 1, 1],
  [2, 2, 2],
  [-5, 9, 0],
  [3, -4, 7],
  [0, 0, -8],
];
const piece = (part: Partial<PieceSpec> = {}): PieceSpec => ({
  name: "base",
  vertices: PLACES.map(vertex),
  indices: [0, 1, 2, 2, 3, 4],
  ...part,
});
const slim = (root: PieceSpec, header = {}) => readS3o(engineModel(buildS3o({ root, ...header })));

const placesOf = (model: ReturnType<typeof slim>) =>
  Array.from({ length: model.vertices.length / 8 }, (_, v) => [
    ...model.vertices.subarray(v * 8, v * 8 + 3),
  ]);

test("a piece keeps its first two vertices, and its extents by two more", () => {
  assert.deepEqual(placesOf(slim(piece())), [PLACES[0], PLACES[1], [-5, -4, -8], [3, 9, 7]]);
});

test("a piece of up to four vertices keeps them", () => {
  const few = PLACES.slice(0, 4);
  assert.deepEqual(placesOf(slim(piece({ vertices: few.map(vertex), indices: [] }))), few);
});

test("a piece with something to draw keeps a triangle, one with nothing keeps none", () => {
  const indices = (part: Partial<PieceSpec>) => slim(piece(part)).indices.length;
  assert.equal(indices({}), 3);
  assert.equal(indices({ indices: [] }), 0);
  assert.equal(indices({ primitive: 1, indices: [0, 1, 2, 3] }), 3);
  assert.equal(indices({ primitive: 2, indices: [0, 1, 2] }), 0);
});

test("the pieces keep their names, offsets and order", () => {
  const children = [
    piece({ name: "turret", offset: [0, 4, 1], children: [piece({ name: "barrel" })] }),
    piece({ name: "leg" }),
  ];
  const { pieces } = slim(piece({ children }));
  assert.deepEqual(
    pieces.map((p) => [p.name, p.parent, p.offset]),
    [
      ["base", -1, [0, 0, 0]],
      ["turret", 0, [0, 4, 1]],
      ["barrel", 1, [0, 0, 0]],
      ["leg", 0, [0, 0, 0]],
    ],
  );
});

test("the header and the textures' names stay", () => {
  const header = { textures: ["one.dds", "two.dds"], radius: 7, height: 9, mid: [1, 2, 3] };
  const { textures, radius, height, mid } = slim(piece(), header);
  assert.deepEqual({ textures, radius, height, mid }, header);
});
