// A folder on the phone, or that another app shows there, which the devices are kept in step through: one that Syncthing, say, keeps the
// same as on the computer. The browser lets the app into it when somebody has chosen it, and may want to be asked again the next time.
import { FOLDER, Shared, wrong } from './shared.js';

const WHOSE = /-[0-9a-f]{8}$/, NAME = /^[0-9a-f]{64}$/, KEEPS = 'scriptorium-folder', MAY = { mode: 'readwrite' };
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

/** The browser's own store, which can keep a folder that was chosen: do something with it. */
async function store(how, fn) {
  const db = await new Promise((done, no) => {
    const its = indexedDB.open(KEEPS, 1);
    its.onupgradeneeded = () => its.result.createObjectStore('its');
    its.onsuccess = () => done(its.result);
    its.onerror = () => no(its.error);
  });
  try {
    const its = db.transaction('its', how), asked = fn(its.objectStore('its'));
    await new Promise((done, no) => { its.oncomplete = done; its.onerror = its.onabort = () => no(its.error); });
    return asked?.result;
  } finally { db.close(); }
}
/** The folder that was chosen, and choosing another, or none. as: the name it's kept under. */
export const chosen = (as = 'folder') => store('readonly', s => s.get(as));
export const choose = (folder, as = 'folder') => store('readwrite', s => folder ? s.put(folder, as) : s.delete(as));
/** Whether the browser still lets the app in. ask: ask for it, which only a tap may do. */
export async function mayUse(folder, ask = false) {
  if (!folder.queryPermission) return true;
  return await folder.queryPermission(MAY) === 'granted' || ask && await folder.requestPermission(MAY) === 'granted';
}

export class Folder extends Shared {
  constructor(kept, local) { super(kept, local); Object.assign(this, { its: null, may: false, tree: {} }); }

  get on() { return !!this.its; }
  get name() { return this.its?.name ?? ''; }

  /** Use this one from now on, or none. */
  async use(its) {
    this.its = its ?? null;
    this.may = !!its && await mayUse(its).catch(() => false);
  }

  /** Do something there; what goes wrong is said in plain words. */
  async doing(fn) {
    try { return await fn(); } catch (e) {
      if (e.name === 'NotAllowedError' || e.name === 'SecurityError') { this.may = false; throw wrong('NotAllowed', 'The app has to be allowed to use the folder again.'); }
      if (e.name === 'NoModificationAllowedError') throw wrong('Refused', 'Something in the folder is just being changed.');
      if (e.name === 'NotFoundError') throw wrong('Refused', 'The folder isn’t there just now.');
      if (e.name === 'QuotaExceededError') throw wrong('Full', 'There’s no room left where the folder is.');
      throw e;
    }
  }

  /** The folder with everything in it: in the one that was chosen, unless that's it. */
  root(create = false) { return this.its.name === FOLDER ? this.its : this.its.getDirectoryHandle(FOLDER, { create }); }

  // ---------------------------------------------------------------- what Shared asks for
  async look() {
    if (!this.may && !(this.may = await mayUse(this.its))) throw wrong('NotAllowed', 'The app has to be allowed to use the folder again.');
    this.tree = {};
    let root;
    try { root = await this.root(); } catch (e) {
      if (e.name !== 'NotFoundError') return this.doing(() => { throw e; });
      await this.doing(async () => { for await (const _ of this.its.keys()) break; });        // (whether the chosen one is there)
      return undefined;                                // (nobody has written anything yet)
    }
    return this.doing(async () => {
      for await (const [whose, part] of root.entries()) {
        if (part.kind !== 'directory' || !WHOSE.test(whose)) continue;
        const files = {};
        for await (const [name, its] of part.entries()) {
          if (its.kind === 'file' && name === 'index.json') files[name] = [name, its];
          else if (its.kind === 'directory' && (name === 'pieces' || name === 'pictures')) for await (const [x, f] of its.entries()) if (f.kind === 'file' && NAME.test(x)) files[`${name}/${x}`] = [`${name}/${x}`, f];
        }
        this.tree[whose.toLowerCase()] = { whose, files };
      }
    });
  }

  parts() { return this.tree; }

  async read(f) { return this.doing(async () => new Uint8Array(await (await f.getFile()).arrayBuffer())); }

  /** What's in a file, if it's all there: what it's called says what it must add up to. */
  async fetched([name, f]) {
    const its = await this.read(f);
    if (name === 'index.json') return its;
    let whole = its;
    if (name.startsWith('pieces/')) {                  // (its name is of what's packed in it)
      try { whole = new Uint8Array(await new Response(new Blob([its]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()); } catch { whole = new Uint8Array(); }
    }
    if (hex(await crypto.subtle.digest('SHA-256', whole)) !== name.split('/')[1]) throw wrong('Refused', 'It’s still arriving.');
    return its;
  }

  async unchanged([, f], bytes) { return same(await this.read(f), bytes); }

  async send(at, names, read, tell = () => {}) {
    let done = 0;
    await this.doing(async () => {
      let part = await this.root(true);
      if (at) part = await part.getDirectoryHandle(at, { create: true });
      const subs = {};
      for (const name of names) {
        const [last, sub] = name.split('/').reverse(), up = sub ? subs[sub] ??= await part.getDirectoryHandle(sub, { create: true }) : part;
        const to = await (await up.getFileHandle(last, { create: true })).createWritable();
        try {
          await to.write(read(name));
          await to.close();                            // (only now it takes the place of what was there)
        } catch (e) { await to.abort().catch(() => {}); throw e; }             // (or nobody could write there till the app is closed)
        tell(++done, names.length);
      }
    });
  }

  async drop(at, files) {
    await this.doing(async () => {
      const part = await (await this.root()).getDirectoryHandle(at);
      for (const [name] of files) { const [last, sub] = name.split('/').reverse(); await (await part.getDirectoryHandle(sub)).removeEntry(last); }
    });
  }
}
