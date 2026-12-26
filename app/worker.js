// Python with Scriptorium's core, the files in the phone's own storage, and the downloads. The page sends {id, does, ...} and gets
// {id, ok} or {id, no: what went wrong}. What it isn't waiting for comes without an id: {pack: how a download is getting on}, and
// {elsewhere: true} when another window has taken the files over.
import { Files } from './files.js';
import { mount } from './mount.js';

const PYODIDE = new URL('python/', import.meta.url).href, FOLDER = 'scriptorium';
const others = new BroadcastChannel('scriptorium'), pause = ms => new Promise(done => setTimeout(done, ms));
const later = new Map();                               // questions whose answer takes a while: their numbers, and who waits for it
let files, py, seen, ask, goOn, said, letGo, packs = [], due = 0;

// ---------------------------------------------------------------- the files
/** Only one window can have the files. `take`: have the others give them up. */
async function mine(take) {
  if (!navigator.locks) return;
  if (take) others.postMessage('mine');
  const wait = new AbortController(), late = setTimeout(() => wait.abort(), take ? 6000 : 1500);      // (a page just left lets go soon)
  await new Promise((done, no) => {
    navigator.locks.request('scriptorium', { signal: wait.signal }, () => {
      clearTimeout(late);
      done();
      return new Promise(go => { letGo = go; });
    }).catch(() => no(Object.assign(new Error('Scriptorium is open in another window.'), { name: 'Elsewhere' })));
  });
}

others.onmessage = ({ data }) => {
  if (data !== 'mine' || !letGo) return;
  files?.close();
  files = null;
  letGo();
  letGo = null;
  postMessage({ elsewhere: true });
};

const text = name => { const f = files.find(name), b = new Uint8Array(f?.size ?? 0); if (f) files.read(f, b, 0); return new TextDecoder().decode(b); };
/** A small file of the app's own, as JSON. */
function list(name) { try { return JSON.parse(text(name)); } catch { return {}; } }
function write(name, its) {
  const f = files.make(files.root, `${name}.new`);
  files.write(f, new TextEncoder().encode(JSON.stringify(its)), 0);
  files.save(f);
  files.move(f, files.root, name);
}

// ---------------------------------------------------------------- Python
async function python() {
  const { loadPyodide } = await import(PYODIDE + 'pyodide.mjs');
  const [its, core] = await Promise.all([loadPyodide({ indexURL: PYODIDE }), fetch('core.zip').then(r => r.arrayBuffer())]);
  its.unpackArchive(core, 'zip', { extractDir: '/app' });
  its.runPython("import os, sys; os.chdir('/app'); sys.path.insert(0, '/app'); sys.dont_write_bytecode = True");
  return its;
}

/** Let what goes on beside the questions do a little, for as long as there's something. */
function beside() {
  if (due) return;
  const wait = goOn();
  if (later.size) {
    for (const { n, ok, no } of JSON.parse(said())) {
      const [done, trouble] = later.get(n) ?? [];
      later.delete(n);
      if (no) trouble?.(new Error(no)); else done?.(ok);
    }
  }
  if (wait === undefined || wait === null) return;
  due = setTimeout(async () => { due = 0; if (!files) return; beside(); await files.settle(); }, Math.max(0, wait * 1000));
}

/** Ask the core something, whose answer is there at once. */
function asked(what, its = {}) { return JSON.parse(ask(what, JSON.stringify(its))); }

/** The same, and wait for it if it's answered in small steps. */
async function answered(what, its = {}) {
  const answer = asked(what, its), wait = answer?.later && new Promise((done, no) => later.set(answer.later, [done, no]));
  beside();
  await files.settle();
  return wait || answer;
}

// ---------------------------------------------------------------- downloads
const queue = [], stopped = new Set();
let busy = false;

/** What there is of a pack here: how much of it has come, and whether it's all there and the newest. */
function state(pack) {
  const have = list('packs.json')[pack.name], coming = list('coming.json')[pack.name], part = coming?.version === pack.version ? coming.done : 0;
  const { name, lang, title, about, credit, license, link, size, packed, kind = 'dictionary', urn, words, english } = pack;
  return { name, lang, title, about, credit, license, link, size, packed, kind, urn, words, english, here: !!have, old: !!have && have !== pack.version,
    came: pack.parts.slice(0, part).reduce((n, p) => n + p.packed, 0), coming: queue.includes(pack) };
}

/** Download a text's translation from its collection on GitHub, if it isn't here. */
async function inEnglish(urn) {
  const its = await answered('translation', { urn, page: 0 });
  if (!its.get) return;
  if (!/^https:\/\/raw\.githubusercontent\.com\/(PerseusDL|OpenGreekAndLatin)\//.test(its.get)) throw new Error('that’s no collection of texts');
  const r = await fetch(its.get);
  if (!r.ok) throw new Error(`${its.name}: ${r.status}`);
  const b = new Uint8Array(await r.arrayBuffer()), [folder, name] = its.to.split('/'), up = files.find(folder) ?? files.makeFolder(files.root, folder);
  if (up.folder.has(name)) return;
  const f = files.make(up, name);
  files.write(f, b, 0);
  files.save(f);
  await files.settle();
}

const news = (pack, more = {}) => postMessage({ pack: { ...state(pack), ...more } });

/** One part of a pack, whole and right, however often it takes. */
async function part(pack, p, came) {
  for (let tries = 0; ; tries++) {
    try {
      const r = await fetch(`${pack.kind === 'text' ? 'texts' : 'dictionaries'}/${p.name}`, { cache: 'no-store' });
      if (!r.ok) throw new Error(`${p.name}: ${r.status}`);
      const its = [];
      let n = 0;
      for (const from = r.body.getReader(); ;) {
        const { done, value } = await from.read();
        if (done) break;
        its.push(value); n += value.length;
        came(n);
        if (stopped.has(pack.name)) { from.cancel(); return null; }
      }
      const all = new Uint8Array(await new Blob(its).arrayBuffer()), sum = new Uint8Array(await crypto.subtle.digest('SHA-256', all));
      if ([...sum].map(b => b.toString(16).padStart(2, '0')).join('') !== p.sum) throw new Error(`${p.name} came damaged`);
      return new Uint8Array(await new Response(new Blob([all]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    } catch (e) {
      if (stopped.has(pack.name)) return null;
      if (tries >= 7) throw Object.assign(new Error('There was no connection for a while. What has come is kept.'), { name: 'Offline', cause: e });
      news(pack, { waiting: true });
      await Promise.race([pause(1000 * 2 ** Math.min(tries, 5)), new Promise(done => addEventListener('online', done, { once: true }))]);
    }
  }
}

/** Download a pack into the phone's files, beginning where it stopped the last time. */
async function get(pack) {
  const had = list('coming.json')[pack.name], name = `${pack.file}.part`;
  let f = files.find(name), done = f && had?.version === pack.version ? had.done : 0, last = 0;
  let before = pack.parts.slice(0, done).reduce((n, p) => n + p.packed, 0);
  if (pack.kind === 'text' && had?.version === pack.version && files.find(pack.file)?.size === pack.size) return takeIn(pack);     // (broken off there)
  if (f && !done) { files.remove(f); f = null; }
  f ??= files.make(files.root, name);
  const came = n => { if (performance.now() - last > 150) { last = performance.now(); news(pack, { came: before + n }); } };
  for (; done < pack.parts.length; done++) {
    const p = pack.parts[done], its = await part(pack, p, came);
    if (!files) return;                                // (another window has them now)
    if (!its) { files.remove(f); write('coming.json', { ...list('coming.json'), [pack.name]: undefined }); return; }        // (stopped)
    files.write(f, its, done * pack.part);
    files.sync(f);
    write('coming.json', { ...list('coming.json'), [pack.name]: { version: pack.version, done: done + 1 } });
    await files.settle();
    before += p.packed;
  }
  if (f.size !== pack.size) { files.remove(f); throw new Error(`${pack.file} is ${f.size} bytes and not ${pack.size}`); }
  files.move(f, files.root, pack.file);
  seen.changed(pack.file);
  if (pack.kind === 'text') return takeIn(pack);
  await itsHere(pack);
  postMessage({ here: asked('came', { lang: pack.lang }).here });
}

async function itsHere(pack) {
  write('packs.json', { ...list('packs.json'), [pack.name]: pack.version });
  write('coming.json', { ...list('coming.json'), [pack.name]: undefined });
  await files.settle();
}

/** A text has come: it goes into the library, and then its file isn't needed any more. */
async function takeIn(pack) {
  await files.settle();
  news(pack, { came: pack.packed, putting: true });
  await answered('take_in', { file: pack.file });
  if (!files) return;
  files.remove(files.find(pack.file));
  seen.changed(pack.file);
  await itsHere(pack);
  postMessage({ texts: pack.urn });
  if (pack.english) inEnglish(pack.urn).catch(() => { /* (then it's fetched when it's wanted) */ });
}

async function downloads() {
  if (busy) return;
  busy = true;
  for (let pack; (pack = queue[0]) && files;) {
    let trouble = '';
    try { await get(pack); } catch (e) { trouble = e.code === 'ENOSPC' ? 'There’s no room left on the phone.' : e.message; }
    queue.shift();
    stopped.delete(pack.name);
    if (files) { await files.settle(); news(pack, { trouble }); }
  }
  busy = false;
}

// ---------------------------------------------------------------- what the page can ask for
const does = {
  async begin({ take }) {
    const t = performance.now();
    await mine(take);
    const root = await navigator.storage.getDirectory();
    const listed = Promise.all(['dictionaries', 'texts'].map(x => fetch(`${x}/all.json`).then(r => r.json())));
    [py, files, packs] = await Promise.all([python(), root.getDirectoryHandle(FOLDER, { create: true }).then(d => Files.open(d)), listed.then(x => x.flat())]);
    seen = mount(py.FS, files, '/data');
    const phone = py.runPython("from scriptorium.phone.asked import Phone; Phone('/data')");
    [ask, goOn, said] = [phone.ask, phone.go_on, phone.said];
    const { version, here } = asked('start');
    beside();
    await files.settle();
    return { version, here, packs: packs.map(state), took: performance.now() - t };
  },
  ask: ({ what, its }) => answered(what, its),
  english: ({ urn }) => inEnglish(urn),
  /** A file of the phone's, to give away. */
  file({ path }) {
    const f = files.find(path), b = new Uint8Array(f.size);
    files.read(f, b, 0);
    return b;
  },
  /** A file from elsewhere, put among the phone's. */
  async take({ name, blob }) {
    const had = files.find(name);
    if (had) { files.remove(had); seen.changed(name); }
    const f = files.make(files.root, name);
    let at = 0;
    for (const from = blob.stream().getReader(); ;) {
      const { done, value } = await from.read();
      if (done) break;
      at += files.write(f, value, at);
    }
    files.sync(f);
    await files.settle();
  },
  async get({ name }) {
    const pack = packs.find(p => p.name === name), { quota = Infinity, usage = 0 } = await navigator.storage.estimate?.() ?? {};
    const needs = Math.ceil(pack.size * 1.1 / 1e6);
    if ((quota - usage) / 1e6 < needs) throw new Error(`It needs ${needs} MB, and the phone has less than that left for the app.`);
    if (!queue.includes(pack)) queue.push(pack);
    news(pack);
    downloads();
  },
  stop({ name }) {
    const pack = packs.find(p => p.name === name);
    if (queue[0] === pack && busy) stopped.add(name);
    else { if (queue.includes(pack)) queue.splice(queue.indexOf(pack), 1); }
    news(pack, { coming: false, came: 0 });
  },
  async remove({ name }) {
    const pack = packs.find(p => p.name === name), f = files.find(pack.file);
    if (pack.kind === 'text') asked('remove', { urn: pack.urn });
    if (f) { files.remove(f); seen.changed(pack.file); }
    write('packs.json', { ...list('packs.json'), [name]: undefined });
    if (pack.kind !== 'text') asked('came', { lang: pack.lang });
    await files.settle();
    news(pack);
    if (pack.kind === 'text') postMessage({ texts: pack.urn, gone: true });
  },
  async room() { return { ...await navigator.storage.estimate(), kept: await navigator.storage.persisted() }; },
};

self.onmessage = async ({ data: { id, does: what, ...its } }) => {
  try { postMessage({ id, ok: await does[what](its) }); }
  catch (e) { postMessage({ id, no: { name: e.name, message: String(e?.message || e).trim().split('\n').slice(-3).join(' ').slice(-400) } }); }
};
