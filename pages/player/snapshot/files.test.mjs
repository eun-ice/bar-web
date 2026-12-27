import assert from "node:assert/strict";
import { test } from "node:test";
import { openStreams, putFiles } from "./files.mjs";

// The parts of Emscripten's FS that openStreams uses; the first three numbers are taken.
function standInFS() {
  const streams = [0, 1, 2].map((fd) => ({ fd }));
  const opened = [];
  return {
    streams,
    opened,
    open(path, flags) {
      let fd = 0;
      while (streams[fd]) fd++;
      opened.push({ path, flags });
      streams[fd] = { fd, path };
      return streams[fd];
    },
    closeStream(fd) {
      streams[fd] = null;
    },
    createStream(stream, fd) {
      stream.fd = fd;
      streams[fd] = stream;
    },
  };
}

const state = (fd, path, rest = {}) => ({ fd, path, flags: 0, position: 0, ...rest });

test("open files come back under their numbers, with a gap between them", () => {
  const FS = standInFS();
  openStreams(FS, [state(3, "/a"), state(7, "/b", { position: 12 })]);
  assert.equal(FS.streams[3].path, "/a");
  assert.equal(FS.streams[7].path, "/b");
  assert.equal(FS.streams[7].position, 12);
  assert.ok(!FS.streams[4]);
});

test("an open file is not emptied by opening it again", () => {
  const FS = standInFS();
  const [write, create, exclusive, truncate] = [0o1, 0o100, 0o200, 0o1000];
  openStreams(FS, [state(3, "/log", { flags: write | create | exclusive | truncate })]);
  assert.deepEqual(FS.opened, [{ path: "/log", flags: write | create }]);
});

test("folders come before what is in them, and the working directory last", () => {
  const calls = [];
  const FS = Object.fromEntries(
    ["mkdirTree", "symlink", "writeFile", "chdir"].map((name) => [
      name,
      (...args) => calls.push([name, ...args]),
    ]),
  );
  putFiles(FS, {
    cwd: "/write",
    directories: ["/write"],
    links: [{ path: "/write/maps", target: "/content/maps" }],
    files: [{ path: "/write/a", bytes: "A" }],
  });
  assert.deepEqual(calls, [
    ["mkdirTree", "/write"],
    ["symlink", "/content/maps", "/write/maps"],
    ["writeFile", "/write/a", "A"],
    ["chdir", "/write"],
  ]);
});
