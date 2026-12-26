// The app: its five parts, going from page to page and back, and what's said at the top about downloads and new versions.
import { card, catchup, deck, duty, rules, stats, train } from './cards.js';
import { copies, daysSince } from './copies.js';
import { authors, learn, library, set, text, works } from './library.js';
import { more, about, looks } from './more.js';
import { own } from './own.js';
import { coming, packs, pair } from './packs.js';
import { el, fill, icon, kept, langOf } from './parts.js';
import { ask, begin, forget, listen, send } from './python.js';
import { reader } from './reader.js';
import { review } from './review.js';
import { search, places } from './search.js';
import { forming, forms } from './forms.js';
import { sentence, sentences, translated } from './sentences.js';
import { scanning, scansion } from './scan.js';
import { weeks } from './weeks.js';
import { write, writing } from './write.js';
import { alike, beside, bible, both, half, models, pairs, verse } from './both.js';
import { letters, quiz } from './letters.js';
import { reminders, tellAhead } from './reminders.js';
import { goOn, read, saved } from './texts.js';
import { cameBack, together, twice } from './together.js';
import { rare, uses } from './uses.js';
import { entry, find, lately } from './words.js';

const TABS = { today: 'Today', read: 'Read', train: 'Train', notes: 'Notes', more: 'More' };
const PAGES = {
  today, read, reader, saved, library, texts: library, authors, works, set, text, learn, search, places, uses, rare, own, together, twice, reminders, letters, quiz, forms, forming, sentences, sentence, translated, scansion, scanning, both, pairs, verse, half, beside, models, bible, alike, weeks, writing, write, train, notes: () => soon('notes'), more, find, entry, packs, looks, about, review, deck, card, stats, catchup, rules, copies,
};
const SOON = {
  notes: ['Notes', 'Your notes and graphs will be here.'],
};
const AFTER_STEP = ['today', 'train', 'read', 'deck', 'stats', 'saved'];       // pages that show what another device may have changed
const iPhone = /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
const ownWindow = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const page = document.getElementById('page'), tabs = document.getElementById('tabs'), status = document.getElementById('status');
let now = null, again = null, watching = [], install = null, touched = false;
let onTop = null, returning = false;                   // what closes the thing that's on top of the page; whether the way back is being taken for it

/** What the pages share. */
export const app = {
  here: { grc: [], la: [] }, packs: [], version: '', ready: false, begun: null, day: null,
  step: {},                                            // how keeping in step with a computer stands: { dropbox, can, busy, trouble }
  readings: new Map(),                                 // the texts that the phone is reading by itself, by urn: { far, coming, trouble }

  /** Go to a page. The one before is there again with the phone's own way back. */
  go(state) {
    if (returning) { addEventListener('popstate', () => app.go(state), { once: true }); return; }
    keepPlace();
    history[onTop ? 'replaceState' : 'pushState']({ tab: now.tab, ...state, deep: (now.deep ?? 0) + 1 }, '');
    show(history.state);
  },
  /** Something is on top of the page now. The phone's own way back closes it, with `close`, before it leaves the page. */
  over(close) {
    if (!onTop && !returning) { keepPlace(); history.pushState(now, ''); }
    onTop = close;
  },
  /** It's been closed. */
  notOver() {
    if (!onTop) return;
    onTop = null;
    if (!returning) { returning = true; history.back(); }
  },
  /** Put another page in this one's place. */
  swap(state) { history.replaceState({ tab: now.tab, deep: now.deep, ...state }, ''); show(history.state); },
  /** Go back to the page before, or to the first of this part. */
  leave() { if (now.deep) history.back(); else app.swap({ at: now.tab ?? 'today' }); },
  /** A text isn't on the phone any more. */
  gone(urn) { if (kept.get('reading', null)?.urn === urn) kept.set('reading', null); },
  /** What there is to do today has changed. */
  setDay(day) { app.day = day; if (['today', 'train'].includes(now.at)) redraw(); },
  async dayNow() { if (app.ready) app.day = await ask('today'); },
  /** Keep something of this page for when somebody comes back to it. */
  remember(its) { Object.assign(now, its); history.replaceState(now, ''); },
  /** What's shown now is all there: go to where it was left. */
  settled() { if (now.y) scrollTo({ top: now.y, behavior: 'instant' }); },

  /** The Android app has said how the pop-ups and reminders stand. */
  reminded() { if (['more', 'reminders'].includes(now.at)) redraw(); },
  /** Somebody has shared a text from another app: a word or two is looked up, and more is a text of their own. */
  shared(text) {
    const its = text.trim().replace(/^[^\p{L}]+|[^\p{L}\p{M}’'ʼ᾽]+$/gu, '');
    if (its.length > 40 || its.split(/\s+/).length > 2) { app.passed = text; app.go({ at: 'own' }); return; }
    app.go({ at: 'find', text: its, lang: langOf(its) === 'grc' ? 'grc' : kept.get('lang', 'la') === 'en' ? 'en' : 'la' });
  },
  passed: '',                                          // such a text, till its page has it
  /** Cards have been answered in its pop-ups. */
  answered(day) { app.day = day; if (AFTER_STEP.includes(now.at)) redraw(); keepStep(); },
  get retry() { return app.day?.retry ?? 15; },
  /** Draw this page again, as something it shows has changed. */
  again() { redraw(); },

  back: () => el('button.icon', { 'aria-label': 'Back', onclick: () => app.leave() }, icon('back')),
  finder: () => el('button.icon', { 'aria-label': 'Look up a word', onclick: () => app.go({ at: 'find' }) }, icon('find')),
  top: (title, back = true) => el('div.top', {}, back && app.back(), el('h1', { tabindex: -1 }, title), app.finder()),

  /** Have fn called when something about the downloads changes, for as long as a piece of the page is there. */
  watch(node, fn) { watching.push([node, fn]); },
  say(text, ...more) { fill(status, text && [el('span', {}, text), more]); },
  trouble: e => el('p.lead.wrong', {}, e.name === 'Elsewhere' ? e.message : `That didn’t work: ${e.message}`),
  home: { iPhone, ownWindow, can: () => !!install, async ask() { await install?.prompt(); install = null; } },
};

// ---------------------------------------------------------------- from page to page
function keepPlace() { if (now) { now.y = scrollY; history.replaceState(now, ''); } }

/** Draw a page. `back`: somebody has come back to it, and wants to see it rather than type in it. */
function show(state, back = false) {
  if (now?.at === 'review' && state.at !== 'review') setTimeout(() => { keepStep(); tellAhead(); }, 500);
  now = state;
  onTop = null;
  watching = [];
  document.body.classList.remove('typing');
  const its = (PAGES[state.at] ?? today)(state);
  again = its.again;
  document.body.classList.toggle('whole', !!its.whole);
  fill(page, its.page);
  document.title = its.title === 'Scriptorium' ? its.title : `${its.title} · Scriptorium`;
  for (const b of tabs.children) if (b.dataset.tab === (state.tab ?? state.at)) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  scrollTo({ top: state.y ?? 0, behavior: 'instant' });
  if (touched && !(back && again)) (its.focus ?? page.querySelector('h1'))?.focus({ preventScroll: true });
}

function tab(name) {
  if (now.at === name) { scrollTo({ top: 0 }); return; }
  keepPlace();
  history.pushState({ at: name, tab: name, deep: 0 }, '');
  show(history.state);
}

/** Something that the page shows has changed. One with a search looks again, and keeps what's been typed. */
function redraw() { if (again) again(); else show(now); }

// ---------------------------------------------------------------- the first page
function today() {
  const here = app.ready ? app.here : kept.get('here', app.here), none = !here.grc.length && !here.la.length, out = [app.top('Scriptorium', false)];
  if (iPhone && !ownWindow && !kept.get('stay', false)) {
    out.push(el('div.card', {}, el('h2', {}, 'First put it on your Home Screen'),
      el('p', {}, 'Tap Share at the bottom of Safari, then “Add to Home Screen”, and open Scriptorium from there. Otherwise the iPhone deletes your '
        + 'dictionaries when you haven’t been here for a week.'),
      el('button', { onclick: () => { kept.set('stay', true); show(now); } }, 'Go on in Safari')));
    return { title: 'Scriptorium', page: out };
  }
  const day = el('div', {}, duty(app.day)), days = daysSince();
  if (app.ready) app.dayNow().then(() => fill(day, duty(app.day)), () => {});
  out.push(day, goOn());
  if (app.day?.total && days > 7 && !app.step.dropbox && !app.step.folder) {
    out.push(el('div.card', {}, el('h2', {}, 'Save a copy of your cards'), el('p', {}, `They’re only on this phone. The last copy was ${days} days ago.`),
      el('button', { onclick: () => app.go({ at: 'copies' }) }, 'Save one')));
  }
  if (app.step.older || app.step.lost || app.step.barred) {
    out.push(el('div.card', {}, el('h2', {}, 'This phone isn’t in step with your computer'), el('p', {}, app.step.older ? 'An older copy of your cards was put back. Say what is to count.' : app.step.barred ? 'The app has to be allowed to use the folder again.' : 'Dropbox wants you to sign in again.'),
      el('button', { onclick: () => app.go({ at: 'together', tab: 'more' }) }, 'Look at it')));
  }
  if (app.ready && none) {
    out.push(el('p.lead', {}, 'Start with a dictionary. It stays on your phone and needs no internet, and you can look up any form you meet.'),
      pair('Greek', 'LSJ, the great Greek–English dictionary, and the forms of the words.', ['lsj', 'greek-forms']),
      pair('Latin', 'Lewis’s Elementary Latin Dictionary, and the forms of the words. Lewis & Short is among all the dictionaries.', ['lewis', 'latin-forms']),
      el('button.plain', { onclick: () => app.go({ at: 'packs' }) }, 'All dictionaries'));
  } else if (!none) out.push(el('button.opens', { onclick: () => app.go({ at: 'find' }) }, icon('find'), 'Look up a word'), coming());
  else out.push(el('p.lead', {}, 'One moment…'));
  if (install && !none && !kept.get('stay', false)) {
    out.push(el('div.card', {}, el('h2', {}, 'Put it on your home screen'), el('p', {}, 'It opens there like any other app.'),
      el('div.row', {}, el('button', { onclick: async () => { await app.home.ask(); show(now); } }, 'Add it'),
        el('button.plain', { onclick: () => { kept.set('stay', true); show(now); } }, 'Not now'))));
  }
  out.push(el('section', {}, lately()));
  if (app.day && !app.day.total) {
    out.push(el('div.card', {}, el('h2', {}, 'Learn words with cards'), el('p', {}, 'Start with the commonest ones, or bring your cards from the computer.'),
      el('button', { onclick: () => tab('train') }, 'Begin')));
  }
  if (app.ready && !none) out.push(el('p.small', {}, 'The phone app is still being built. Notes come next.'));
  return { title: 'Scriptorium', page: out };
}

function soon(name) {
  const [title, about] = SOON[name];
  return { title, page: [app.top(title, false), el('p.lead', {}, about), el('p.small', {}, 'This part isn’t built yet. On your computer you have it already.')] };
}

// ---------------------------------------------------------------- the beginning
let broken = false, takeNew = null;                    // whether this version couldn't start: then a new one is taken as soon as it's there
/** Keep the app on the phone (sw.js). It's done when all of it is there; a new build waits until it's asked for. */
async function keepApp() {
  const its = navigator.serviceWorker;
  if (!its) return;
  const ours = () => its.controller?.scriptURL === new URL('sw.js', location.href).href;      // (and not a page's that's above this one)
  const had = ours(), taken = new Promise(done => its.addEventListener('controllerchange', done, { once: true }));
  let going = false;
  its.addEventListener('controllerchange', () => { if (had || going) location.reload(); });
  its.addEventListener('message', ({ data }) => {
    if (data.kept === undefined || had) return;
    app.say(data.kept < 1 ? `The app is being put on your phone: ${Math.floor(data.kept * 100)} %` : 'Starting…');
  });
  const reg = await its.register('sw.js', { updateViaCache: 'none' });
  const newer = () => {
    if (!reg.waiting || !reg.active) return;
    const go = () => { going = true; reg.waiting.postMessage('go on'); };
    if (broken || !touched && performance.now() < 4000) go();          // (nobody has done anything yet)
    else app.say('There’s a new version of the app.', el('button', { onclick: go }, 'Use it'));
  };
  takeNew = newer;
  const coming = () => reg.installing?.addEventListener('statechange', newer);
  newer();
  coming();                                            // (it may have been found already)
  reg.addEventListener('updatefound', coming);
  let looked = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || Date.now() - looked < 3600e3) return;
    looked = Date.now();
    reg.update().catch(() => {});                      // (without a connection there's nothing new)
  });
  const first = reg.installing;                        // (if it can't be kept, say for want of room, it still works with the internet)
  await Promise.race([its.ready, new Promise(done => first?.addEventListener('statechange', () => { if (first.state === 'redundant') done(); }))]);
  if (!ours()) await Promise.race([taken, new Promise(done => setTimeout(done, 3000))]);        // (so that Python comes from there)
}

const GO = { review: { at: 'review' }, find: { at: 'find' }, read: { at: 'read', tab: 'read' } };
const STEP = 5 * 60e3;
let stepped = 0;
/** Keep in step with a computer, if it's through Dropbox and this is a good moment: not while cards are being answered. */
function keepStep() {
  if (!app.ready || !(app.step.dropbox || app.step.folder && !app.step.barred) || now.at === 'review' && document.visibilityState === 'visible') return;
  stepped = Date.now();
  send('step').catch(() => { /* (the page about it says what's wrong) */ });
}

async function start(take = false) {
  app.ready = false;
  try {
    const its = await (app.begun = begin(take));
    Object.assign(app, { here: its.here, packs: its.packs, version: its.version, ready: true, took: its.took, step: its.step });
    kept.set('here', app.here);
    app.say('');
    await app.dayNow();
    redraw();
    setTimeout(() => { if (app.ready) ask('daily_copy').catch(() => {}); }, 20000);
    if (!await cameBack()) {
      setTimeout(keepStep, 1500);
      const go = GO[new URLSearchParams(location.search).get('go')];           // (from a reminder, the widget, or a shortcut)
      if (location.search) history.replaceState(now, '', location.pathname);
      if (go && !take) app.go(go);
    }
    tellAhead();
    for (const p of its.packs) if (p.came && !p.coming) send('get', { name: p.name }).catch(() => {});      // (it was broken off: go on with it)
  } catch (e) {
    if (e.name === 'Elsewhere') app.say(e.message, el('button', { onclick: () => start(true) }, 'Use it here'));
    else {
      app.say(navigator.onLine ? `The app couldn’t start: ${e.message}` : 'The app needs the internet the first time.',
        el('button', { onclick: () => location.reload() }, 'Try again'));
      broken = true;
      takeNew?.();
    }
  }
}

listen(({ pack: its, here, elsewhere, texts, gone, reading, catalogue, step, cards }) => {
  if (step) {
    const was = app.step;
    app.step = step;
    if (now.at === 'today' && (was.older !== step.older || was.lost !== step.lost || was.barred !== step.barred)) redraw();
  }
  if (cards) { tellAhead(); app.dayNow().then(() => { if (AFTER_STEP.includes(now.at)) redraw(); }, () => {}); }
  if (gone) app.gone(texts);
  if (reading) app.readings.set(reading.urn, reading);
  if (texts !== undefined) app.readings.delete(texts);
  if (texts !== undefined && ['read', 'today', 'set', 'text'].includes(now.at) || catalogue && ['library', 'texts'].includes(now.at)) redraw();
  if (its) app.packs = app.packs.map(p => p.name === its.name ? its : p);
  if (here) { app.here = here; kept.set('here', here); forget(); if (now.at !== 'packs') redraw(); }                 // (that one changes by itself)
  if (elsewhere) { app.ready = false; app.say('Scriptorium is open in another window now.', el('button', { onclick: () => start(true) }, 'Use it here')); }
  watching = watching.filter(([node]) => node.isConnected);
  for (const [, fn] of watching) fn();
});

for (const what of ['pointerdown', 'keydown']) addEventListener(what, () => { touched = true; }, { once: true, capture: true });
addEventListener('beforeinstallprompt', e => { e.preventDefault(); install = e; if (now.at === 'today' && !touched) show(now); });
addEventListener('popstate', () => {
  if (returning || onTop) {
    const close = onTop, mine = returning;
    [onTop, returning] = [mine ? close : null, false];
    history.replaceState(now, '');                     // (the page may have gone on since)
    if (!mine) close(); else if (close) history.pushState(now, '');
    return;
  }
  show(history.state ?? { at: 'today', tab: 'today', deep: 0 }, true);
});
addEventListener('pagehide', keepPlace);
document.addEventListener('visibilitychange', () => {        // (what's been done goes to the computer as the app is put away)
  if (document.visibilityState === 'hidden') { keepStep(); tellAhead(); } else if (Date.now() - stepped > STEP) setTimeout(keepStep, 1000);
});
setInterval(() => { if (document.visibilityState === 'visible' && Date.now() - stepped > STEP) keepStep(); }, 30e3);
addEventListener('online', () => setTimeout(keepStep, 2000));
document.addEventListener('visibilitychange', () => {        // (it may be another day)
  if (document.visibilityState === 'visible' && app.ready && ['today', 'train'].includes(now.at)) redraw();
});
history.scrollRestoration = 'manual';
// (an iPhone's page stays as high as it was when the keyboard comes up, and only what can be seen of it gets smaller)
visualViewport?.addEventListener('resize', () => document.documentElement.style.setProperty('--room', `${visualViewport.height}px`));
tabs.append(...Object.entries(TABS).map(([name, title]) => el('button', { 'data-tab': name, onclick: () => tab(name) }, icon(name), title)));
app.begun = new Promise(() => {});
show(history.state ?? { at: 'today', tab: 'today', deep: 0 });
keepApp().catch(e => console.warn(e)).then(() => start());
