// The phone's own storage, as folders of files that can be read and written at once, the way Python and SQLite want them.
//
// A browser only opens a file after a while (createSyncAccessHandle), and only one worker can have it. So all of them are opened at
// the start, under numbers: `f1`, `f2` and so on, some of them empty, ready for files yet to be made. Which file is where, and what's
// in the small ones, is written one after another in an index. Nothing in it is ever changed, only added to, so that whatever moment
// the phone goes off at, it's as it was after one of the last changes: a file that takes another's place is the old one or the new
// one, never half of it. When most of the index is out of date it's written anew (in `index.a` and `index.b` by turns).
//
//     const files = await Files.open(directory);
//     const note = files.make(files.root, 'note.md');  files.write(note, bytes, 0);  files.save(note);
//     await files.settle();                            // after every piece of work: all of it is safe then

const MAGIC = 0x53435231, HEAD = 16;                   // "SCR1", the version of all this
const SPARE = 8;                                       // empty files kept ready
const BIG = 256 * 1024;                                // a file larger than this gets one of its own
const OWN = /\.db(?:$|[-.])/;                          // and so do databases and what SQLite writes beside them, from the start
const FILE = 1, ELSEWHERE = 2, FOLDER = 3, GONE = 4, MOVED = 5, TIME = 6;
const text = new TextEncoder(), letters = new TextDecoder();

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ n >>> 1 : n >>> 1; return n; });
/** A number that comes out different if a byte has changed (CRC-32). */
export function sum(bytes) {
  let c = -1;
  for (let i = 0; i < bytes.length; i++) c = TABLE[(c ^ bytes[i]) & 255] ^ c >>> 8;
  return (c ^ -1) >>> 0;
}

/** Something that can't be done with a file. `code` is what a computer would call it: ENOENT, EEXIST, ENOTEMPTY, ENOSPC, EIO. */
export class Trouble extends Error {
  constructor(code, about) { super(`${code}: ${about}`); this.code = code; }
}

/** What a browser says went wrong, as Trouble. */
function trouble(e, about) {
  return e instanceof Trouble ? e : new Trouble(e?.name === 'QuotaExceededError' ? 'ENOSPC' : 'EIO', `${about}: ${e?.message ?? e}`);
}

const pause = ms => new Promise(done => setTimeout(done, ms));

/** Open one file of the browser's. The app may just have been started again, with the last worker still letting go of it. */
async function opened(dir, name) {
  const file = await dir.getFileHandle(name, { create: true });
  for (let tries = 0; ; tries++) {
    try { return await file.createSyncAccessHandle(); } catch (e) { if (tries >= 40 || e?.name === 'NotFoundError') throw trouble(e, name); }
    await pause(100);
  }
}

export class Files {
  /** The files in a directory of the browser's (navigator.storage.getDirectory()). */
  static async open(dir, ready = SPARE) {
    const its = new Files(dir, ready), names = [];
    for await (const name of dir.keys()) names.push(name);
    const numbers = names.filter(n => /^f\d+$/.test(n)).map(n => +n.slice(1));
    try {
      await Promise.all([...['index.a', 'index.b'].map(async (n, k) => { its._index[k] = await opened(dir, n); }),
        ...numbers.map(async n => { its._data.set(n, await opened(dir, 'f' + n)); })]);
      its._read();
      await its.settle();
    } catch (e) { its.close(); throw e; }
    return its;
  }

  constructor(dir, ready) {
    this.dir = dir;
    this.ready = ready;                                // how many empty files there should be
    this.root = { folder: new Map(), name: '', up: null, time: Date.now() };
    this.lost = 0;                                     // bytes at the end of the index that weren't whole
    this._index = [];                                  // the two of them, and which it is now
    this._now = 0;
    this._turn = 0;
    this._end = HEAD;
    this._live = 0;                                    // bytes in the small files that are there
    this._unsafe = false;                              // whether something's been added to the index since it was flushed
    this._data = new Map();                            // number -> the browser's file
    this._spare = [];
    this._waiting = new Set();                         // files with something in memory that isn't written down
    this._homeless = new Set();                        // files that should have one of the browser's own, when none was ready
    this._begun = false;                               // whether the index has been read
    this._settled = Promise.resolve();
  }

  // ---------------------------------------------------------------- the index
  _read() {
    const turns = this._index.map(h => {
      const b = new Uint8Array(HEAD), v = new DataView(b.buffer);
      if (h.read(b, { at: 0 }) < HEAD || v.getUint32(8) !== sum(b.subarray(0, 8))) return 0;
      if (v.getUint32(0) !== MAGIC) throw new Trouble('EIO', 'these files are of a newer version of the app');
      return v.getUint32(4);
    });
    this._now = turns[1] > turns[0] ? 1 : 0;
    this._turn = turns[this._now];
    if (!this._turn) {
      if ([...this._data.values()].some(h => h.getSize())) throw new Trouble('EIO', 'the list of the files is damaged');
      this._index[this._now].truncate(0);
      this._head(this._now, 1);
    } else this._replay();
    const used = new Set();
    for (const f of this.all()) if (f.own) used.add(f.own);
    for (const n of this._data.keys()) if (!used.has(n)) this._free(n);
    this._begun = true;
  }

  _head(which, turn) {
    const b = new Uint8Array(HEAD), v = new DataView(b.buffer);
    v.setUint32(0, MAGIC); v.setUint32(4, turn); v.setUint32(8, sum(b.subarray(0, 8)));
    this._index[which].write(b, { at: 0 });
    this._index[which].flush();
    [this._now, this._turn] = [which, turn];
  }

  /** Go through the index from its beginning. It ends where something isn't whole. */
  _replay() {
    const h = this._index[this._now], all = new Uint8Array(h.getSize());
    h.read(all, { at: 0 });
    const v = new DataView(all.buffer);
    let at = HEAD;
    while (at + 8 <= all.length) {
      const size = v.getUint32(at), its = all.subarray(at + 8, at + 8 + size);
      if (!size || its.length < size || v.getUint32(at + 4) !== sum(its)) break;
      const kind = its[0], time = v.getFloat64(at + 9), n = v.getUint32(at + 17), long = v.getUint16(at + 21), start = at + 23 + long;
      this._again(kind, time, n, letters.decode(all.subarray(at + 23, start)), start, at + 8 + size - start, all);
      at += 8 + size;
    }
    this.lost = all.length - at;
    if (this.lost) { h.truncate(at); h.flush(); }
    this._end = at;
  }

  _again(kind, time, n, path, start, size, all) {
    const [up, name] = this._place(path);
    if (!up) return;
    const was = up.folder.get(name);
    if (kind === FILE || kind === ELSEWHERE) {
      const f = was && !was.folder ? was : { name, up };
      if (!f.own && f.at) this._live -= f.size;
      delete f.own; delete f.at;
      if (kind === FILE) { Object.assign(f, { at: start, size, time }); this._live += size; }
      else if (this._data.has(n)) Object.assign(f, { own: n, size: this._data.get(n).getSize(), time });
      else { up.folder.delete(name); return; }                      // (it isn't there: somebody has been at the browser's storage)
      up.folder.set(name, f);
    } else if (kind === FOLDER) { if (!was) up.folder.set(name, { folder: new Map(), name, up, time }); }
    else if (!was) return;
    else if (kind === GONE) this._out(was);
    else if (kind === MOVED) {
      const [to, called] = this._place(letters.decode(all.subarray(start, start + size)));
      if (to) this._into(was, to, called);
    } else if (kind === TIME) was.time = time;
  }

  /** [the folder a path is in, its name there] */
  _place(path) {
    const names = path.split('/'), last = names.pop();
    let up = this.root;
    for (const n of names) { up = up.folder.get(n); if (!up?.folder) return [null, last]; }
    return [up, last];
  }

  _add(kind, node, time = node.time, n = 0, more = new Uint8Array(0)) {
    const path = text.encode(this.path(node)), size = 15 + path.length + more.length, b = new Uint8Array(8 + size), v = new DataView(b.buffer);
    b[8] = kind; v.setFloat64(9, time); v.setUint32(17, n); v.setUint16(21, path.length); b.set(path, 23); b.set(more, 23 + path.length);
    v.setUint32(0, size); v.setUint32(4, sum(b.subarray(8)));
    const h = this._index[this._now];
    try { if (h.write(b, { at: this._end }) < b.length) throw new Trouble('ENOSPC', 'the phone is full'); }
    catch (e) { try { h.truncate(this._end); } catch { /* (it can't get smaller either) */ } throw trouble(e, this.path(node)); }
    const start = this._end + 23 + path.length;
    this._end += b.length;
    this._unsafe = true;
    return start;
  }

  _flush() {
    if (!this._unsafe) return;
    try { this._index[this._now].flush(); } catch (e) { throw trouble(e, 'the index'); }
    this._unsafe = false;
  }

  /** Write the index anew, with only what's there. */
  _anew() {
    const old = this._index[this._now], other = 1 - this._now, h = this._index[other], from = [this._now, this._end];
    const nodes = [...this.all()], places = [];
    h.truncate(0);
    [this._now, this._end] = [other, HEAD];
    try {
      for (const f of nodes) {
        if (f.folder) this._add(FOLDER, f);
        else if (f.own) this._add(ELSEWHERE, f, f.time, f.own);
        else if (f.at) { const b = new Uint8Array(f.size); old.read(b, { at: f.at }); places.push([f, this._add(FILE, f, f.time, 0, b)]); }
      }
      h.flush();
      this._head(other, this._turn + 1);
    } catch (e) {                                      // (no room: the old one is as good)
      [this._now, this._end] = from;
      h.truncate(0);
      return;
    }
    for (const [f, at] of places) f.at = at;
    this._unsafe = false;
    old.truncate(0);
    old.flush();
  }

  // ---------------------------------------------------------------- files and folders
  /** Everything there is, each folder before what's in it. */
  * all(from = this.root) {
    for (const f of from.folder.values()) { yield f; if (f.folder) yield* this.all(f); }
  }

  /** A file's path: 'notes/Homer.md'. The first folder's is ''. */
  path(node) { return node.up?.up ? `${this.path(node.up)}/${node.name}` : node.name; }

  /** What's at a path, or nothing. */
  find(path) {
    let its = this.root;
    for (const n of path.split('/').filter(Boolean)) its = its?.folder?.get(n);
    return its;
  }

  /** A new, empty file. */
  make(up, name) {
    if (up.folder.has(name)) throw new Trouble('EEXIST', name);
    const f = { name, up, size: 0, time: Date.now() };
    up.folder.set(name, f);
    try { if (!(OWN.test(name) && this._own(f))) f.at = this._add(FILE, f); } catch (e) { up.folder.delete(name); throw e; }
    if (!f.own && OWN.test(name)) this._homeless.add(f);
    return f;
  }

  makeFolder(up, name) {
    if (up.folder.has(name)) throw new Trouble('EEXIST', name);
    const f = { folder: new Map(), name, up, time: Date.now() };
    up.folder.set(name, f);
    try { this._add(FOLDER, f); } catch (e) { up.folder.delete(name); throw e; }
    return f;
  }

  /** Give a file one of the browser's own, if an empty one is ready. Says whether it has. */
  _own(f) {
    const n = this._spare.pop();
    if (n === undefined) return false;
    const h = this._data.get(n), had = f.at !== undefined, size = f.size;
    try {
      if (size) {
        const b = f.held ? f.held.subarray(0, size) : this._small(f);
        if (h.write(b, { at: 0 }) < size) throw new Trouble('ENOSPC', 'the phone is full');
        h.flush();
      }
      this._add(ELSEWHERE, f, f.time, n);
    } catch (e) { h.truncate(0); this._spare.push(n); throw trouble(e, this.path(f)); }
    if (had) this._live -= f.kept ?? size;
    delete f.at; delete f.held; delete f.kept;
    f.own = n;
    this._waiting.delete(f);
    this._homeless.delete(f);
    return true;
  }

  _small(f) {
    const b = new Uint8Array(f.size);
    if (f.size) this._index[this._now].read(b, { at: f.at });
    return b;
  }

  _free(n) {
    const h = this._data.get(n);
    h.truncate(0);
    h.flush();
    this._spare.push(n);
  }

  /** Take something out of its folder. A file that's still open somewhere can be read there until it's closed. */
  _out(node) {
    node.up.folder.delete(node.name);
    for (const f of node.folder ? [...this.all(node)] : [node]) {
      if (f.folder) continue;
      if (f.opened) { if (!f.own && !f.held) f.held = this._small(f); f.gone = true; }
      if (f.at !== undefined) { this._live -= f.kept ?? f.size; delete f.at; delete f.kept; }
      this._waiting.delete(f);
      this._homeless.delete(f);
      if (f.own && !f.opened && this._begun) this._done(f);
    }
  }

  /** Nobody can get at a file any more: what it was in can be used again, once the index says so for good. */
  _done(f) { if (f.own) { this._flush(); this._free(f.own); delete f.own; } }

  _into(node, up, name) {
    const other = up.folder.get(name);
    if (other && other !== node) this._out(other);
    node.up.folder.delete(node.name);
    Object.assign(node, { up, name });
    up.folder.set(name, node);
  }

  remove(node) {
    if (node.folder?.size) throw new Trouble('ENOTEMPTY', this.path(node));
    this._add(GONE, node);
    this._out(node);
  }

  /** Put something elsewhere, or call it something else. If there's a file there already, it takes its place. */
  move(node, up, name) {
    const other = up.folder.get(name);
    if (other === node) return;
    if (other?.folder?.size) throw new Trouble('ENOTEMPTY', this.path(other));
    for (let f = up; f; f = f.up) if (f === node) throw new Trouble('EINVAL', this.path(node));
    if (node.held) this.save(node);                    // (or the new name would have what was in it before)
    this._add(MOVED, node, node.time, 0, text.encode(this.path({ up, name })));
    this._into(node, up, name);
    if (!node.folder && !node.own && OWN.test(name) && !this._own(node)) this._homeless.add(node);
  }

  touch(node, time) { node.time = time; this._add(TIME, node); }

  // ---------------------------------------------------------------- what's in them
  /** Read into `to`, from a place in the file. Says how many bytes there were. */
  read(f, to, at) {
    if (at >= f.size) return 0;
    const part = to.length > f.size - at ? to.subarray(0, f.size - at) : to;
    if (f.held) { part.set(f.held.subarray(at, at + part.length)); return part.length; }
    try { return f.own ? this._data.get(f.own).read(part, { at }) : this._index[this._now].read(part, { at: f.at + at }); }
    catch (e) { throw trouble(e, this.path(f)); }
  }

  /** Have what's in a small file in memory, with room for this much. */
  _hold(f, size) {
    if (!f.held) { f.held = this._small(f); f.kept = f.at === undefined ? 0 : f.size; }
    if (f.held.length < size) { const b = new Uint8Array(Math.max(size, f.held.length * 2, 4096)); b.set(f.held.subarray(0, f.size)); f.held = b; }
    if (!f.gone) this._waiting.add(f);
  }

  write(f, from, at) {
    const end = at + from.length;
    if (f.own) {
      try { if (this._data.get(f.own).write(from, { at }) < from.length) throw new Trouble('ENOSPC', 'the phone is full'); }
      catch (e) { f.size = this._data.get(f.own).getSize(); throw trouble(e, this.path(f)); }
    } else { this._hold(f, end); f.held.set(from, at); }
    f.size = Math.max(f.size, end);
    f.time = Date.now();
    return from.length;
  }

  resize(f, size) {
    if (f.own) { try { this._data.get(f.own).truncate(size); } catch (e) { throw trouble(e, this.path(f)); } }
    else { this._hold(f, size); f.held.fill(0, Math.min(f.size, size)); }
    f.size = size;
    f.time = Date.now();
  }

  /** Write down what's in memory of a small file. It's safe when the index has been flushed. */
  save(f) {
    if (!f.held || f.gone) return;
    if (f.size > BIG && this._own(f)) return;
    const at = this._add(FILE, f, f.time, 0, f.held.subarray(0, f.size));
    this._live += f.size - f.kept;
    delete f.held; delete f.kept;
    f.at = at;
    this._waiting.delete(f);
  }

  /** What's in a file now is there even if the phone goes off at once. */
  sync(f) {
    if (f.gone) return;
    this.save(f);
    if (f.own) { try { this._data.get(f.own).flush(); } catch (e) { throw trouble(e, this.path(f)); } }
    this._flush();
  }

  /** Somebody has a file open. */
  use(f) { f.opened = (f.opened ?? 0) + 1; }

  /** Somebody has closed it. */
  leave(f) {
    f.opened--;
    if (f.gone) { if (!f.opened) { this._done(f); delete f.held; } } else this.save(f);
  }

  /** To be called after every piece of work: everything's safe then, and there are empty files again for the next. */
  settle() {
    this._write();
    return this._settled = this._settled.catch(() => {}).then(() => this._prepare());
  }

  _write() {
    for (const f of [...this._waiting]) this.save(f);
    this._flush();
  }

  async _prepare() {
    for (let n = 1; this._spare.length < this.ready; n++) {
      if (this._data.has(n)) continue;
      const h = await opened(this.dir, 'f' + n);
      h.truncate(0);
      this._data.set(n, h);
      this._spare.push(n);
    }
    while (this._spare.length > 3 * this.ready) {
      const n = this._spare.pop();
      this._data.get(n).close();
      this._data.delete(n);
      await this.dir.removeEntry('f' + n);
    }
    for (const f of [...this._homeless]) if (!this._own(f)) break;
    if (this._end > 4 * BIG && this._end > 2 * this._live) { this._write(); this._anew(); }
    this._flush();
  }

  close() {
    for (const h of [...this._index, ...this._data.values()]) h?.close();
    this._data.clear();
  }

  /** Throw all of it away: `dir` is the directory they're in, `name` what it's called there. */
  static async forget(dir, name) { await dir.removeEntry(name, { recursive: true }).catch(e => { if (e?.name !== 'NotFoundError') throw e; }); }
}
