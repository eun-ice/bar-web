import assert from "node:assert/strict";
import test from "node:test";
import { InstancedPass, LaterInstancedPass } from "./instanced-pass.ts";

Object.assign(globalThis, {
  GPUBuffer: class {},
  GPUBufferUsage: { STORAGE: 128, COPY_DST: 8, COPY_SRC: 4 },
});

test("nothing is kept until the pipeline is made, then all that is uploaded is drawn", () => {
  let pipeline: GPURenderPipeline | null = null;
  const device = {
    createBuffer: () => ({}),
    createBindGroup: () => ({}),
    queue: { writeBuffer: () => {} },
  } as unknown as GPUDevice;
  const drawn: number[][] = [];
  const encoder = {
    setPipeline: () => {},
    setBindGroup: () => {},
    draw: (...counts: number[]) => drawn.push(counts),
  } as unknown as GPURenderPassEncoder;
  const spec = { floats: 4, vertices: 6, resources: () => [] };
  const pass = new LaterInstancedPass(device, () => pipeline, spec);
  const data = new Float32Array(12);

  assert.equal(pass.upload(data, 3), false);
  pass.draw(encoder);
  assert.deepEqual(drawn, []);

  pipeline = { getBindGroupLayout: () => ({}) } as unknown as GPURenderPipeline;
  assert.equal(pass.upload(data, 3), true);
  pass.draw(encoder);
  assert.deepEqual(drawn, [[6, 3]]);
});

test("what a pass draws with is made for its first draw, not for one that draws nothing", () => {
  const device = {
    createBuffer: () => ({}),
    createBindGroup: () => ({}),
    queue: { writeBuffer: () => {} },
  } as unknown as GPUDevice;
  const pipeline = { getBindGroupLayout: () => ({}) } as unknown as GPURenderPipeline;
  const nothing = () => {};
  const encoder = { setPipeline: nothing, setBindGroup: nothing, draw: nothing };
  let made = 0;
  const resources = () => {
    made++;
    return [];
  };
  const pass = new InstancedPass(device, pipeline, { floats: 4, vertices: 6, resources });
  const draw = (count: number) => {
    pass.upload(new Float32Array(12), count);
    pass.draw(encoder as unknown as GPURenderPassEncoder);
  };
  draw(0);
  assert.equal(made, 0);
  draw(3);
  draw(3);
  assert.equal(made, 1);
});
