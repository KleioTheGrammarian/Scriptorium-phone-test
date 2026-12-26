// The folder that keeps your devices in step, wherever it is: Dropbox (dropbox.js), or a folder on the phone (folder.js). Every device
// writes only in its own part of it (scriptorium/core/sync.py), so there's nothing to put together here: the others' parts are brought,
// and the phone's own is sent. Of each part the index goes last, as it names what else must be there.
export const FOLDER = 'Scriptorium in step', ABOUT = 'About this folder.txt';
const AT_ONCE = 5;                                     // files at once
export const wrong = (name, message) => Object.assign(new Error(message), { name });

/** What each place says of itself:
 * parts()              the parts there are, by their folders' names in small letters: { whose: that name, files: { "pieces/3f…": a file } }
 * fetched(file)        what's in it; a Refused if it's just being changed, or not all there yet
 * unchanged(file, its) whether it's still the same as these bytes
 * send(at, names, read, tell)   put files into a part: their names, and what's in each
 * drop(at, files)      take files out of it */
export class Shared {
  /** kept: what the phone keeps of it, { get(), set(what) }. local: the phone's folder, { get(path, onlyWhether), put(path, bytes),
   * list(folder), remove(path) }. */
  constructor(kept, local) { Object.assign(this, { kept, local, missed: false }); }

  /** Bring what the other devices have written since, and take away here what isn't there any more. Whether there was anything.
   * `missed` says that something was changed there meanwhile, so that it's worth looking again. */
  async bring(mine, tell = () => {}) {
    const parts = this.parts(), todo = [], had = this.kept.get().brought ?? [];
    let came = false, done = 0;
    this.missed = false;
    for (const whose of had) if (!parts[whose.toLowerCase()]) { this.local.remove(`${FOLDER}/${whose}`); came = true; }
    for (const { whose, files: its } of Object.values(parts)) {
      if (whose.toLowerCase() === mine.toLowerCase() || !its['index.json']) continue;
      const here = `${FOLDER}/${whose}`, have = this.local.get(`${here}/index.json`), same = !!have && await this.unchanged(its['index.json'], have);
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
    const its = this.parts()[mine.toLowerCase()]?.files ?? {}, read = name => this.local.get(`${FOLDER}/${mine}/${name}`);
    const here = ['pieces', 'pictures'].flatMap(sub => this.local.list(`${FOLDER}/${mine}/${sub}`).map(name => `${sub}/${name}`));
    const index = read('index.json'), news = here.filter(x => !its[x]);
    if (!index) return false;
    const about = !Object.keys(this.parts()).length && this.local.get(`${FOLDER}/${ABOUT}`);
    if (about) await this.send('', [ABOUT], () => about);
    if (news.length) await this.send(mine, news, read, tell);
    const same = !!its['index.json'] && await this.unchanged(its['index.json'], index);
    if (!same) await this.send(mine, ['index.json'], read);
    const old = Object.keys(its).filter(x => x !== 'index.json' && !here.includes(x));
    if (old.length) await this.drop(mine, old.map(x => its[x]));
    return news.length > 0 || !same;
  }
}
