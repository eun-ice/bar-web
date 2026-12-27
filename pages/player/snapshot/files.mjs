// The engine's file system in a snapshot: Emscripten keeps the write directory, the open files and
// the working directory in JavaScript, outside of the engine's memory. The read-only mounts are not in it: the page
// mounts them as for any start.

const DEVICES = new Set(["/dev", "/proc"]); // every start makes them
const STANDARD_STREAMS = 3; // in, out and err, which every start opens
const O_EXCL = 0o200;
const O_TRUNC = 0o1000;

const children = (FS, path) =>
  FS.readdir(path)
    .filter((name) => name !== "." && name !== "..")
    .map((name) => (path === "/" ? `/${name}` : `${path}/${name}`));

function collect(FS, path, state) {
  for (const child of children(FS, path)) {
    const { node } = FS.lookupPath(child, { follow: false });
    if (DEVICES.has(child) || node.mount !== FS.root.mount) continue;
    if (FS.isLink(node.mode)) state.links.push({ path: child, target: FS.readlink(child) });
    else if (FS.isDir(node.mode)) {
      state.directories.push(child);
      collect(FS, child, state);
    } else state.files.push({ path: child, bytes: FS.readFile(child) });
  }
}

function streamState(FS, stream) {
  const { fd, flags, position } = stream;
  if (!stream.path || !(FS.isFile(stream.node.mode) || FS.isDir(stream.node.mode)))
    throw new Error(`a snapshot cannot keep the open stream ${fd} (${stream.path})`);
  return { fd, flags, position, path: FS.getPath(stream.node) };
}

// {cwd, directories, links, files, streams} of a running module's file system.
export function filesOf(FS) {
  const state = { directories: [], links: [], files: [] };
  collect(FS, "/", state);
  const streams = FS.streams
    .filter((stream) => stream && stream.fd >= STANDARD_STREAMS)
    .map((stream) => streamState(FS, stream));
  return { cwd: FS.cwd(), ...state, streams };
}

// In a new module, before it runs. The mounts may be in place already.
export function putFiles(FS, { cwd, directories, links, files }) {
  for (const path of directories) FS.mkdirTree(path);
  for (const { path, target } of links) FS.symlink(target, path);
  for (const { path, bytes } of files) FS.writeFile(path, bytes);
  FS.chdir(cwd);
}

function openAs(FS, { fd, flags, position, path }) {
  const stream = FS.open(path, flags & ~(O_EXCL | O_TRUNC));
  stream.position = position;
  if (stream.fd === fd) return;
  FS.closeStream(stream.fd);
  FS.createStream(stream, fd);
}

// Opens the engine's files again under the numbers it knows them by. After the standard streams
// are open. From the highest down, so that a number is free when its file comes.
export function openStreams(FS, streams) {
  for (const stream of streams.toSorted((a, b) => b.fd - a.fd)) openAs(FS, stream);
}
