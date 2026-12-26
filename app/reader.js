// The reader: a page of a text with every word to tap. What's known of a word slides up from below, within reach of a thumb. A swipe
// turns the page, and holding a word and dragging marks a passage.
import { app } from './app.js';
import { doing } from './cards.js';
import { el, fill, icon, kept, langOf } from './parts.js';
import { ask, send } from './python.js';
import { into } from './words.js';

const LANGS = { grc: 'Greek', la: 'Latin' };
const BY = { 1: 'What you know', 2: 'Case', 3: 'Part of speech', 0: 'Nothing' };
const LEVELS = ['Not in your cards', 'New, or being learned', 'Under a week', '1 to 3 weeks', 'Known'];
const CASES = { Nom: 'Nominative', Gen: 'Genitive', Dat: 'Dative', Acc: 'Accusative', Voc: 'Vocative', Abl: 'Ablative', Loc: 'Locative' };
const CLASSES = { NOUN: 'Noun', PROPN: 'Name', PRON: 'Pronoun', ADJ: 'Adjective', DET: 'Article', NUM: 'Number', VERB: 'Verb', ADV: 'Adverb',
  ADP: 'Preposition', CONJ: 'Conjunction', PART: 'Particle', INTJ: 'Interjection' };
const COLORS = { yellow: 'Yellow', green: 'Green', blue: 'Blue', pink: 'Pink' };
const LARGE = 19.2, SMALL = 15.2, GUTTER = 27;         // of the letters, in pixels, and what a line's number takes
const IDLE = 300e3, SWIPE = 55;                        // milliseconds without a touch after which nobody's reading; pixels that turn a page

let stayed = null;                                     // how long somebody was on the page that was left last, for when they come back to it

export function reader(state) {
  const body = el('div.page', { tabindex: -1 }), title = el('button.plain.r-title', { onclick: () => page && contents().catch(e => say(e.message)) }, '…'), foot = el('div.r-foot'), sheet = el('div.sheet', { hidden: true });
  const box = el('div.reader', {}, el('div.p-top', {}, el('button.icon', { 'aria-label': 'Close the text', onclick: leave }, icon('back')), title,
    el('button.icon', { 'aria-label': 'How the page looks', onclick: () => page && looks() }, icon('text'))), body, foot, sheet);
  let page = null, ahead = null, asked = 0, by = '1', scan = kept.get('reading-scan', false), here = null, english = !!state.english, busy = false, fit = null;

  // -------------------------------------------------------------- time spent reading, for the log
  let seconds = 0, before = 0, touched = Date.now(), last = Date.now();      // (before: what's in the log already of this page)
  const tick = () => {
    const now = Date.now();
    if (document.visibilityState === 'visible' && now - touched < IDLE) seconds += Math.min(now - last, 5000) / 1000;
    last = now;
    if (box.isConnected) setTimeout(tick, 2000); else left(false);
  };
  const dark = () => {
    if (!box.isConnected) document.removeEventListener('visibilitychange', dark);
    else if (document.visibilityState === 'hidden') { left(false, true); } else last = touched = Date.now();
  };
  document.addEventListener('visibilitychange', dark);
  setTimeout(tick, 2000);
  for (const what of ['pointerdown', 'scroll']) box.addEventListener(what, () => { touched = Date.now(); }, { capture: true, passive: true });

  /** The page is being left: what's been read goes in the log. */
  function left(goingOn, staying = false) {
    if (!page || !app.ready) return;
    const its = page, spent = Math.round(seconds), had = before;
    if (staying && had + spent < 20) return;           // (too little for the log yet)
    [seconds, before] = [0, staying ? had + spent : 0];
    stayed = goingOn ? null : { urn: its.urn, page: its.page, seconds: had + spent };
    if (spent + (goingOn ? had : 0) < 1) return;
    ask('leave', { urn: its.urn, page: its.page, seconds: spent, before: had, going_on: goingOn }).then(done => {
      if (done) say(`${done.label} is finished: ${done.words} words in ${done.time}`);
    }, () => { /* (the log can wait) */ });
  }

  function leave() { if (!sheet.hidden) { close(); return; } app.leave(); }

  function say(text) {
    box.querySelector('.said')?.remove();
    const its = el('div.said', { role: 'status' }, text);
    box.append(its);
    setTimeout(() => its.remove(), 2600);
  }

  // -------------------------------------------------------------- pages
  const wants = n => ({ urn: state.urn, page: n, scan });
  /** Have the next page ready, so that turning to it takes no time. */
  const getAhead = () => {
    const mine = ++asked;
    ahead = null;
    if (page.page + 1 < page.pages) ask('page', { ...wants(page.page + 1), ahead: true }).then(x => { if (mine === asked) ahead = x; }, () => {});
  };

  async function show(n, from = 0) {
    if (busy) return;
    busy = true;
    try {
      const its = ahead?.page === n ? ahead : await ask('page', wants(n));
      if (its === ahead) ask('stay', { urn: state.urn, page: n });
      page = its;
      before = stayed?.urn === its.urn && stayed.page === its.page ? stayed.seconds : 0;
      close();
      app.remember({ page: page.page, english });
      kept.set('reading', { urn: page.urn, title: page.title, label: page.label, known: kept.get('known', {})[page.urn] });
      await draw(from);
      getAhead();
    } catch (e) { fill(body, app.trouble(e)); }
    busy = false;
  }

  /** The same page again, as something about its words has changed. */
  async function refresh() {
    const at = body.scrollTop;
    page = await ask('page', wants(page.page));
    await draw(0, at);
    getAhead();
    if (here) mark(here.p, here.s);
  }

  function turn(by) {
    if (!page || busy) return;
    const to = page.page + by;
    if (to < 0 || to >= page.pages) return;
    left(by > 0);
    show(to, by);
  }

  async function draw(from, at = 0) {
    fill(title, el('span.word', {}, page.title), ` ${page.label} ▾`);
    box.dataset.by = by;
    box.classList.toggle('scan', scan && page.verse);
    letters();
    if (english) await inEnglish(); else fill(body, page.metre && el('p.small.r-whose', {}, page.metre), page.rows.map(rowOf), ending());
    fill(foot, el('button.icon', { 'aria-label': 'The page before', disabled: !page.page, onclick: () => turn(-1) }, icon('back')),
      el('button', { 'aria-pressed': String(english), disabled: !page.translated, onclick: () => { english = !english; app.remember({ english }); draw(0); } }, english ? LANGS[page.lang] : 'English'),
      el('span.small', {}, `${page.page + 1} of ${page.pages}`),
      el('button.icon', { 'aria-label': 'The next page', disabled: page.page + 1 >= page.pages, onclick: () => turn(1) }, icon('on')));
    paint();
    body.scrollTop = at;
    if (from && matchMedia('(prefers-reduced-motion: no-preference)').matches) {
      body.animate([{ transform: `translateX(${from * 30}px)`, opacity: 0.2 }, { transform: 'none', opacity: 1 }], { duration: 160, easing: 'ease-out' });
    }
  }

  /** How large the letters are: in verse, so large that most lines take one line of the screen, if they're not too small for that. */
  function letters() {
    if (page.verse && fit?.wide !== body.clientWidth) {
      const ctx = document.createElement('canvas').getContext('2d');
      ctx.font = `100px ${getComputedStyle(body).fontFamily}`;
      const wide = page.rows.filter(r => r.k === 'l').map(r => ctx.measureText(r.t.map(x => Array.isArray(x) ? x[0] : x.c ? '' : x).join('')).width).sort((a, b) => a - b);
      const room = body.clientWidth - parseFloat(getComputedStyle(body).paddingLeft) - parseFloat(getComputedStyle(body).paddingRight) - GUTTER;
      fit = { wide: body.clientWidth, size: Math.min(LARGE, Math.max(SMALL, 100 * room / (wide[Math.floor(wide.length * 0.92)] || 1))) };
    }
    box.style.setProperty('--read', `${((page.verse ? fit.size : LARGE) * kept.get('reading-size', 100) / 100).toFixed(2)}px`);
  }
  const turned = () => { if (!box.isConnected) removeEventListener('resize', turned); else if (page) letters(); };
  addEventListener('resize', turned);

  /** At the end of a page: the next one, and marking this one as finished. */
  function ending() {
    const finish = (done, book = false) => async () => { await ask('finish', { urn: page.urn, page: page.page, done, book }); await refresh(); };
    return el('div.row.ending', {}, page.page + 1 < page.pages && el('button.primary', { onclick: () => turn(1) }, 'Next page'),
      page.done ? [el('span.small.good', {}, '✓ Finished'), el('button.plain', { onclick: e => doing(e.target, finish(false)) }, 'Not yet')]
        : el('button', { onclick: e => doing(e.target, finish(true)) }, 'Mark as finished'),
      page.book && el('button', { onclick: e => doing(e.target, finish(true, true)) }, `All of book ${page.book}`));
  }

  // -------------------------------------------------------------- a row
  function rowOf(row) {
    if (row.k === 'h') return el('h2.r-h', {}, row.t);
    if (row.k === 'sp') return el('p.r-sp', { lang: page.lang }, row.t);
    return el(`p.r-${row.k}`, { 'data-n': row.n || null }, el('span.t', { lang: page.lang, 'data-p': row.p }, pieces(row)), row.metre && el('span.small.r-metre', {}, row.metre));
  }

  /** A row's text: words to tap, and with the scansion, each cut where a syllable or a foot begins or ends. */
  function pieces(row) {
    let at = 0;
    return row.t.map(x => {
      if (x.c) return el('span.c', { 'data-c': x.c });
      const word = Array.isArray(x), text = word ? x[0] : x, start = at;
      at += text.length;
      const inside = row.feet ? cut(row, text, start) : text;
      return word ? el('span.w', { class: `w ${x[1]}`, 'data-s': start }, inside) : row.feet ? inside : text;
    });
  }

  function cut(row, text, start) {
    const end = start + text.length, edges = new Set([start, end]);
    for (const [a, b] of [...row.feet, ...row.marks]) for (const e of [a, b]) if (e > start && e < end) edges.add(e);
    if (row.caesura > start && row.caesura < end) edges.add(row.caesura);
    const at = [...edges].sort((a, b) => a - b);
    return at.slice(0, -1).map((a, i) => {
      const b = at[i + 1], n = row.feet.findIndex(f => a >= f[0] && a < f[1]), mark = row.marks.find(m => m[0] === a), its = row.marks.find(m => a >= m[0] && b <= m[1]);
      return el('span', { class: ['ft', n >= 0 ? row.feet[n][2] || 'part' : 'none', n % 2 ? 'odd' : '', row.caesura === a ? 'cut' : ''].filter(Boolean).join(' '),
        'data-q': mark && its ? { '–': 'long', '⏑': 'short', '×': 'either' }[mark[2]] : null }, text.slice(a - start, b - start));
    });
  }

  // -------------------------------------------------------------- places in the text
  const rowAt = p => body.querySelector(`[data-p="${p}"]`);
  const wordAt = (p, s) => rowAt(p)?.querySelector(`[data-s="${s}"]`);

  /** Where a point in the page is in the text: [passage, letter]. */
  function placeOf(node, offset) {
    const t = (node.nodeType === Node.TEXT_NODE ? node.parentElement : node).closest?.('.t');
    if (!t) return null;
    const r = new Range();
    r.setStart(t, 0);
    r.setEnd(node, offset);
    return [+t.dataset.p, r.toString().length];
  }

  /** What's been selected, as places in the text, or nothing. */
  function selected() {
    const sel = getSelection();
    if (!sel.rangeCount || sel.isCollapsed || !body.contains(sel.anchorNode)) return null;
    const r = sel.getRangeAt(0), rows = [...body.querySelectorAll('.t')].filter(t => r.intersectsNode(t));
    if (!rows.length) return null;
    const start = placeOf(r.startContainer, r.startOffset) ?? [+rows[0].dataset.p, 0], end = placeOf(r.endContainer, r.endOffset) ?? [+rows.at(-1).dataset.p, rows.at(-1).textContent.length];
    return { start, end, text: sel.toString() };
  }

  /** Show the highlights: on each word that's in one, and on what's between two of them. */
  function paint() {
    for (const m of page.marks) {
      for (const t of body.querySelectorAll('.t')) {
        const p = +t.dataset.p;
        if (p < m.from[0] || p > m.to[0]) continue;
        const a = p === m.from[0] ? m.from[1] : 0, b = p === m.to[0] ? m.to[1] : Infinity;
        for (const w of t.querySelectorAll('.w')) if (+w.dataset.s < b && +w.dataset.s + w.textContent.length > a) { w.dataset.color = m.color; if (m.text) w.dataset.note = ''; }
      }
    }
  }

  // -------------------------------------------------------------- the word that's tapped
  function mark(p, s) {
    body.querySelector('.on')?.classList.remove('on');
    const w = wordAt(p, s);
    w?.classList.add('on');
    return w;
  }

  function close() {
    if (sheet.hidden) return;
    app.notOver();
    sheet.hidden = true;
    delete sheet.dataset.for;
    body.style.removeProperty('--sheet');
    sheet.classList.remove('high');
    box.classList.remove('sheeted');
    here = null;
    body.querySelector('.on')?.classList.remove('on');
  }

  function open(...inside) {
    fill(sheet, inside);
    if (sheet.hidden) app.over(close);
    sheet.hidden = false;
    sheet.scrollTop = 0;
    delete sheet.dataset.for;
    body.style.setProperty('--sheet', `${sheet.offsetHeight}px`);              // (so that the word can be scrolled to above it)
    box.classList.add('sheeted');
  }

  async function tap(p, s) {
    here = { p, s };
    const w = mark(p, s);
    try {
      const its = await ask('word', { urn: page.urn, p, s });
      if (here?.p !== p || here?.s !== s) return;
      here = its;
      word(its);
      w?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    } catch (e) { say(e.message); }
  }

  /** The word before or after the one that's open. */
  function next(by) {
    const all = [...body.querySelectorAll('.w')], w = all[all.indexOf(body.querySelector('.on')) + by];
    if (w) tap(+w.closest('.t').dataset.p, +w.dataset.s);
  }

  function word(its) {
    const more = el('div.r-more'), status = el('div', { role: 'status' });
    const add = async () => {
      const made = await ask('add_word', { urn: page.urn, p: its.p, s: its.s });
      app.dayNow();
      await refresh();
      await tap(its.p, its.s);
      fill(sheet.querySelector('[role=status]'), el('p.note', {}, `On a card: ${made.front} / ${made.back} `, el('button.plain', { onclick: () => app.go({ at: 'card', card: made.id }) }, 'Change it')));
    };
    const colour = async color => {
      if (its.mark) await ask('change_mark', { mark: its.mark.id, color }); else await ask('mark', { urn: page.urn, start: [its.p, its.s], end: [its.p, its.s + its.form.length], color });
      await refresh();
      await tap(its.p, its.s);
    };
    const high = what => () => { sheet.classList.add('high'); what(more).catch(e => fill(more, app.trouble(e))); };
    open(el('div.r-head', {}, el('span.word.r-form', { lang: page.lang }, its.form), el('button.icon', { 'aria-label': 'The word before', onclick: () => next(-1) }, icon('back')),
      el('button.icon', { 'aria-label': 'The next word', onclick: () => next(1) }, icon('on')), el('button.icon', { 'aria-label': 'Close', onclick: close }, icon('close'))),
    el('p.r-from', {}, its.lemma && ['from ', el('span.word', { lang: langOf(its.lemma) }, its.lemma), its.parse && ' · '], el('span', {}, its.parse), its.fixed && ' (your choice)'),
    its.gloss && el('p.r-gloss', {}, its.gloss),
    app.here[page.lang].length ? el('p.small.r-said', { 'data-level': its.level ?? null }, its.said)
      : el('p.note', {}, `With a ${LANGS[page.lang]} dictionary on your phone, you’d see what it means. `, el('button.plain', { onclick: () => app.go({ at: 'packs' }) }, 'Get one')), status,
    its.mark && el('p.note', { 'data-color': its.mark.color }, its.mark.text || 'Highlighted. ', el('button.plain', { onclick: () => note(its.mark) }, its.mark.text ? 'Change' : 'Write a note'),
      el('button.plain', { onclick: e => doing(e.target, async () => { await ask('unmark', { mark: its.mark.id }); await refresh(); await tap(its.p, its.s); }) }, 'Take it off')),
    el('div.row', {}, its.can && el('button.primary', { onclick: e => doing(e.target, add) }, 'Add a card'), its.card > 0 && el('button', { onclick: () => app.go({ at: 'card', card: its.card }) }, 'Its card'),
      el('button', { onclick: high(box => into(box, its.head)) }, 'Dictionary'), page.translated && el('button', { onclick: high(passage) }, 'In English'),
      its.level !== null && el('button', { onclick: () => app.go({ at: 'places', urn: page.urn, p: its.p, s: its.s }) }, 'In your texts'),
      el('button', { onclick: high(others) }, 'Not right?'), swatches(color => doing(sheet.querySelector('.swatches'), () => colour(color)), its.mark?.color)), more);
  }

  const swatches = (then, now) => el('span.swatches', { role: 'group', 'aria-label': 'Highlight' }, Object.entries(COLORS).map(([c, name]) =>
    el('button.swatch', { 'data-color': c, 'aria-label': `Highlight: ${name}`, 'aria-pressed': String(c === now), onclick: () => then(c) })));

  /** The passage of the translation that the word is in. */
  async function passage(more) {
    fill(more, el('p.small', {}, 'One moment…'));
    try {
      const its = await translated({ p: here.p, s: here.s });
      fill(more, el('p.small', {}, `${its.covers ?? its.wanted}, ${its.name}`), its.blocks.length ? its.blocks.map(([, words]) => el('p.r-gloss', {}, words)) : el('p', {}, 'This translation doesn’t have it.'));
    } catch (e) { fill(more, app.trouble(e)); }
  }

  /** What else the word could be, if it was read wrong: a form of another word, or another form of this one. */
  async function others(more) {
    const { p, s } = here, at = { urn: page.urn, p, s }, [its, forms] = await Promise.all([ask('headwords', at), ask('forms', at)]);
    const tick = text => { const box = el('input', { type: 'checkbox' }); return [box, el('label.tick', {}, box, text)]; };
    const [only, onlyHere] = tick('Only for this word here'), [all, everywhere] = tick(`Wherever ${its.form} was read as that`);
    const then = (what, more) => async () => { await ask(what, { ...at, ...more() }); await refresh(); await tap(p, s); };
    const row = (its, now, act) => el('li', {}, el('button', { 'aria-pressed': String(now), onclick: e => doing(e.currentTarget, act) }, its));
    fill(more, el('h2', {}, 'Which word is it?'), el('p.small', {}, `It was read as a form of ${its.read}.`),
      its.can_be.some(c => c.lemma !== its.now) ? [el('ul.list', {}, its.can_be.map(c => row([el('div.word', { lang: langOf(c.lemma) }, c.lemma), el('div.small', {}, c.gloss)],
        c.lemma === its.now, then('choose', () => ({ lemma: c.lemma, pos: c.pos, here: only.checked }))))), onlyHere] : el('p', {}, its.can_be.length ? 'It can’t be a form of any other.' : 'The tables of forms don’t have it.'),
      its.fixed && el('button', { onclick: e => doing(e.target, then('choose', () => ({}))) }, `Back to ${its.read}`),
      (forms.can_be.length > 1 || forms.fixed) && [el('h2', {}, 'Which form of it?'), forms.fixed && el('p.small', {}, `It was read as: ${forms.read}.`),
        el('ul.list', {}, forms.can_be.map(c => row(c.said, c.said === forms.now, then('choose_form', () => ({ pos: c.pos, feats: c.feats, everywhere: all.checked }))))), everywhere,
        forms.fixed && el('button', { onclick: e => doing(e.target, then('choose_form', () => ({}))) }, 'Back to what it was')]);
  }

  // -------------------------------------------------------------- a passage that's selected
  let choosing = 0;
  const onSelect = () => {
    if (!box.isConnected) { document.removeEventListener('selectionchange', onSelect); return; }
    clearTimeout(choosing);
    choosing = setTimeout(() => {
      const its = !english && selected();
      if (its) passageChosen(its); else if (sheet.dataset.for === 'passage' && !sheet.contains(document.activeElement)) close();
    }, 250);
  };
  document.addEventListener('selectionchange', onSelect);

  function passageChosen(its) {
    here = null;
    const done = async text => { getSelection().removeAllRanges(); close(); await refresh(); if (text) say(text); };
    const place = { urn: page.urn, start: its.start, end: its.end };
    const quote = async () => { const where = await ask('quote', place); await done(where ? `Saved: ${where}` : 'There’s no word in that.'); };
    const written = async () => { const id = await ask('mark', place); getSelection().removeAllRanges(); await refresh(); note({ id, text: '' }); };
    const copy = async () => { await navigator.clipboard.writeText(its.text); await done('Copied.'); };
    open(el('div.row', {}, swatches(color => doing(sheet.querySelector('.swatches'), async () => { await ask('mark', { ...place, color }); await done(''); })),
      el('button', { onclick: e => doing(e.target, written) }, 'Note'), el('button', { onclick: e => doing(e.target, quote) }, 'Save as a quote'), el('button', { onclick: e => doing(e.target, copy) }, 'Copy')));
    sheet.dataset.for = 'passage';
  }

  /** Write something about a highlight. */
  function note(m) {
    const f = el('textarea', { rows: 4, 'aria-label': 'Your note' });
    f.value = m.text;
    const save = async () => { await ask('change_mark', { mark: m.id, note: f.value }); close(); await refresh(); };
    open(el('div.field', {}, el('label', {}, 'Your note', f)), el('div.row', {}, el('button.primary', { onclick: e => doing(e.target, save) }, 'Save'), el('button', { onclick: close }, 'Close')));
    f.focus();
  }

  // -------------------------------------------------------------- the translation
  async function translated(more = {}) {
    const wants = { urn: page.urn, page: page.page, ...more }, its = await ask('translation', wants);
    if (!its.get) return its;
    try { await send('english', { urn: page.urn }); } catch { throw new Error('the translation has to be fetched once, and that needs the internet.'); }
    return ask('translation', wants);
  }

  async function inEnglish() {
    fill(body, el('p.small', {}, 'One moment: the translation…'));
    try {
      const its = await translated();
      const pick = its.names.length > 1 && el('select', { 'aria-label': 'Which translation', onchange: async e => { await ask('pick_translation', { urn: page.urn, file: e.target.value }); draw(0); } },
        its.names.map(n => el('option', { value: n.file, selected: n.file === its.file }, n.name)));
      fill(body, el('div.small.r-whose', {}, pick || its.name, its.covers && its.covers !== its.wanted && el('p', {}, `It translates ${its.covers} together.`)),
        its.blocks.length ? its.blocks.map(([kind, words]) => el(kind === 'sp' ? 'p.r-sp' : `p.r-e${kind}`, {}, words.map(x => Array.isArray(x) ? el('span.c', { 'data-c': x[0] }) : x)))
          : el('p.lead', {}, 'This translation doesn’t have this page, or doesn’t number it.'), ending());
    } catch (e) { fill(body, app.trouble(e), el('button', { onclick: () => draw(0) }, 'Try again')); }
  }

  // -------------------------------------------------------------- how it looks, and getting about
  function looks() {
    const colour = async to => { by = await ask('colors', { by: to }); await draw(0, body.scrollTop); looks(); };
    const scanned = async on => { scan = on; kept.set('reading-scan', on); await refresh(); looks(); };
    const seen = new Set(page.rows.flatMap(r => r.t).filter(Array.isArray).flatMap(x => x[1].split(' ')));
    const names = { 1: LEVELS.map((n, i) => [`L${i}`, n]), 2: Object.entries(CASES), 3: Object.entries(CLASSES), 0: [] }[by].filter(([k]) => seen.has(k));
    const larger = by => () => { kept.set('reading-size', Math.min(200, Math.max(80, kept.get('reading-size', 100) + by))); letters(); };
    open(el('div.r-head', {}, el('b', {}, 'Colour the words by'), el('button.icon', { 'aria-label': 'Close', onclick: close }, icon('close'))),
      el('div.choice.two', {}, Object.entries(BY).sort((a, b) => (+a[0] || 9) - (+b[0] || 9)).map(([k, name]) => el('button', { 'aria-pressed': String(k === by), onclick: e => doing(e.target, () => colour(k)) }, name))),
      el('div.legend', { 'data-by': by }, names.map(([k, name]) => el('span', {}, el('i.w', { class: `w ${k}` }, '●'), ` ${name}`))),
      page.verse && el('label.tick', {}, el('input', { type: 'checkbox', checked: scan, onchange: e => doing(e.target, () => scanned(e.target.checked)) }), 'Show how the lines scan'),
      el('div.row', {}, el('button', { 'aria-label': 'Smaller letters', onclick: larger(-10) }, 'A−'), el('button', { 'aria-label': 'Larger letters', onclick: larger(10) }, 'A+')));
  }

  async function contents(book) {
    const its = await ask('contents', { urn: page.urn }), found = el('div', { role: 'status' });
    const go = async to => { const at = await ask('go', { urn: page.urn, to, page: page.page }); if (at) jump(at.page, [at.p, at.s], true); else fill(found, el('p.wrong', {}, `There’s no ${to} in this text.`)); };
    const look = async text => {
      fill(found, el('p.small', {}, 'One moment…'));
      const all = await ask('find_in', { urn: page.urn, text });
      fill(found, el('p.small', {}, all.total === 1 ? 'Once' : `${all.total} times${all.total > all.places.length ? `, the first ${all.places.length} here` : ''}`), el('ul.list', {}, all.places.map(x => el('li', {}, el('button', { onclick: () => jump(x.page, [x.p, x.s]) },
        el('span.small', {}, `${x.cite} `), el('span.word', { lang: page.lang }, x.before, el('b', {}, x.it), x.after))))));
    };
    const field = el('input', { type: 'search', 'aria-label': 'A place or a word', placeholder: '2.103, or a word', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'go',
      onkeydown: e => { if (e.key === 'Enter') { const x = field.value.trim(); if (x) (/^[\d.]+[a-e]?$/.test(x) ? go : look)(x).catch(e => fill(found, app.trouble(e))); } } });
    const now = its.parts.findLastIndex(p => p.page <= page.page), at = book ?? now, part = its.parts[at], end = its.parts[at + 1]?.page ?? its.labels.length;
    const pages = its.labels.map((label, n) => [label, n]).slice(part?.page ?? 0, part ? end : undefined);
    open(el('div.r-head', {}, el('b', {}, page.title), el('button.icon', { 'aria-label': 'Close', onclick: close }, icon('close'))), field, found,
      el('div.row', {}, el('button.plain', { onclick: () => app.go({ at: 'learn', urn: page.urn, part: its.parts[at]?.name }) }, 'Words to learn'), el('button.plain', { onclick: () => app.go({ at: 'text', urn: page.urn, title: page.title }) }, 'About this text')),
      its.parts.length > 0 && el('div.books', {}, its.parts.map((p, i) => el('button', { 'aria-pressed': String(i === at), onclick: () => contents(i) }, p.name))),
      el('ul.list.pages', {}, pages.map(([label, n]) => el('li', {}, el('button', { 'aria-current': n === page.page ? 'page' : null, onclick: () => jump(n) }, label, its.done[n] && el('span.good', {}, ' ✓'))))));
    sheet.classList.add('high');
  }

  /** Go to a page, and to a word on it. */
  async function jump(n, place, line = false) {
    const other = place && english;                    // (the place is one in the original)
    if (other) english = false;
    if (n !== page?.page) { left(false); await show(n); } else { close(); if (other) await draw(0); }
    if (!place) return;
    const row = rowAt(place[0]);
    row?.scrollIntoView({ block: 'center' });
    if (line) { row?.classList.add('gone-to'); setTimeout(() => row?.classList.remove('gone-to'), 2500); return; }
    const w = [...row?.querySelectorAll('.w') ?? []].find(x => +x.dataset.s + x.textContent.length > place[1]);
    if (w) tap(place[0], +w.dataset.s);
  }

  // -------------------------------------------------------------- fingers and keys
  let from = null;
  body.addEventListener('touchstart', e => { from = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY, Date.now()] : null; }, { passive: true });
  body.addEventListener('touchend', e => {
    if (!from || !getSelection().isCollapsed) return;
    const dx = e.changedTouches[0].clientX - from[0], dy = e.changedTouches[0].clientY - from[1];
    if (Math.abs(dx) > SWIPE && Math.abs(dx) > 2 * Math.abs(dy) && Date.now() - from[2] < 700) turn(dx < 0 ? 1 : -1);
  }, { passive: true });
  body.addEventListener('click', e => {
    if (!getSelection().isCollapsed) return;
    const w = e.target.closest('.w');
    if (w && !w.classList.contains('on')) tap(+w.closest('.t').dataset.p, +w.dataset.s); else close();
  });
  box.addEventListener('keydown', e => {
    if (e.target.matches('input, textarea, select') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'ArrowRight') turn(1); else if (e.key === 'ArrowLeft') turn(-1); else if (e.key === 'Escape') close();
  });

  const begin = async () => {
    if (!app.ready || page) { if (page) refresh().catch(() => {}); return; }
    try {
      by = await ask('colors');
      await show(state.page ?? (state.part ? (await ask('contents', { urn: state.urn })).parts.find(p => p.name === state.part)?.page : undefined) ?? -1);
      if (state.tapped) { jump(page.page, state.tapped); app.remember({ tapped: null }); }
      const known = Math.round((await ask('known', { urn: state.urn })).cards), last = kept.get('reading', {});
      kept.set('known', { ...kept.get('known', {}), [state.urn]: known });
      if (last.urn === state.urn) kept.set('reading', { ...last, known });
    } catch (e) { fill(body, app.trouble(e)); }
  };
  fill(body, el('p.small', {}, 'One moment…'));
  begin();
  return { title: 'Read', page: [box], whole: true, again: begin };
}
