// BAR's games are rapid packages: a repository's versions.gz names each game
// version's package, the package (packages/<md5>.sdp) lists the game's files,
// and each file is stored once in the pool under its content's md5
// (pool/<2 hex digits>/<30 hex digits>.gz). Game versions share most pool files.

import { hex } from "./bytes.mjs";

export const VERSIONS_PATH = "rapid/repos-cdn.beyondallreason.dev/byar/versions.gz";

// versions.gz lines are "<tag>,<package md5>,<depends>,<name>". The package of
// the game version called `name` ("Beyond All Reason test-32096-66fbac2").
export function packageOf(versionsText, name) {
  for (const line of versionsText.split("\n")) {
    const [, md5, depends, lineName] = line.split(",");
    if (lineName?.trim() !== name) continue;
    if (depends)
      throw new Error(`${name} depends on ${depends}; dependent packages are not supported`);
    return md5;
  }
  throw new Error(`no rapid package for "${name}" in ${VERSIONS_PATH}`);
}

export function packagePath(md5) {
  return `packages/${md5}.sdp`;
}

export function poolPath(md5) {
  return `pool/${md5.slice(0, 2)}/${md5.slice(2)}.gz`;
}

// An unpacked .sdp: per file, a name length byte, the name, the content's md5
// (16 bytes), its crc32 and its size (4 bytes each, big-endian).
export function parseSdp(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder();
  const files = [];
  let at = 0;
  while (at < bytes.length) {
    const nameLength = bytes[at];
    const name = decoder.decode(bytes.subarray(at + 1, at + 1 + nameLength));
    at += 1 + nameLength;
    const md5 = hex(bytes.subarray(at, at + 16));
    const crc32 = view.getUint32(at + 16);
    const size = view.getUint32(at + 20);
    at += 24;
    if (at > bytes.length) throw new Error("truncated .sdp package");
    files.push({ name, md5, crc32, size });
  }
  return files;
}

const bytesOfHex = (text) => Uint8Array.from(text.match(/../g) ?? [], (pair) => parseInt(pair, 16));

// The unpacked .sdp `bytes` with other content under some of its names. `files`: by the md5 of the
// content replaced, the {md5, crc32, size} of the content in its place.
export function withFilesReplaced(bytes, files) {
  const changed = bytes.slice();
  const view = new DataView(changed.buffer);
  for (let at = 0; at < changed.length; ) {
    const md5At = at + 1 + changed[at];
    const file = files[hex(changed.subarray(md5At, md5At + 16))];
    if (file) {
      changed.set(bytesOfHex(file.md5), md5At);
      view.setUint32(md5At + 16, file.crc32);
      view.setUint32(md5At + 20, file.size);
    }
    at = md5At + 24;
  }
  return changed;
}

// The pool files of a package, each once (files with the same content share one).
// unpackedSize is the size of the content; the pool keeps it gzipped. name is a game path
// with that content.
export function poolFiles(sdpFiles) {
  const byMd5 = new Map(sdpFiles.map((f) => [f.md5, f]));
  return [...byMd5.values()].map(({ name, md5, crc32, size }) => ({
    path: poolPath(md5),
    name,
    md5,
    crc32,
    unpackedSize: size,
  }));
}
