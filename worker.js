// Python, Scriptorium's core and the files in the phone's own storage. The page asks for one thing at a time ({id, ask, ...}) and gets
// {id, ok} or {id, no: what went wrong}; {id, at: 0..1} says how far a download is.
const PYODIDE = 'https://cdn.jsdelivr.net/pyodide/v314.0.8/full/';
let py, work, net, dir;
const open = new Map(), spare = [];             // the files Python sees in /data, and empty ones for those it makes (SQLite's journals)

const handle = async name => (await dir.getFileHandle(name, { create: true })).createSyncAccessHandle();

/** /data for Python: each file is read and written where it is, so a dictionary of 50 MB takes no memory. */
function mount(FS) {
  const Fail = FS.ErrnoError, file = s => open.get(s.node.name), view = (b, at, n) => new Uint8Array(b.buffer, b.byteOffset + at, n);
  const node = (parent, name, mode) => Object.assign(FS.createNode(parent, name, mode, 0), { node_ops: nodes, stream_ops: streams, atime: Date.now(), mtime: Date.now(), ctime: Date.now() });
  const nodes = {
    getattr(n) {
      const size = FS.isDir(n.mode) ? 4096 : open.get(n.name).getSize(), time = new Date(n.mtime);
      return { dev: 1, ino: n.id, mode: n.mode, nlink: 1, uid: 0, gid: 0, rdev: 0, size, atime: time, mtime: time, ctime: time, blksize: 4096, blocks: Math.ceil(size / 4096) };
    },
    setattr(n, a) { if (a.size !== undefined) open.get(n.name).truncate(a.size); if (a.mode !== undefined) n.mode = a.mode; },
    lookup(parent, name) { if (!open.has(name)) throw new Fail(44); return node(parent, name, 33206); },
    mknod(parent, name, mode) { const h = spare.pop(); if (!h) throw new Fail(51); h.truncate(0); open.set(name, h); return node(parent, name, mode); },
    unlink(parent, name) { const h = open.get(name); h.truncate(0); h.flush(); open.delete(name); spare.push(h); },
    readdir: () => ['.', '..', ...open.keys()],
    rename() { throw new Fail(63); }, symlink() { throw new Fail(63); }, rmdir() { throw new Fail(63); },
  };
  const streams = {
    open() {}, close: s => { file(s)?.flush(); }, fsync: s => { file(s).flush(); return 0; },
    read: (s, b, at, n, pos) => file(s).read(view(b, at, n), { at: pos }),
    write: (s, b, at, n, pos) => { s.node.mtime = Date.now(); return file(s).write(view(b, at, n), { at: pos }); },
    llseek(s, by, from) { const at = by + (from === 1 ? s.position : from === 2 ? file(s).getSize() : 0); if (at < 0) throw new Fail(28); return at; },
  };
  FS.mkdirTree('/data');
  FS.mount({ mount: () => node(null, '/', 16895) }, {}, '/data');
}

/** Download a file in its parts, unpack it and write it to the phone's storage. */
async function fetched(name, its, told) {
  let done = 0;
  const parts = [...its.parts], packed = new ReadableStream({
    async start(to) {
      try {
        for (const part of parts) {
          const r = await fetch('data/' + part);
          if (!r.ok) throw new Error(`${part}: ${r.status}`);
          for (const from = r.body.getReader(); ;) { const { done: end, value } = await from.read(); if (end) break; done += value.length; to.enqueue(value); told(done); }
        }
        to.close();
      } catch (e) { to.error(e); }
    },
  });
  const h = open.get(name), from = packed.pipeThrough(new DecompressionStream('gzip')).getReader();
  h.truncate(0);
  let at = 0;
  for (;;) { const { done: end, value } = await from.read(); if (end) break; at += h.write(value, { at }); }
  h.flush();
  if (at !== its.size) throw new Error(`${name}: ${at} bytes and not ${its.size}`);
}

/** Python's lists as the page's own, with nothing left behind in Python. */
function plain(x) {
  if (!x?.toJs) return x;
  const its = x.toJs({ dict_converter: Object.fromEntries, create_proxies: false });
  x.destroy();
  return its;
}
const memory = () => Math.round(py._module.HEAPU8.length / 1e6);

const does = {
  async start() {
    const t = performance.now(), { loadPyodide } = await import(PYODIDE + 'pyodide.mjs');
    py = await loadPyodide({ indexURL: PYODIDE });
    const python = performance.now() - t;
    py.unpackArchive(await (await fetch('py/core.zip')).arrayBuffer(), 'zip', { extractDir: '/app' });
    for (const f of ['work.py', 'net.py']) py.FS.writeFile('/app/' + f, await (await fetch('py/' + f)).text());
    py.runPython("import sys, os; sys.path.insert(0, '/app'); os.chdir('/app'); sys.dont_write_bytecode = True; import work; work.without_wal()\n"
      + 'import scriptorium.texts.dictionaries, scriptorium.texts.library, scriptorium.texts.scansion, scriptorium.texts.search, scriptorium.core.store, scriptorium.core.vocab');
    return { python, all: performance.now() - t, version: py.runPython('sys.version.split()[0]') };
  },
  async store({ files, now }, told) {
    const root = await navigator.storage.getDirectory(), t = performance.now();
    dir = await root.getDirectoryHandle('scriptorium-test', { create: true });
    for (const name of ['visits.db', ...Object.keys(files)]) open.set(name, await handle(name));
    for (let i = 0; i < 6; i++) spare.push(await handle('spare' + i));
    mount(py.FS);
    const all = Object.values(files).reduce((n, x) => n + x.packed, 0), missing = Object.entries(files).filter(([name, x]) => open.get(name).getSize() !== x.size);
    let before = 0, bytes = 0;
    for (const [name, x] of missing) { await fetched(name, x, n => { bytes = before + n; told(bytes / all); }); before += x.packed; }
    py.globals.set('now', now);
    return { took: performance.now() - t, bytes, visits: plain(py.runPython("work.visits('/data/visits.db', now)")) };
  },
  ready() { work = py.runPython("w = work.Work('/data'); w"); return memory(); },
  step({ name, page }) {
    const t = performance.now(), [answer, each] = plain(page === undefined ? work[name]() : work[name](page));
    return { answer, each, took: performance.now() - t, memory: memory() };
  },
  async odycy() {
    if (!net) {
      await py.loadPackage('numpy', { messageCallback() {} });
      net = py.runPython("import net; n = net.Net(open('/data/odycy.npz', 'rb').read()); n");
    }
    const t = performance.now(), answer = plain(net.read());
    return { answer, speed: net.words / (performance.now() - t) * 1000, memory: memory() };
  },
  page: ({ n }) => plain(work.page(n)),
  entry({ word }) { const t = performance.now(), [text] = plain(work.entry(word)); return { text, took: performance.now() - t }; },
};

self.onmessage = async ({ data: { id, ask, ...more } }) => {
  try { postMessage({ id, ok: await does[ask](more, at => postMessage({ id, at })) }); }
  catch (e) { postMessage({ id, no: (/^(Error|PythonError)?$/.test(e?.name ?? '') ? String(e?.message || e) : `${e.name}: ${e.message}`).trim().split('\n').slice(-3).join(' ').slice(-400) }); }
};
