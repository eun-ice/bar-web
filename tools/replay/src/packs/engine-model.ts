// A model as the light engine keeps it. That engine drops a model's geometry once it has derived the
// extents from it (engine/light: "drop model geometry after deriving everything from it"): of each
// piece it keeps the first two vertices (where effects are emitted), the extents, and whether there
// is anything to draw. An .s3o file with just these gives it the same model, at a twentieth of the
// bytes. The page draws the whole file.
//
// Layout (engine: rts/Rendering/Models/s3o.h): a header, then pieces of 13 words that point to their
// name, children, vertices (8 floats each, the place first) and indices.

const HEADER_BYTES = 52;
const PIECE_WORDS = 13;
const VERTEX_FLOATS = 8;
const EMIT_VERTICES = 2;
const AT = {
  name: 0,
  childCount: 1,
  children: 2,
  vertexCount: 3,
  vertices: 4,
  kind: 6,
  indexCount: 7,
  indices: 8,
};
const HEADER_AT = { root: 36, texture1: 44, texture2: 48 };
const TRIANGLES = 0;
const STRIP = 1;
const QUADS = 2;

type Place = [number, number, number];

/** Grows as it is written; every item starts on a whole word. */
class Writer {
  private words = new DataView(new ArrayBuffer(1024));
  size = 0;

  reserve(bytes: number): number {
    const at = this.size;
    this.size += Math.ceil(bytes / 4) * 4;
    if (this.size > this.words.byteLength) {
      const larger = new Uint8Array(this.size * 2);
      larger.set(new Uint8Array(this.words.buffer));
      this.words = new DataView(larger.buffer);
    }
    return at;
  }

  int = (at: number, value: number) => this.words.setInt32(at, value, true);
  float = (at: number, value: number) => this.words.setFloat32(at, value, true);

  put(bytes: Uint8Array): number {
    const at = this.reserve(bytes.length);
    new Uint8Array(this.words.buffer).set(bytes, at);
    return at;
  }

  bytes = () => new Uint8Array(this.words.buffer, 0, this.size);
}

// As the engine folds them: a later vertex counts only where it is really smaller or larger, so
// that also the sign of a zero stays.
function extents(places: Place[]): Place[] {
  const least = [...(places[0] as Place)] as Place;
  const most = [...least] as Place;
  for (const place of places)
    for (const axis of [0, 1, 2] as const) {
      if (place[axis] < least[axis]) least[axis] = place[axis];
      if (place[axis] > most[axis]) most[axis] = place[axis];
    }
  return [least, most];
}

// The places that give the engine the same emit points and extents as all of `places`.
function keptPlaces(places: Place[]): Place[] {
  if (places.length <= EMIT_VERTICES + 2) return places;
  return [...places.slice(0, EMIT_VERTICES), ...extents(places)];
}

// Whether the engine has something to draw of a piece once it has made triangles of its indices.
// Ref: engine rts/Rendering/Models/S3OParser.cpp Trianglize
function drawn(kind: number, indexCount: number): boolean {
  if (kind === QUADS) return indexCount >= 4 && indexCount % 4 === 0;
  if (kind === STRIP || kind === TRIANGLES) return indexCount >= 3;
  throw new Error(`a piece of an unknown kind (${kind})`);
}

class Shrinker {
  private readonly from: DataView;
  private readonly source: Uint8Array;
  private readonly out = new Writer();

  constructor(source: Uint8Array) {
    this.source = source;
    this.from = new DataView(source.buffer, source.byteOffset, source.byteLength);
  }

  private int = (at: number) => this.from.getInt32(at, true);

  private text(at: number): number {
    return this.out.put(this.source.subarray(at, this.source.indexOf(0, at) + 1));
  }

  private places(at: number, count: number): Place[] {
    const float = (i: number) => this.from.getFloat32(at + 4 * i, true);
    return Array.from({ length: count }, (_, v) => {
      const first = v * VERTEX_FLOATS;
      return [float(first), float(first + 1), float(first + 2)];
    });
  }

  private vertices(places: Place[]): number {
    const at = this.out.reserve(places.length * VERTEX_FLOATS * 4);
    places.forEach((place, v) => {
      place.forEach((value, axis) => {
        this.out.float(at + 4 * (v * VERTEX_FLOATS + axis), value);
      });
    });
    return at;
  }

  private piece(at: number): number {
    const word = (index: number) => this.int(at + 4 * index);
    const to = this.out.put(this.source.subarray(at, at + 4 * PIECE_WORDS));
    const set = (index: number, value: number) => this.out.int(to + 4 * index, value);
    const places = keptPlaces(this.places(word(AT.vertices), word(AT.vertexCount)));
    const indexCount = drawn(word(AT.kind), word(AT.indexCount)) ? 3 : 0;
    set(AT.name, this.text(word(AT.name)));
    set(AT.vertexCount, places.length);
    set(AT.vertices, this.vertices(places));
    set(AT.kind, TRIANGLES);
    set(AT.indexCount, indexCount);
    set(AT.indices, this.out.reserve(4 * indexCount)); // the first vertex three times
    const children = this.out.reserve(4 * word(AT.childCount));
    set(AT.children, children);
    for (let i = 0; i < word(AT.childCount); i++)
      this.out.int(children + 4 * i, this.piece(this.int(word(AT.children) + 4 * i)));
    return to;
  }

  model(): Uint8Array {
    this.out.put(this.source.subarray(0, HEADER_BYTES));
    for (const at of [HEADER_AT.texture1, HEADER_AT.texture2])
      if (this.int(at) !== 0) this.out.int(at, this.text(this.int(at)));
    this.out.int(HEADER_AT.root, this.piece(this.int(HEADER_AT.root)));
    return this.out.bytes();
  }
}

export const engineModel = (s3o: Uint8Array): Uint8Array => new Shrinker(s3o).model();
