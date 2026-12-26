// Python with Scriptorium's core, the files in the phone's own storage, and the downloads. The page sends {id, does, ...} and gets
// {id, ok} or {id, no: what went wrong}. What it isn't waiting for comes without an id: {pack: how a download is getting on}, and
// {elsewhere: true} when another window has taken the files over.
import { Dropbox } from './dropbox.js';
import { Network } from './network.js';
import { Files } from './files.js';
import { Folder, choose, chosen } from './folder.js';
import { mount } from './mount.js';

const PYODIDE = new URL('python/', import.meta.url).href, FOLDER = 'scriptorium';
const others = new BroadcastChannel('scriptorium'), pause = ms => new Promise(done => setTimeout(done, ms));
const later = new Map();                               // questions whose answer takes a while: their numbers, and who waits for it
let files, py, seen, ask, goOn, said, letGo, packs = [], due = 0, dropbox = null, folder = null;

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
const lists = {};
/** A small file of the app's own, as JSON. It's read once, as only the app itself changes it. */
function list(name) { try { return lists[name] ??= JSON.parse(text(name)); } catch { return {}; } }
function write(name, its) {
  delete lists[name];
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
  its.registerJsModule('scriptorium_network', { make: () => new Network() });
  its.runPython("import os, sys; os.chdir('/app'); sys.path.insert(0, '/app'); sys.dont_write_bytecode = True");
  return its;
}

/** Let what goes on beside the questions do a little, for as long as there's something. */
function beside() {
  if (due) return;
  const wait = goOn();
  if (later.size) {
    for (const { n, ok, no, sofar } of JSON.parse(said())) {
      const [done, trouble, told] = later.get(n) ?? [];
      if (sofar !== undefined) { told?.(sofar); continue; }
      later.delete(n);
      if (no) trouble?.(new Error(no)); else done?.(ok);
    }
  }
  if (wait === undefined || wait === null) return;
  due = setTimeout(async () => { due = 0; if (!files) return; beside(); await files.settle(); }, Math.max(0, wait * 1000));
}

/** Ask the core something, whose answer is there at once. */
function asked(what, its = {}) { return JSON.parse(ask(what, JSON.stringify(its))); }

/** The same, and wait for it if it's answered in small steps. told: called with what's been found so far. */
async function answered(what, its = {}, told = null) {
  const answer = asked(what, its), wait = answer?.later && new Promise((done, no) => later.set(answer.later, [done, no, told]));
  beside();
  await files.settle();
  return wait || answer;
}

// ---------------------------------------------------------------- downloads
const queue = [], stopped = new Set();
let busy = false;

/** The ready-made texts, whose list is short, as packs like the others. */
function textPacks({ part, same, texts }) {
  return texts.map(([urn, title, about, n, version, size, words, english, parts]) => {
    const name = urn.split(':').at(-1), [credit, license, link] = same[n];
    return { name, kind: 'text', lang: urn.includes(':latinLit:') ? 'la' : 'grc', file: `text-${name}.db`, title, about, credit, license, link, version, size, part,
      packed: parts.reduce((n, p) => n + p[0], 0), urn, words, english: !!english,
      parts: parts.map(([packed, sum], k) => ({ name: `${name}-${version}-${String(k + 1).padStart(2, '0')}.bin`, packed, sum })) };
  });
}

/** What there is of a pack here: how much of it has come, and whether it's all there and the newest. */
function state(pack) {
  const have = list('packs.json')[pack.name], coming = list('coming.json')[pack.name], part = coming?.version === pack.version ? coming.done : 0;
  const { name, lang, title, about, credit, license, link, size, packed, kind, urn, words, english } = pack;
  return { name, lang, title, about, credit, license, link, size, packed, kind, urn, words, english, here: !!have, old: !!have && have !== pack.version,
    came: pack.parts.slice(0, part).reduce((n, p) => n + p.packed, 0), coming: queue.includes(pack) };
}

/** Download a file from one of the collections of texts on GitHub, and put it where it's wanted ("coming.xml", or in a folder). */
async function collected({ get, to }) {
  if (!/^https:\/\/raw\.githubusercontent\.com\/(PerseusDL|OpenGreekAndLatin)\//.test(get)) throw new Error('that’s no collection of texts');
  let r;
  try { r = await fetch(get); } catch { throw new Error('It has to be downloaded once, and that needs the internet.'); }
  if (!r.ok) throw new Error(`The collection doesn’t have it any more (${r.status}).`);
  const b = new Uint8Array(await r.arrayBuffer()), [name, folder] = to.split('/').reverse();
  if (!files) return;
  const up = !folder ? files.root : files.find(folder) ?? files.makeFolder(files.root, folder);
  if (up.folder.has(name)) { files.remove(up.folder.get(name)); seen.changed(to); }
  const f = files.make(up, name);
  files.write(f, b, 0);
  files.save(f);
  await files.settle();
}

/** Download a text's translation, if it isn't here. */
async function inEnglish(urn) {
  const its = await answered('translation', { urn, page: 0 });
  if (its.get) await collected(its);
}

/** Tell the page how a download is getting on, or a text that the phone reads by itself. */
const news = (its, more = {}) => postMessage(its.kind === 'read' ? { reading: { urn: its.urn, title: its.title, coming: queue.includes(its), far: 0, ...more } }
  : { pack: { ...state(its), ...more } });

/** A text that nobody has read for the phone, or one of your own: the phone reads it itself. */
async function readHere(its) {
  const { urn, mine } = its, told = more => ({ far = 0 } = {}) => news(its, { far: more + (1 - more) * far });
  news(its, { far: 0.02 });
  if (mine) await answered('read_own', { urn }, told(0));
  else {
    const where = asked('where', { urn });
    await collected(where);
    await answered('read_in', { urn, file: where.to }, told(0.1));
    if (!files) return;
    files.remove(files.find(where.to));
    seen.changed(where.to);
  }
  await files.settle();
  postMessage({ texts: urn });
  if (!mine) inEnglish(urn).catch(() => { /* (there may be none) */ });
}

/** Read your own texts that haven't been read yet: the app was closed before that, or your cards came from a computer. */
function readUnread() {
  for (const t of asked('unread')) if (!queue.some(x => x.urn === t.urn)) queue.push({ kind: 'read', name: t.urn, mine: true, ...t });
  if (queue.length) downloads();
}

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
  itsThere(pack);
}

/** A dictionary, or a list of texts, is here now, or gone. */
function itsThere(pack) {
  if (pack.kind === 'catalogue') { asked('catalogue_came', { lang: pack.lang }); postMessage({ catalogue: pack.lang }); return; }
  postMessage({ here: asked('came', { lang: pack.lang }).here });
  readUnread();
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
    try { await (pack.kind === 'read' ? readHere(pack) : get(pack)); } catch (e) { trouble = e.code === 'ENOSPC' ? 'There’s no room left on the phone.' : e.message; }
    queue.shift();
    stopped.delete(pack.name);
    if (files) { await files.settle(); news(pack, { trouble }); }
  }
  busy = false;
}

// ---------------------------------------------------------------- in step with a computer
/** The phone's own folder for it, as dropbox.js wants it. */
const step = {
  /** What's in a file, or nothing; or only whether it's there. */
  get(path, only = false) {
    const f = files.find(`step/${path}`);
    if (only || !f) return f ? true : null;
    const b = new Uint8Array(f.size);
    files.read(f, b, 0);
    return b;
  },
  put(path, bytes) {
    const names = `step/${path}`.split('/'), name = names.pop();
    let up = files.root;
    for (const n of names) up = up.folder.get(n) ?? files.makeFolder(up, n);
    const f = files.make(up, `${name}.new`);
    files.write(f, bytes, 0);
    files.save(f);
    if (up.folder.has(name)) { files.move(f, up, name); seen.changed(`step/${path}`); } else files.move(f, up, name);
    arrived = true;
  },
  list: folder => [...files.find(`step/${folder}`)?.folder?.keys() ?? []].filter(n => /^[0-9a-f]{64}$/.test(n)),
  /** A file, or a folder with all that's in it. */
  remove(path) {
    const its = files.find(`step/${path}`);
    if (!its) return;
    for (const name of [...its.folder?.keys() ?? []]) step.remove(`${path}/${name}`);
    files.remove(its);
    seen.changed(`step/${path}`);
    arrived = true;
  },
};
let stepping = null, turn = Promise.resolve(), trouble = '', older = false, arrived = false;       // (something came that isn't put together yet)
/** What has to do with the folder is done one after the other. */
const inTurn = fn => { const its = turn.then(fn); turn = its.catch(() => {}); return its; };
const ITS_TURN = ['step_look', 'step_begin', 'step_off', 'step_file', 'step_bring', 'go_back'];

/** Through what it goes by itself: a folder that was chosen, or Dropbox; or nothing. */
const way = () => folder.on ? folder : dropbox.on ? dropbox : null;
const ways = () => ({ dropbox: dropbox.on, can: dropbox.can, lost: dropbox.lost, folder: folder.name, barred: folder.on && !folder.may });
/** Tell the page how it stands. */
const stepNews = (more = {}) => files && postMessage({ step: { ...ways(), trouble, older, ...more } });

/** Bring what the others have written there. */
async function bringStep(mine) {
  for (let tries = 1; tries < 4; tries++) {
    await way().look();
    await way().bring(mine, (n, all) => stepNews({ busy: `Bringing what’s new: ${n} of ${all}…` }));
    await files.settle();
    if (!way()?.missed) break;
    await pause(1000 * tries);
  }
}

/** Cards, marks or texts of somebody's own have come from another device. */
function stepCame(done) { if (done?.changed?.length) { postMessage({ cards: done.changed }); readUnread(); } }

/** Once round: bring what the others have written, put it together with what's here, and send what's new. Asked for again meanwhile,
 * it's the same round. always: also if nothing seems to have changed. back: what to do with older cards (Together.step_round). */
async function keepStep({ always = false, back = '' } = {}) {
  if (back) await stepping?.catch(() => {});            // (that one doesn't know of it)
  return stepping ??= inTurn(async () => {
    const its = asked('step_state');
    if (!its.on) return null;
    let done = null;
    try {
      stepNews({ busy: 'Looking what’s new…' });
      if (way()) await bringStep(its.mine);
      if (arrived || its.changed || always || back || older) {
        stepNews({ busy: 'Putting it together…' });
        arrived = false;
        done = await answered('step_round', { back });
        older = !!done.older;
        arrived ||= !!done.later;
        stepCame(done);
      }
      if (way() && !older) await way().give(its.mine, (n, all) => stepNews({ busy: `Sending what’s new: ${n} of ${all}…` }));
      trouble = '';
      return done ?? {};
    } catch (e) {
      trouble = e.message;
      throw e;
    } finally { if (files) await files.settle(); }
  }).finally(() => { stepping = null; stepNews(); });
}

// ---------------------------------------------------------------- what the page can ask for
const does = {
  async begin({ take }) {
    const t = performance.now();
    await mine(take);
    const root = await navigator.storage.getDirectory();
    const listed = Promise.all(['dictionaries', 'texts'].map(x => fetch(`${x}/all.json`).then(r => r.json()))).then(([its, texts]) => [...its, ...textPacks(texts)]);
    [py, files, packs] = await Promise.all([python(), root.getDirectoryHandle(FOLDER, { create: true }).then(d => Files.open(d)), listed]);
    seen = mount(py.FS, files, '/data');
    dropbox = new Dropbox(await fetch('dropbox.json').then(r => r.json()), { get: () => list('dropbox.json'), set: its => write('dropbox.json', its) }, step);
    folder = new Folder({ get: () => list('folder.json'), set: its => write('folder.json', its) }, step);
    await folder.use(await chosen().catch(() => null));
    const phone = py.runPython("from scriptorium.phone.asked import Phone; Phone('/data')");
    [ask, goOn, said] = [phone.ask, phone.go_on, phone.said];
    const { version, here } = asked('start');
    beside();
    await files.settle();
    if (Object.values(here).some(x => x.length)) readUnread();
    return { version, here, packs: packs.map(state), took: performance.now() - t, step: ways() };
  },
  async ask({ what, its, id }) {
    const now = () => answered(what, its, sofar => postMessage({ id, sofar })), answer = await (ITS_TURN.includes(what) ? inTurn(now) : now());
    if (what === 'step_begin') stepCame(answer);
    if (what === 'step_bring') arrived = true;
    if (what === 'step_off') older = false;
    if (what === 'go_back') readUnread();              // (the cards of a computer can have texts of somebody's own with them)
    return answer;
  },
  /** Read a text by the phone itself: one of the catalogue's, or your own. */
  read({ urn, title, mine = false }) {
    if (queue.some(x => x.urn === urn && x.kind === 'read')) return;
    queue.push({ kind: 'read', name: urn, urn, title, mine });
    news(queue.at(-1));
    downloads();
  },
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
    await files.settle();
    news(pack);
    if (pack.kind !== 'text') itsThere(pack);
    if (pack.kind === 'text') postMessage({ texts: pack.urn, gone: true });
  },
  /** Once round, now. */
  step: its => keepStep(its),
  /** Somebody comes back from Dropbox with a code: what's there is brought at once, so that it can be looked at. */
  async dropbox(its) {
    try {
      await dropbox.connect(its);
      if (asked('step_state').on) await keepStep({ always: true });
      else await inTurn(() => bringStep(''));
      trouble = '';
    } finally { if (files) await files.settle(); stepNews(); }
  },
  /** A folder has been chosen, or the app may use it again, or it's to have none: `its` is what the browser gives for it. */
  async folder({ its }) {
    try {
      await inTurn(async () => { await choose(its); await folder.use(its); if (!its) write('folder.json', {}); });
      if (its) await (asked('step_state').on ? keepStep({ always: true }) : inTurn(() => bringStep('')));
      trouble = '';
    } finally { if (files) await files.settle(); stepNews(); }
  },
  /** Bring what's there, before it's put together the first time. */
  async there() { try { await inTurn(() => bringStep('')); trouble = ''; } finally { stepNews(); } },
  async undropbox() { await inTurn(() => dropbox.disconnect()); trouble = ''; await files.settle(); stepNews(); },
  async room() { return { ...await navigator.storage.estimate(), kept: await navigator.storage.persisted() }; },
};

self.onmessage = async ({ data: { id, does: what, ...its } }) => {
  try { postMessage({ id, ok: await does[what]({ ...its, id }) }); }
  catch (e) { postMessage({ id, no: { name: e.name, message: String(e?.message || e).trim().split('\n').slice(-3).join(' ').slice(-400) } }); }
};
