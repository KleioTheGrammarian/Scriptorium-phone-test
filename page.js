// The test: asks the worker (worker.js) for one thing after another, shows how long each took, and writes the result.
const $ = id => document.getElementById(id), sleep = ms => new Promise(r => setTimeout(r, ms));
const kept = { get(k, or) { try { return JSON.parse(localStorage.getItem('test.' + k)) ?? or; } catch { return or; } },
  set(k, v) { try { v === null ? localStorage.removeItem('test.' + k) : localStorage.setItem('test.' + k, JSON.stringify(v)); } catch { /* it isn't kept, then */ } } };
const app = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const iphone = /iPhone|iPad/.test(navigator.userAgent) || /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1, android = /Android/.test(navigator.userAgent);
const secs = ms => ms < 10 ? `${ms.toFixed(1)} ms` : ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`, day = t => new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const middle = list => [...list].sort((a, b) => a - b)[list.length >> 1];

// ---- the worker
const worker = new Worker('worker.js', { type: 'module' }), waiting = new Map();
let last = 0;
worker.onmessage = ({ data: { id, ok, no, at } }) => {
  const its = waiting.get(id);
  if (at !== undefined) return its?.told?.(at);
  waiting.delete(id);
  no === undefined ? its?.yes(ok) : its?.no(new Error(no));
};
worker.onerror = e => { for (const its of waiting.values()) its.no(new Error(e.message || "The page's second program didn't start.")); waiting.clear(); };
const ask = (what, more = {}, told) => new Promise((yes, no) => { waiting.set(++last, { yes, no, told }); worker.postMessage({ id: last, ask: what, ...more }); });

// ---- what's shown
const say = (text, how = '') => { $('said').hidden = !text; $('said').textContent = text; $('said').className = how; };
const rows = {};
function row(key, name) {
  const li = document.createElement('li'), b = document.createElement('b'), t = document.createElement('span'), w = document.createElement('span');
  b.textContent = name; t.className = 't'; w.className = 'w'; li.append(b, t, w); $('steps').append(li);
  rows[key] = (how, time, about = '') => { li.className = how; t.textContent = time; w.textContent = about; li.querySelector('.bar')?.remove(); };
  rows[key].bar = at => { let bar = li.querySelector('.bar'); if (!bar) { bar = document.createElement('div'); bar.className = 'bar'; bar.append(document.createElement('i')); li.append(bar); } bar.firstChild.style.width = `${at * 100}%`; };
}
const STEPS = [['start', 'Start Python and Scriptorium'], ['store', 'The dictionary and the text'], ['open', 'Open the Iliad'], ['lookup', 'Look up 150 words in LSJ'], ['scan', 'Scan a page of verse'],
  ['search', 'Find μῆνις in the whole Iliad'], ['cards', 'Make cards and answer them'], ['odycy', 'OdyCy reads 1,792 words']];

const got = { problems: [], before: [] };
function result() {
  const r = got, s = navigator.storage, lines = [`Scriptorium phone test, ${day(Date.now())}`, navigator.userAgent,
    `${app ? 'opened as an app' : 'opened in the browser'}, screen ${screen.width}x${screen.height}, ${navigator.hardwareConcurrency ?? '?'} cores, ${navigator.deviceMemory ? navigator.deviceMemory + ' GB of memory or more' : 'memory not told'}`];
  if (r.room) lines.push(`storage: ${r.room}, kept for good: ${r.persisted ? 'yes' : 'no'}`);
  if (r.start) lines.push(`start: ${secs(r.start.all)} (Python ${secs(r.start.python)}), ${r.first ? 'the first time, with the download' : 'not the first time'}${r.offline ? ', offline' : ''}`);
  if (r.starts?.length > 1) lines.push(`all starts: ${r.starts.map(secs).join(', ')}`);
  if (r.store) lines.push(r.store.bytes ? `download: ${(r.store.bytes / 1e6).toFixed(0)} MB stored in ${secs(r.store.took)}` : `data: still there, opened in ${secs(r.store.took)}`);
  if (r.store?.visits.length) lines.push(`the data has been here since ${day(r.store.visits[0] * 1000)} (${r.store.visits.length} earlier ${r.store.visits.length === 1 ? 'visit' : 'visits'})`);
  for (const [k, name] of STEPS.slice(2)) if (r[k]) lines.push(`${name}: ${r[k].line}${r[k].right ? '' : '  WRONG ANSWER'}`);
  if (r.memory) lines.push(`memory used by Python: ${r.memory} MB`);
  if (r.taps?.length) lines.push(`taps on words: ${r.taps.length}, usually ${secs(middle(r.taps))}, slowest ${secs(Math.max(...r.taps))}`);
  if (r.long) lines.push(r.long);
  for (const p of r.before) lines.push('BEFORE: ' + p);
  for (const p of r.problems) lines.push('PROBLEM: ' + p);
  $('text').textContent = lines.join('\n'); $('out').hidden = !(r.start || r.problems.length || r.before.length);
}

function wrong(e, where) {
  const s = String(e?.message || e);
  const why = /NoModificationAllowed|InvalidState|Access Handle|another open/i.test(s) ? 'The test is open in another tab or window. Close that one, then load this page again.'
    : /getDirectory|SecurityError|insecure|private/i.test(s) ? "This browser gives the page no storage of its own. If this is a private window, open the page in a normal one."
      : /fetch|import|network|load failed/i.test(s) ? "Something couldn't be downloaded. Check the connection and load the page again."
        : /quota|space/i.test(s) ? "There isn't enough free storage on this phone." : 'Something went wrong. Copy the result below and send it to me.';
  got.problems.push(`${where}: ${s}`); say(why, 'bad'); result();
}

// ---- the test
async function test() {
  $('go').disabled = true; $('go').textContent = 'Testing…'; say('');
  let now = 'start';
  const on = key => { now = key; kept.set('doing', key); rows[key]('on', 'working…'); };
  try {
    const right = await (await fetch('data/right.json')).json(), files = await (await fetch('data/files.json')).json();
    on('start');
    got.offline = !navigator.onLine; got.starts = kept.get('starts', []); got.first = !got.starts.length;
    got.start = await ask('start');
    if (!got.first || got.start.all < 60000) got.starts.push(Math.round(got.start.all));
    kept.set('starts', got.starts.slice(-12));
    rows.start(got.first || got.start.all < 5000 ? 'ok' : 'slow', secs(got.start.all), got.first ? 'With the download. Later starts are what counts: under 5 seconds is good.' : 'Under 5 seconds is good.');

    on('store');
    got.persisted = await navigator.storage?.persist?.().catch(() => false);
    got.store = await ask('store', { files, now: Date.now() / 1000 }, at => rows.store.bar(at));
    const e = await navigator.storage?.estimate?.().catch(() => null);
    if (e?.quota) got.room = `${(e.usage / 1e6).toFixed(0)} MB used of ${(e.quota / 1e9).toFixed(0)} GB allowed`;
    const since = got.store.visits[0];
    rows.store('ok', secs(got.store.took), got.store.bytes ? `${(got.store.bytes / 1e6).toFixed(0)} MB downloaded, unpacked and stored.` + (since ? ' Some of it was missing!' : '') : `Still here from ${day(since * 1000)}.`);
    if (since && got.store.bytes) got.problems.push('data that was here before had to be downloaded again');
    if (!since && got.starts.length > 1) got.problems.push('the page was used before, but its data is gone');
    got.memory = await ask('ready');

    for (const key of ['open', 'lookup', 'scan', 'search', 'cards']) {
      on(key);
      const r = await ask('step', { name: key }), ok = JSON.stringify(r.answer) === JSON.stringify(right[key]);
      const each = r.each && { usual: middle(r.each), slowest: Math.max(...r.each) };
      const line = key === 'lookup' ? `usually ${secs(each.usual)} a word, slowest ${secs(each.slowest)}` : secs(r.took), fast = key === 'lookup' ? each.usual < 200 : r.took < { open: 3000, scan: 500, search: 6000, cards: 15000 }[key];
      got[key] = { line, right: ok }; got.memory = r.memory;
      const about = { open: '15,683 lines.', lookup: `Under 200 ms is good. The slowest took ${secs(each?.slowest ?? 0)}.`, scan: '45 lines.', search: '12 places.', cards: '60 cards, some answers, and how much of the Iliad they cover.' }[key];
      rows[key](!ok ? 'no' : fast ? 'ok' : 'slow', key === 'lookup' ? `${secs(each.usual)} each` : line, ok ? about : "The answer isn't the one the computer gives.");
      if (!ok) got.problems.push(`${key} gave ${JSON.stringify(r.answer)} and not ${JSON.stringify(right[key])}`);
      result(); await sleep(30);
    }
    on('odycy');
    const o = await ask('odycy'), ok = JSON.stringify(o.answer) === JSON.stringify(right.odycy);
    got.odycy = { line: `${Math.round(o.speed)} words a second`, right: ok }; got.memory = o.memory;
    rows.odycy(!ok ? 'no' : o.speed > 100 ? 'ok' : 'slow', `${Math.round(o.speed)} a second`, ok ? 'The same answers as on the computer. A page is about 300 words.' : "The answers aren't the ones the computer gives.");
    if (!ok) got.problems.push(`odycy gave ${JSON.stringify(o.answer)}`);
    kept.set('doing', null);
    const slow = [...document.querySelectorAll('#steps .slow')].length;
    say(got.problems.length ? 'Finished, but not everything went well. The result below says what.' : slow ? 'Everything works here. What is orange was slower than I hoped.' : 'Everything works here, and fast enough.', got.problems.length ? 'bad' : 'good');
    $('go').hidden = true; await lines(); $('long').hidden = false;
  } catch (e) { rows[now]('no', 'failed', String(e.message || e)); kept.set('doing', null); wrong(e, now); $('go').textContent = 'Load the page again to retry'; }
  result();
}

// ---- a page to read
async function lines() {
  const page = await ask('page', { n: 0 });
  for (const [cite, text, words] of page.slice(0, 16)) {
    const p = document.createElement('p'), no = document.createElement('small'); no.textContent = cite.split('.').pop(); p.append(no);
    let at = 0;
    for (const [s, e, lemma] of words) { p.append(text.slice(at, s)); const w = document.createElement('span'); w.textContent = text.slice(s, e); w.dataset.lemma = lemma; p.append(w); at = e; }
    p.append(text.slice(at)); $('lines').append(p);
  }
  $('read').hidden = false;
}
$('lines').onclick = async e => {
  const w = e.target.closest('span'); if (!w) return;
  document.querySelector('#lines .on')?.classList.remove('on'); w.classList.add('on');
  const t = performance.now(), { text } = await ask('entry', { word: w.dataset.lemma });
  $('word').textContent = w.dataset.lemma; $('entry').textContent = text || 'LSJ has no entry under this headword.'; $('sheet').hidden = false; $('sheet').scrollTop = 0;
  (got.taps ??= []).push(performance.now() - t); result();
};
$('shut').onclick = () => { $('sheet').hidden = true; };

// ---- the longer test
let going = false;
async function longer(minutes) {
  going = true; $('ten').hidden = $('hour').hidden = true; $('stop').hidden = false;
  const awake = async () => { try { await navigator.wakeLock?.request('screen'); } catch { /* the screen may go dark, then */ } };
  await awake(); const again = () => document.visibilityState === 'visible' && going && awake(); document.addEventListener('visibilitychange', again);
  const from = Date.now(), times = []; let mb = 0, n = 0;
  try {
    while (going && Date.now() - from < minutes * 60000) {
      const t = performance.now();
      await ask('step', { name: 'open' }); await ask('step', { name: 'lookup' }); mb = (await ask('step', { name: 'scan', page: n % 300 })).memory;
      if (n % 3 === 0) await ask('step', { name: 'cards' });
      else mb = Math.max(mb, (await ask('odycy')).memory);
      times.push(performance.now() - t); n++;
      const passed = (Date.now() - from) / 60000;
      kept.set('long', { rounds: n, minutes: passed, mb });
      $('longer').textContent = `Round ${n}, ${passed.toFixed(1)} minutes, ${mb} MB. This round took ${secs(times.at(-1))}.`;
      await sleep(20);
    }
    const some = Math.max(1, Math.ceil(n / 5));
    got.long = `longer test: ${n} rounds in ${((Date.now() - from) / 60000).toFixed(1)} minutes, no crash, ${mb} MB at the end; a round took ${secs(middle(times.slice(0, some)))} at first and ${secs(middle(times.slice(-some)))} at the end`;
    $('longer').textContent = 'Done. It ran through without a crash.';
  } catch (e) { got.problems.push(`longer test, round ${n + 1}: ${e.message}`); $('longer').textContent = 'It stopped with an error. The result below says which.'; }
  kept.set('long', null); going = false; document.removeEventListener('visibilitychange', again); $('stop').hidden = true; $('ten').hidden = $('hour').hidden = false; result();
}
$('ten').onclick = () => longer(10); $('hour').onclick = () => longer(60); $('stop').onclick = () => { going = false; };

// ---- the result
$('copy').onclick = async () => {
  try { await navigator.clipboard.writeText($('text').textContent); $('copy').textContent = 'Copied'; }
  catch { getSelection().selectAllChildren($('text')); $('copy').textContent = 'Hold the text to copy it'; }
  setTimeout(() => { $('copy').textContent = 'Copy the result'; }, 2500);
};
if (navigator.share) { $('share').hidden = false; $('share').onclick = () => navigator.share({ text: $('text').textContent }).catch(() => {}); }

// ---- what to do on this phone
const add = iphone ? 'Tap Share, then Add to Home Screen, and open the test from its new icon. Run it there too: iPhones keep that data apart, so it downloads once more.'
  : android ? "In Chrome's menu, tap Add to Home screen, then Install. Open the test from its new icon."
    : 'Install the page as an app: in Safari with File, Add to Dock; in Chrome with the button in the address bar.';
for (const x of ['Start the test above, and copy the result.', 'Close the page, open it again and start the test once more. The second start is the one that counts.', add,
  'Turn on airplane mode, open it from the icon and start the test. It should work as before.', 'Run the longer test, at least for 10 minutes.', 'Open it again after a week. It says whether the data is still there.']) {
  const li = document.createElement('li'); li.textContent = x; $('todo').append(li);
}

// ---- begin
for (const [key, name] of STEPS) row(key, name);
const missing = [['WebAssembly' in self, 'WebAssembly'], ['DecompressionStream' in self, 'unpacking of files'], [navigator.storage?.getDirectory, 'storage of its own (this needs a secure address, https)']].filter(([has]) => !has).map(([, name]) => name);
const doing = kept.get('doing', null), long = kept.get('long', null);
if (doing) { got.before.push(`last time the page was closed or crashed during: ${STEPS.find(([k]) => k === doing)?.[1] ?? doing}`); kept.set('doing', null); }
if (long) { got.before.push(`last time the longer test was cut off after ${long.rounds} rounds, ${long.minutes.toFixed(1)} minutes, at ${long.mb} MB`); kept.set('long', null); }
if (missing.length) { say(`This browser is too old for the test, or the address isn't secure. It lacks: ${missing.join(', ')}.`, 'bad'); got.problems.push('missing: ' + missing.join(', ')); $('go').textContent = "It can't run here"; }
else {
  if (doing || long) say('Last time the page was cut off. If you closed it yourself, all is well. Otherwise the phone stopped it, and the result says where.', 'bad');
  $('go').disabled = false; $('go').textContent = kept.get('starts', []).length ? 'Start the test again' : 'Start the test (65 MB, best on Wi-Fi)';
}
$('go').onclick = test; result();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(e => { got.problems.push(`it can't be used offline here: ${e.message}`); result(); });
