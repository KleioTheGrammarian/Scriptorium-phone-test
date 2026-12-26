// The worker with Python (worker.js), as the pages see it.
const waiting = new Map(), listeners = new Set();       // (waiting: by its number, who's told when it's done, when it isn't, and what there is so far)
let worker, count = 0;

/** Be told what the worker says by itself: { pack }, { here } or { elsewhere }. */
export function listen(fn) { listeners.add(fn); }

/** Have the worker do something: send('get', { name: 'lsj' }). */
export function send(does, its = {}, told = null) {
  return new Promise((done, no) => { waiting.set(++count, [done, no, told]); worker.postMessage({ id: count, does, ...its }); });
}

/** Start it. `take`: even if another window has the files. */
export function begin(take = false) {
  worker?.terminate();
  waiting.clear();
  worker = new Worker('worker.js', { type: 'module' });
  worker.onmessage = ({ data }) => {
    if (data.id === undefined) { for (const fn of listeners) fn(data); return; }
    const [done, no, told] = waiting.get(data.id) ?? [];
    if (data.sofar !== undefined) { told?.(data.sofar); return; }
    waiting.delete(data.id);
    if (data.no) no?.(Object.assign(new Error(data.no.message), { name: data.no.name })); else done?.(data.ok);
  };
  worker.onerror = e => { for (const [, no] of waiting.values()) no(new Error(e.message || 'The app couldn’t start here.')); waiting.clear(); };
  return send('begin', { take });
}

const known = new Map();                               // the last answers, so that going back takes no time

/** Ask the core something (scriptorium/phone/asked.py). `keep`: it'd say the same another time. */
export async function ask(what, its = {}, keep = false) {
  const key = keep && JSON.stringify([what, its]);
  if (key && known.has(key)) return known.get(key);
  const answer = await send('ask', { what, its });
  if (key) { known.set(key, answer); if (known.size > 60) known.delete(known.keys().next().value); }
  return answer;
}

/** Ask something that takes a while. told: called with what's been found so far. */
export const asking = (what, its, told) => send('ask', { what, its }, told);

/** The dictionaries aren't what they were. */
export function forget() { known.clear(); }
