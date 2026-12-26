// Shows the phone's files (files.js) to Python as a folder. Emscripten, the system that Python believes it's on, asks for one thing at
// a time, by its own numbers for what goes wrong.
const WRONG = { ENOENT: 44, EEXIST: 20, ENOTEMPTY: 55, ENOSPC: 51, EIO: 29, EINVAL: 28, EPERM: 63 };
const FOLDER = 0o40777, FILE = 0o100666;

export function mount(FS, files, at) {
  /** Do something, with any trouble told in Emscripten's way. */
  const told = fn => (...its) => {
    try { return fn(...its); } catch (e) { if (e?.code && !(e instanceof FS.ErrnoError)) throw new FS.ErrnoError(WRONG[e.code] ?? 29); throw e; }
  };
  const all = its => Object.fromEntries(Object.entries(its).map(([k, fn]) => [k, told(fn)]));
  const shown = (parent, name, its) => {
    const n = FS.createNode(parent, name, its.folder ? FOLDER : FILE, 0);
    return Object.assign(n, { its, node_ops: nodes, stream_ops: streams, atime: its.time, mtime: its.time, ctime: its.time });
  };
  const bytes = (b, from, n) => new Uint8Array(b.buffer, b.byteOffset + from, n);

  const nodes = all({
    getattr({ id, mode, its }) {
      const size = its.folder ? 4096 : its.size, time = new Date(its.time);
      return { dev: 1, ino: id, mode, nlink: 1, uid: 0, gid: 0, rdev: 0, size, blksize: 4096, blocks: Math.ceil(size / 512),
        atime: time, mtime: time, ctime: time };
    },
    setattr(n, { size, mode, mtime, timestamp }) {
      const time = mtime ?? timestamp;
      if (size !== undefined) files.resize(n.its, size);
      if (mode !== undefined) n.mode = mode;
      if (time !== undefined && time !== null) files.touch(n.its, +time);
    },
    lookup(parent, name) {
      const its = parent.its.folder.get(name);
      if (!its) throw new FS.ErrnoError(WRONG.ENOENT);
      return shown(parent, name, its);
    },
    mknod(parent, name, mode) {
      if (!FS.isDir(mode) && !FS.isFile(mode)) throw new FS.ErrnoError(WRONG.EPERM);
      return shown(parent, name, FS.isDir(mode) ? files.makeFolder(parent.its, name) : files.make(parent.its, name));
    },
    unlink(parent, name) { files.remove(parent.its.folder.get(name)); },
    rmdir(parent, name) { files.remove(parent.its.folder.get(name)); },
    rename(n, to, name) {
      let there = null;
      try { there = FS.lookupNode(to, name); } catch { /* (nothing has that name) */ }
      files.move(n.its, to.its, name);
      if (there) FS.hashRemoveNode(there);
      n.name = name;
    },
    readdir: n => ['.', '..', ...n.its.folder.keys()],
    symlink() { throw new FS.ErrnoError(WRONG.EPERM); },
  });

  const streams = all({
    open({ node }) { if (!node.its.folder) files.use(node.its); },
    dup({ node }) { if (!node.its.folder) files.use(node.its); },
    close({ node }) { if (!node.its.folder) files.leave(node.its); },
    read: ({ node }, to, from, n, pos) => files.read(node.its, bytes(to, from, n), pos),
    write: ({ node }, what, from, n, pos) => files.write(node.its, bytes(what, from, n), pos),
    llseek({ node, position }, by, from) {
      const to = by + (from === 1 ? position : from === 2 ? node.its.size : 0);
      if (to < 0) throw new FS.ErrnoError(WRONG.EINVAL);
      return to;
    },
    fsync({ node }) { if (!node.its.folder) files.sync(node.its); return 0; },
  });

  FS.mkdirTree(at);
  const root = FS.mount({ mount: () => shown(null, '/', files.root) }, {}, at);
  return {
    /** A file was made, replaced or removed, and not by Python, which remembers files by their names. */
    changed(path) {
      const names = path.split('/');
      try { FS.hashRemoveNode(names.reduce((up, name) => FS.lookupNode(up, name), root)); } catch { /* (it's gone) */ }
    },
  };
}
