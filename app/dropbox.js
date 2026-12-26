// Dropbox: the folder that keeps your devices in step, there and on the phone. Every device writes only in its own part of it
// (scriptorium/core/sync.py), so there's nothing to put together here: the others' parts are brought, and the phone's own is sent. Of
// each part the index goes last, as it names what else must be there.
//
// The app may only see a folder of its own in Dropbox, Apps/<its name>. Signing in is Dropbox's own page; what the phone keeps is a
// key to that folder, which it can give back.
const WHERE = { www: 'https://www.dropbox.com', api: 'https://api.dropboxapi.com', content: 'https://content.dropboxapi.com' };
const FOLDER = 'Scriptorium in step', PART = /^([^/]+-[0-9a-f]{8})\/(index\.json|(?:pieces|pictures)\/[0-9a-f]{64})$/, ABOUT = 'About this folder.txt';
const AT_ONCE = 5, MANY = 3, BATCH = 400, TRIES = 5, BLOCK = 4 << 20;   // downloads at once; more files than MANY are sent together, at most BATCH of them
const pause = ms => new Promise(done => setTimeout(done, ms));
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const wrong = (name, message) => Object.assign(new Error(message), { name });
/** JSON for a header, in which there may only be plain letters. */
const plain = its => JSON.stringify(its).replace(/[\u007f-\uffff]/g, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const url64 = b => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** Dropbox's own checksum of a file: of the checksums of its blocks of 4 MB. */
async function hashOf(bytes) {
  const n = Math.ceil(bytes.length / BLOCK), sums = new Uint8Array(32 * n);
  for (let k = 0; k < n; k++) sums.set(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes.slice(k * BLOCK, (k + 1) * BLOCK))), 32 * k);
  return hex(await crypto.subtle.digest('SHA-256', sums));
}

/** Where to sign in, and what has to be known when somebody comes back from there. back: the app's address, to which Dropbox returns
 * with a code; without one it shows the code, to be copied. */
export async function signIn({ key, at = {} }, back = '') {
  const verifier = url64(crypto.getRandomValues(new Uint8Array(48))), state = url64(crypto.getRandomValues(new Uint8Array(12)));
  const challenge = url64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  const its = { client_id: key, response_type: 'code', code_challenge: challenge, code_challenge_method: 'S256', token_access_type: 'offline', ...back && { redirect_uri: back, state } };
  return { address: `${at.www ?? WHERE.www}/oauth2/authorize?${new URLSearchParams(its)}`, verifier, state, back };
}

export class Dropbox {
  /** its: dropbox.json, with the app's key. kept: what the phone keeps of it, { get(), set(what) }. local: the phone's folder,
   * { get(path, onlyWhether), put(path, bytes), list(folder), remove(path) }. */
  constructor(its, kept, local) {
    Object.assign(this, { key: its.key, at: { ...WHERE, ...its.at }, kept, local, token: '', until: 0 });
  }

  get can() { return !!this.key; }
  get on() { return !!this.kept.get().refresh; }
  /** Whether it was, till Dropbox wanted somebody to sign in again. */
  get lost() { return !!this.kept.get().lost; }

  // ---------------------------------------------------------------- signing in
  async tokens(its) {
    let r;
    try { r = await fetch(`${this.at.api}/oauth2/token`, { method: 'POST', body: new URLSearchParams({ client_id: this.key, ...its }) }); }
    catch { throw wrong('Offline', 'Dropbox can’t be reached just now.'); }
    const got = await r.json().catch(() => ({}));
    if (r.status === 400 || r.status === 401) throw wrong('SignedOut', 'Dropbox didn’t accept that. Sign in once more.');
    if (!r.ok) throw wrong('Offline', `Dropbox can’t do that just now (${r.status}).`);
    [this.token, this.until] = [got.access_token, Date.now() + (got.expires_in - 120) * 1000];
    return got;
  }

  /** Somebody has signed in: the code that Dropbox gave them, and what signIn() said. */
  async connect({ code, verifier, back = '' }) {
    const got = await this.tokens({ grant_type: 'authorization_code', code: code.trim(), code_verifier: verifier, ...back && { redirect_uri: back } });
    this.kept.set({ refresh: got.refresh_token });
  }

  /** Give the key back, and forget it. */
  async disconnect() {
    try { await this.ask('auth/token/revoke', null); } catch { /* (it can be taken back in Dropbox's settings too) */ }
    this.kept.set({});
    [this.token, this.until] = ['', 0];
  }

  // ---------------------------------------------------------------- asking
  async ask(what, arg, body, raw = false) {
    for (let tries = 1; ; tries++) {
      if (Date.now() > this.until) await this.again();
      const headers = { Authorization: `Bearer ${this.token}` }, to = body !== undefined || raw ? this.at.content : this.at.api;
      if (body !== undefined) Object.assign(headers, { 'Dropbox-API-Arg': plain(arg), 'Content-Type': 'application/octet-stream' });
      else if (raw) headers['Dropbox-API-Arg'] = plain(arg);
      else if (arg !== null) headers['Content-Type'] = 'application/json';
      let r;
      try { r = await fetch(`${to}/2/${what}`, { method: 'POST', headers, body: body ?? (raw || arg === null ? undefined : JSON.stringify(arg)) }); }
      catch { throw wrong('Offline', 'Dropbox can’t be reached just now.'); }
      if (r.ok) {
        try { return raw ? new Uint8Array(await r.arrayBuffer()) : await r.json(); } catch { throw wrong('Offline', 'The connection to Dropbox was lost.'); }
      }
      const said = await r.text(), summary = (() => { try { return JSON.parse(said).error_summary ?? ''; } catch { return ''; } })();
      if (r.status === 401 && tries < 3) { this.until = 0; continue; }
      if ((r.status === 429 || r.status >= 500) && tries < TRIES) { await pause(Math.min(60, +(r.headers.get('Retry-After') ?? 2 ** tries)) * 1000 + 100); continue; }
      if (summary.includes('insufficient_space')) throw wrong('Full', 'Your Dropbox is full.');
      throw Object.assign(wrong(r.status === 409 ? 'Refused' : 'Offline', `Dropbox says: ${summary || r.status}`), { summary });
    }
  }

  async again() {
    const { refresh } = this.kept.get();
    if (!refresh) throw wrong('SignedOut', 'You’re not signed in to Dropbox.');
    try { await this.tokens({ grant_type: 'refresh_token', refresh_token: refresh }); }
    catch (e) { if (e.name === 'SignedOut') this.kept.set({ lost: true }); throw e; }
  }

  // ---------------------------------------------------------------- what's there
  /** Bring up to date what's known of the folder: { path: its checksum }, by paths in small letters, with their real names beside. */
  async look() {
    const had = this.kept.get(), known = new Map(Object.entries(had.known ?? {}));
    let its, { cursor } = had;
    const whole = () => { known.clear(); return this.ask('files/list_folder', { path: '', recursive: true, limit: 2000 }); };
    if (cursor) {
      try { its = await this.ask('files/list_folder/continue', { cursor }); }
      catch (e) { if (e.name !== 'Refused') throw e; }         // (it's too old)
    }
    its ??= await whole();
    for (;;) {
      for (const x of its.entries) {
        if (x['.tag'] === 'file') known.set(x.path_lower, [x.content_hash, x.path_display]);
        else if (x['.tag'] === 'deleted') for (const path of [...known.keys()]) if (path === x.path_lower || path.startsWith(`${x.path_lower}/`)) known.delete(path);
      }
      cursor = its.cursor;
      if (!its.has_more) break;
      its = await this.ask('files/list_folder/continue', { cursor });
    }
    this.known = known;
    this.kept.set({ ...had, cursor, known: Object.fromEntries(known) });
    // (it's where the computer has made it: in the app's folder, or in one in that; the first of them, if there are more)
    const at = path => path.toLowerCase().indexOf(`/${FOLDER.toLowerCase()}/`);
    const roots = [...known.values()].map(([, path]) => path).filter(path => at(path) >= 0).map(path => path.slice(0, at(path) + FOLDER.length + 1));
    this.root = roots.sort((a, b) => a.length - b.length || (a < b ? -1 : 1))[0] ?? `/${FOLDER}`;
  }

  /** The parts there are, by their folders' names in small letters: { whose: that name, files: { "pieces/3f…": [its checksum, its
   * path] } }. */
  parts() {
    const out = {}, start = `${this.root.toLowerCase()}/`;
    for (const [path, [hash, shown]] of this.known) {
      const m = path.startsWith(start) && PART.exec(shown.slice(start.length));
      if (m) (out[m[1].toLowerCase()] ??= { whose: m[1], files: {} }).files[m[2]] = [hash, shown];
    }
    return out;
  }

  // ---------------------------------------------------------------- bringing and sending
  /** A file, if it's what the list said. */
  async fetched([hash, path]) {
    const its = await this.ask('files/download', { path }, undefined, true);
    if (await hashOf(its) !== hash) throw wrong('Refused', 'It’s just being changed.');
    return its;
  }

  /** Bring what the other devices have written since, and take away here what isn't there any more. Whether there was anything.
   * `missed` says that something was changed there meanwhile, so that it's worth looking again. */
  async bring(mine, tell = () => {}) {
    const parts = this.parts(), todo = [], had = this.kept.get().brought ?? [];
    let came = false, done = 0;
    this.missed = false;
    for (const whose of had) if (!parts[whose.toLowerCase()]) { this.local.remove(`${FOLDER}/${whose}`); came = true; }
    for (const { whose, files: its } of Object.values(parts)) {
      if (whose.toLowerCase() === mine.toLowerCase() || !its['index.json']) continue;
      const here = `${FOLDER}/${whose}`, have = this.local.get(`${here}/index.json`), same = !!have && await hashOf(have) === its['index.json'][0];
      try {
        const index = same ? have : await this.fetched(its['index.json']);
        let pieces;
        try { pieces = Object.values(JSON.parse(new TextDecoder().decode(index)).pieces).map(x => `pieces/${x}`); } catch { continue; }     // (it isn't one)
        const all = [...pieces, ...Object.keys(its).filter(x => x.startsWith('pictures/'))], wants = all.filter(x => its[x] && !this.local.get(`${here}/${x}`, true));
        if (!same || wants.length) todo.push({ here, its, index, all, wants });
      } catch (e) { if (e.name !== 'Refused') throw e; this.missed = true; }
    }
    const n = todo.reduce((k, x) => k + x.wants.length, 0);
    for (const { here, its, index, all, wants } of todo) {
      const left = [...wants];
      try {
        await Promise.all(Array.from({ length: AT_ONCE }, async () => {
          for (let x; (x = left.pop());) { this.local.put(`${here}/${x}`, await this.fetched(its[x])); tell(++done, n); }
        }));
      } catch (e) { if (e.name !== 'Refused') throw e; this.missed = true; continue; }
      this.local.put(`${here}/index.json`, index);
      for (const sub of ['pieces', 'pictures']) for (const x of this.local.list(`${here}/${sub}`)) if (!all.includes(`${sub}/${x}`)) this.local.remove(`${here}/${sub}/${x}`);
      came = true;
    }
    this.kept.set({ ...this.kept.get(), brought: Object.values(parts).map(x => x.whose).filter(x => x.toLowerCase() !== mine.toLowerCase()) });
    return came;
  }

  /** Send what's new of the phone's own part, and take away what it doesn't use any more. Whether there was anything. */
  async give(mine, tell = () => {}) {
    const its = this.parts()[mine.toLowerCase()]?.files ?? {};
    const here = ['pieces', 'pictures'].flatMap(sub => this.local.list(`${FOLDER}/${mine}/${sub}`).map(name => `${sub}/${name}`));
    const index = this.local.get(`${FOLDER}/${mine}/index.json`), news = here.filter(x => !its[x]), at = `${this.root}/${mine}`;
    if (!index) return false;
    const commit = path => ({ path: `${at}/${path}`, mode: 'overwrite', mute: true });
    if (!this.known.has(`${this.root}/${ABOUT}`.toLowerCase()) && !Object.keys(this.parts()).length) {
      const about = this.local.get(`${FOLDER}/${ABOUT}`);
      if (about) await this.ask('files/upload', { ...commit(''), path: `${this.root}/${ABOUT}` }, about);
    }
    if (news.length > MANY) {                          // (many small ones one by one would be slow, and Dropbox wants no two at a time)
      let done = 0;
      for (let k = 0; k < news.length; k += BATCH) {
        const some = news.slice(k, k + BATCH), entries = [], left = [...some];
        await Promise.all(Array.from({ length: AT_ONCE }, async () => {
          for (let x; (x = left.pop());) {
            const bytes = this.local.get(`${FOLDER}/${mine}/${x}`), { session_id } = await this.ask('files/upload_session/start', { close: true }, bytes);
            entries.push({ cursor: { session_id, offset: bytes.length }, commit: commit(x) });
            tell(++done, news.length);
          }
        }));
        const said = await this.ask('files/upload_session/finish_batch_v2', { entries });
        const failed = said.entries.find(x => x['.tag'] !== 'success');
        if (failed) throw wrong(JSON.stringify(failed).includes('insufficient_space') ? 'Full' : 'Offline', JSON.stringify(failed).includes('insufficient_space') ? 'Your Dropbox is full.' : 'Dropbox didn’t take everything. It’s tried again later.');
      }
    } else for (const x of news) await this.ask('files/upload', commit(x), this.local.get(`${FOLDER}/${mine}/${x}`));
    const same = its['index.json']?.[0] === await hashOf(index);
    if (!same) await this.ask('files/upload', commit('index.json'), index);
    const old = Object.keys(its).filter(x => x !== 'index.json' && !here.includes(x));
    if (old.length) await this.ask('files/delete_batch', { entries: old.map(x => ({ path: its[x][1] })) });
    return news.length > 0 || !same;
  }
}
