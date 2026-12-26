// The phone and a computer in step: joining them the first time, how it stands, and by which way: Dropbox, a folder, or a file.
import { app } from './app.js';
import { doing } from './cards.js';
import { signIn } from './dropbox.js';
import { chosen, mayUse } from './folder.js';
import { packOf } from './library.js';
import { coming, get, sure } from './packs.js';
import { el, fill, kept, langOf, size } from './parts.js';
import { ask, send } from './python.js';

const COUNTS = { cards: 'Cards', answers: 'Answers', notes: 'Highlights', quotes: 'Quotes', cutouts: 'Cutouts', texts: 'Texts of your own' };
const KINDS = { cards: 'Card', notes: 'Note on a text', written: 'Written in Production', translations: 'Your translation',
  pages: 'Manuscript page you typed', cutouts: 'Cutout’s name', own: 'Text of your own' };
const CAME = 'came.zip';
const n = (x, one) => `${x.toLocaleString('en')} ${one}${x === 1 ? '' : 's'}`;
const names = its => its.length > 1 ? `${its.slice(0, -1).join(', ')} and ${its.at(-1)}` : its[0] ?? '';
const when = t => new Date(t * 1000).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
let about;                                             // dropbox.json: the app's key there, and what its folder is called

// ---------------------------------------------------------------- signing in to Dropbox
/** Somebody comes back from there: with a code in the address, or because they'd rather not. Whether that's so. */
export async function cameBack() {
  const its = new URLSearchParams(location.search), was = kept.get('dropbox', null);
  if (!its.has('state')) return false;
  history.replaceState(history.state, '', location.pathname);
  if (its.get('state') !== was?.state) return false;
  app.go({ at: 'together', tab: 'more' });
  if (its.has('code')) await connect(its.get('code'));
  return true;
}

async function connect(code) {
  try {
    await send('dropbox', { code, ...kept.get('dropbox', {}) });
    kept.set('dropbox', null);
  } catch (e) { app.step = { ...app.step, busy: '', trouble: e.message }; }
  app.again();
}

/** Dropbox's own page to sign in on. It comes back to the app, or shows a code to be copied. (The address is the app's without its
 * last slash, as it's written down at Dropbox, which wants it the same to the letter. The site adds the slash.) */
async function toDropbox(code) {
  const { address, ...how } = await signIn(about, code ? '' : new URL('./', location.href).href.replace(/\/$/, ''));
  kept.set('dropbox', how);
  if (!code || !window.open(address, '_blank', 'noopener')) location.href = address;
}

// ---------------------------------------------------------------- the page
export function together() {
  const body = el('div.step'), busy = el('div', { role: 'status' });
  let its = null, look = null, given = null, said = '', looking = false, drawn = false;

  const again = async () => {
    if (!app.ready) { fill(body, el('p.small', {}, 'One moment…')); return; }
    if (looking) return;
    looking = true;
    try {
      about ??= await fetch('dropbox.json').then(r => r.json());
      its = await ask('step_state');
      look = !its.on && (auto() || look) && !app.step.busy ? await ask('step_look') : null;
      draw();
      if (!drawn) app.settled();
      drawn = true;
    } catch (e) { fill(body, app.trouble(e)); }
    looking = false;
  };
  /** Whether it goes by itself: through Dropbox, or a folder. */
  const auto = () => app.step.dropbox || app.step.folder;
  const working = () => fill(busy, app.step.busy ? el('p.note', {}, app.step.busy) : app.step.barred ? el('div', {}, el('p.note.wrong', {}, `The app has to be allowed to use the folder “${app.step.folder}” again.`), el('button.primary', { onclick: e => act(e.currentTarget, allow) }, 'Allow it')) : (app.step.trouble || app.step.lost) && el('p.note.wrong', {}, app.step.trouble || 'Dropbox wants you to sign in again.'));

  /** Do something that takes a while, and show how it stands then. */
  const act = (button, fn) => doing(button, async () => { said = ''; try { await fn(); } finally { await again(); } });
  /** Once round. What's wrong with it is said at the top. */
  const round = more => send('step', { always: true, ...more }).catch(() => {});

  // -------------------------------------------------------------- in a file
  async function open(e) {
    const blob = e.target.files[0];
    e.target.value = '';
    if (!blob) return;
    said = '';
    try {
      await send('take', { name: CAME, blob });
      const from = names((await ask('step_bring')).map(c => c.name));
      if (its.on) { await round(); said = `What’s on ${from} is here now. To have there what’s here, make a file and open it there.`; } else look = true;
    } catch (x) { said = x.message.replace(/^.*NotOne: /, ''); }
    await again();
  }

  /** Make a file. A phone lets it go only when somebody has just tapped, so it's offered. */
  async function make() {
    const { name, path } = await ask('step_file');
    if (!path) throw new Error('something else is just being done. Try again in a moment.');
    const file = new File([await send('file', { path })], name, { type: 'application/zip' });
    given = el('div', {}, el('p.note', {}, `${name}, ${size(file.size)}`), el('div.row', {},
      navigator.canShare?.({ files: [file] }) && el('button.primary', { onclick: () => navigator.share({ files: [file] }).catch(() => {}) }, 'Send it'),
      el('a.button.primary', { href: URL.createObjectURL(file), download: name }, 'Save the file')),
    el('p.small', {}, 'On your computer: Settings → Two computers → Open a file from your phone. If there’s no such button yet, as in 2.0.0, choose a folder there and unpack the file in it.'));
  }

  const files = joins => el('section', {}, el('h2', {}, 'With a file'), el('p.small', {}, 'By hand, without any account: take one over, open it there, and bring one back.'),
    el('div.row', {}, !joins && el('button', { onclick: e => act(e.currentTarget, make) }, 'Make a file for your computer'),
      el('label.button', {}, 'Open one from there', el('input.hidden', { type: 'file', accept: '.zip,application/zip', onchange: open }))), given);

  // -------------------------------------------------------------- through Dropbox
  function dropbox() {
    const code = el('input', { type: 'text', 'aria-label': 'The code from Dropbox', placeholder: 'The code from Dropbox', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' });
    return el('section', {}, el('h2', {}, 'Through Dropbox'), el('p.small', {}, 'By itself, whenever there’s internet. The app sees only a folder of its own there. A free account will do.'),
      el('button.primary', { onclick: e => doing(e.currentTarget, () => toDropbox(false)) }, 'Connect Dropbox'),
      el('details.more', {}, el('summary', {}, 'Doesn’t it come back to the app?'), el('p.small', {}, 'Then sign in from here, and copy the code that Dropbox shows you:'),
        el('div.row', {}, el('button', { onclick: e => doing(e.currentTarget, () => toDropbox(true)) }, 'Get a code')),
        el('div.row', {}, code, el('button', { onclick: e => code.value.trim() && doing(e.currentTarget, () => connect(code.value)) }, 'Use it'))));
  }
  const where = () => el('p.note', {}, 'On your computer: Settings → Two computers → Choose the folder. Take ', app.step.folder ? 'the one that’s kept the same as this one.' : [el('b', {}, `Dropbox → Apps → ${about.name}`), '.']);
  const disconnect = kind => el(`button${kind}`, { onclick: e => sure(e.currentTarget, b => act(b, () => send('undropbox')), 'Really disconnect?') }, 'Disconnect');

  // -------------------------------------------------------------- through a folder on the phone
  /** Have somebody choose one. They may think better of it. */
  async function take() {
    let its;
    try { its = await showDirectoryPicker({ id: 'scriptorium', mode: 'readwrite' }); } catch (e) { if (e.name === 'AbortError') return; throw e; }
    await send('folder', { its });
  }
  async function allow() { const its = await chosen(); if (its && await mayUse(its, true)) await send('folder', { its }); }
  const folder = () => 'showDirectoryPicker' in window && el('section', {}, el('h2', {}, 'Through a folder of your own'),
    el('p.small', {}, 'One that another app keeps the same on your phone and your computer, such as Syncthing. Nobody else has a part in it.'), el('button', { onclick: e => act(e.currentTarget, take) }, 'Choose the folder'));
  const itsFolder = () => el('section', {}, el('h2', {}, 'Your folder'), el('p.small', {}, `“${app.step.folder}”. It’s looked at when you open the app, when you’ve answered cards, and every few minutes.`),
    el('div.row', {}, el('button', { onclick: e => act(e.currentTarget, take) }, 'Choose another'), el('button', { onclick: e => sure(e.currentTarget, b => act(b, () => send('folder', { its: null })), 'Really stop using it?') }, 'Don’t use it any more')));

  // -------------------------------------------------------------- the first time
  /** What there is on each, and what they'd come to together, before anything is done. */
  function joining() {
    const again = el('button', { onclick: e => act(e.currentTarget, () => auto() && send('there')) }, 'Look again');
    if (look.newer.length) return el('p.note.wrong', {}, `There’s a newer Scriptorium on ${names(look.newer)}. This app has to be brought up to date first.`);
    if (look.waiting.length) return el('div', {}, el('p.note', {}, `Not everything from ${names(look.waiting)} has arrived yet. Wait till your computer says it’s done, and look again.`), again);
    let mine = false;
    const begin = e => act(e.currentTarget, async () => { await ask('step_begin', { mine }); if (auto()) await round(); });
    if (!look.others.length) {
      return el('div', {}, el('p', {}, 'No computer has written anything there yet. Begin with what’s on this phone, or do it on your computer first and look again.'),
        el('div.row', {}, el('button.primary', { onclick: begin }, 'Begin'), again), where());
    }
    const [other, more] = look.others, rows = Object.entries(COUNTS).filter(([k]) => look.here[k] || look.together[k]), count = x => (x ?? 0).toLocaleString('en');
    return el('div.card', {}, el('h2', {}, `Put this phone and ${names(look.others.map(c => c.name))} together?`),
      el('div.table', {}, el('span'), el('span.small', {}, 'This phone'), el('span.small', {}, other.name), el('span.small', {}, 'Together'),
        rows.map(([k, name]) => [el('span', {}, name), el('span', {}, count(look.here[k])), el('span', {}, count(other.counts[k])), el('b', {}, count(look.together[k]))]).flat()),
      el('p.small', {}, 'What’s only on one of them is added to the other, and the answers from both are put together, so every card comes back when it should. Your cards are copied first.'),
      look.deleted > 0 && el('p.small', {}, `${n(look.deleted, 'card')} here ${look.deleted === 1 ? 'has' : 'have'} been deleted there since the two were the same, so ${look.deleted === 1 ? 'it goes' : 'they go'} here too.`),
      look.differ > 0 && el('div', {}, el('p', {}, `${n(look.differ, 'card')} ${look.differ === 1 ? 'says' : 'say'} something else there than here. What should count?`),
        [[false, `What it says on ${more ? 'the others' : other.name}`], [true, 'What it says here']].map(([value, text]) =>
          el('label.tick', {}, el('input', { type: 'radio', name: 'mine', checked: value === mine, onchange: () => { mine = value; } }), text))),
      el('div.row', {}, el('button.primary', { onclick: begin }, 'Put them together')));
  }

  // -------------------------------------------------------------- and from then on
  /** The cards here are older than what this phone last wrote down. */
  const older = () => el('div.card', {}, el('p', {}, 'Your cards here are older than what this phone last wrote down for the others, so an older copy was probably put back. Nothing is done till you say which you want.'),
    [['theirs', 'Bring it up to date', 'What was done since the copy comes back.'], ['mine', 'Go back everywhere', 'What was done since the copy is undone on the other devices too, answers as well.']].map(([back, name, says]) =>
      el('div', {}, el('p.small', {}, says), el('button', { onclick: e => sure(e.currentTarget, b => act(b, () => round({ back })), 'Really?') }, name))));

  function howItStands() {
    const out = [], fine = its.others.filter(c => !its.waiting.includes(c.name) && !its.newer.includes(c.name)), texts = its.texts.map(packOf).filter(p => p && !p.here);
    if (app.step.older) return [older()];
    if (fine.length) out.push(el('p.lead', {}, `In step with ${names(fine.map(c => c.name))}.`), el('p.small', {}, fine.map(c => `Last changed on ${c.name}: ${when(c.when)}. `)));
    else if (!its.others.length) out.push(el('p.lead', {}, 'It’s on. No computer has joined yet.'), auto() && where());
    if (its.waiting.length) out.push(el('p.note', {}, `Not everything from ${names(its.waiting)} has arrived yet. It’s put together when it has.`));
    if (its.newer.length) out.push(el('p.note', {}, `There’s a newer Scriptorium on ${names(its.newer)}, so that’s left out till this app is brought up to date.`));
    if (its.last) out.push(el('p.small', {}, `Last put together here: ${when(its.last)}. ${its.changed ? 'You’ve done something since.' : ''}`));
    if (auto()) out.push(el('div.row.actions', {}, el('button.primary', { onclick: e => act(e.currentTarget, round) }, 'Do it now')));
    if (texts.length) {
      out.push(el('section', {}, el('h2', {}, `${n(texts.length, 'text')} from your computer`), el('p.small', {}, 'Ready-made texts aren’t sent, as every device has its own copy.'), coming(),
        el('button', { onclick: e => { e.currentTarget.disabled = true; for (const p of texts) get(p.name)(); } }, `Download ${texts.length === 1 ? 'it' : 'them'}, ${size(texts.reduce((k, p) => k + p.packed, 0))}`)));
    }
    if (its.kept) {
      out.push(el('section', {}, el('p', {}, `${n(its.kept, 'thing')} ${its.kept === 1 ? 'was' : 'were'} changed on two devices before they’d been put together. The later change counts, and the other one is kept for you.`),
        el('button', { onclick: () => app.go({ at: 'twice' }) }, 'Look at it')));
    }
    return out;
  }

  function draw() {
    working();
    const { can, dropbox: connected } = app.step, out = [busy, said && el('p.note', {}, said)];
    if (its.on) {
      out.push(...howItStands());
      if (connected) out.push(el('section', {}, el('h2', {}, 'Dropbox'), el('p.small', {}, 'It’s connected, and looked at when you open the app, when you’ve answered cards, and every few minutes.'), disconnect('')));
      else if (app.step.folder) out.push(itsFolder());
      else out.push(can && dropbox(), folder());
      out.push(files(), el('section', {}, el('button', { onclick: e => sure(e.currentTarget, b => act(b, () => ask('step_off')), 'Really stop?') }, 'Stop keeping in step'),
        el('p.small', {}, 'Everything stays as it is, here and on your computer.')));
    } else {
      const name = el('input', { type: 'text', id: 't-name', value: its.name, autocomplete: 'off', maxlength: 40, onchange: async () => { its = await ask('step_name', { name: name.value }); name.value = its.name; } });
      out.push(el('p.lead', {}, 'If you use Scriptorium on your computer too, both can have the same cards and answers, highlights, quotes and texts of your own. What you do on one is added on the other.'),
        el('div.field', {}, el('label', { for: 't-name' }, 'What this phone is to be called there'), name), look && joining(),
        connected ? el('p.small', {}, 'Dropbox is connected. ', disconnect('.plain')) : app.step.folder ? itsFolder() : [can && dropbox(), folder()], files(!!look?.others.length));
    }
    fill(body, out);
  }

  again();
  let was = app.step.busy;
  app.watch(body, () => { working(); if (was && !app.step.busy) again(); was = app.step.busy; });
  return { title: 'Phone and computer', page: [app.top('Phone and computer'), body], again };
}

/** What was changed on two devices at once: the versions that didn't count, to copy from or to forget. */
export function twice() {
  const list = el('div'), draw = its => fill(list, its.length ? el('ul', {}, its.map(k => el('li.pack', {}, el('p.small', {}, `${KINDS[k.kind] ?? 'Something'}, changed on ${k.computer}, ${k.said}`),
    el('p.word', { lang: langOf(k.name) }, k.name), el('p', {}, k.text), el('div.row', {},
      el('button', { onclick: e => doing(e.currentTarget, async () => { await navigator.clipboard.writeText(k.text); app.say('Copied.'); setTimeout(() => app.say(''), 1500); }) }, 'Copy'),
      el('button', { onclick: e => doing(e.currentTarget, async () => draw(await ask('step_forget', { ids: [k.id] }))) }, 'Forget it'))))) : el('p.lead', {}, 'There’s nothing any more.'));
  const again = async () => { if (app.ready) { try { draw(await ask('step_kept')); app.settled(); } catch (e) { fill(list, app.trouble(e)); } } };
  again();
  return { title: 'Changed on both', page: [app.top('Changed on both'), el('p.lead', {}, 'You changed these on two devices before they’d been put together. The later change counts. This is what the other one said.'), list], again };
}
