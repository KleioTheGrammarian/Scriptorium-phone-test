// The panel of a word: what it is, what it means and its card, with its dictionary entry, its place in the translation, and what else it
// could be. It comes up from below, over a text (reader.js) or a sentence (sentences.js).
import { app } from './app.js';
import { doing } from './cards.js';
import { el, fill, icon, langOf } from './parts.js';
import { ask, send } from './python.js';
import { into } from './words.js';

const LANGS = { grc: 'Greek', la: 'Latin' };
const COLORS = { yellow: 'Yellow', green: 'Green', blue: 'Blue', pink: 'Pink' };

/** box: what it's over; body: the part of that with the words, each a .w in a .t; its: { place(): { urn, lang, translated, page }, refresh(),
 * mark(p, s): have a word stand out, and give it, say(text) }. */
export function panel(box, body, { place, refresh, mark, say }) {
  const sheet = el('div.sheet', { hidden: true });
  let here = null;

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
      const its = await ask('word', { urn: place().urn, p, s });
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
      const made = await ask('add_word', { urn: place().urn, p: its.p, s: its.s });
      app.dayNow();
      await refresh();
      await tap(its.p, its.s);
      fill(sheet.querySelector('[role=status]'), el('p.note', {}, `On a card: ${made.front} / ${made.back} `, el('button.plain', { onclick: () => app.go({ at: 'card', card: made.id }) }, 'Change it')));
    };
    const colour = async color => {
      if (its.mark) await ask('change_mark', { mark: its.mark.id, color }); else await ask('mark', { urn: place().urn, start: [its.p, its.s], end: [its.p, its.s + its.form.length], color });
      await refresh();
      await tap(its.p, its.s);
    };
    const high = what => () => { sheet.classList.add('high'); what(more).catch(e => fill(more, app.trouble(e))); };
    open(el('div.r-head', {}, el('span.word.r-form', { lang: place().lang }, its.form), el('button.icon', { 'aria-label': 'The word before', onclick: () => next(-1) }, icon('back')),
      el('button.icon', { 'aria-label': 'The next word', onclick: () => next(1) }, icon('on')), el('button.icon', { 'aria-label': 'Close', onclick: close }, icon('close'))),
    el('p.r-from', {}, its.lemma && ['from ', el('span.word', { lang: langOf(its.lemma) }, its.lemma), its.parse && ' · '], el('span', {}, its.parse), its.fixed && ' (your choice)'),
    its.gloss && el('p.r-gloss', {}, its.gloss),
    app.here[place().lang].length ? el('p.small.r-said', { 'data-level': its.level ?? null }, its.said)
      : el('p.note', {}, `With a ${LANGS[place().lang]} dictionary on your phone, you’d see what it means. `, el('button.plain', { onclick: () => app.go({ at: 'packs' }) }, 'Get one')), status,
    its.mark && el('p.note', { 'data-color': its.mark.color }, its.mark.text || 'Highlighted. ', el('button.plain', { onclick: () => note(its.mark) }, its.mark.text ? 'Change' : 'Write a note'),
      el('button.plain', { onclick: e => doing(e.target, async () => { await ask('unmark', { mark: its.mark.id }); await refresh(); await tap(its.p, its.s); }) }, 'Take it off')),
    el('div.row', {}, its.can && el('button.primary', { onclick: e => doing(e.target, add) }, 'Add a card'), its.card > 0 && el('button', { onclick: () => app.go({ at: 'card', card: its.card }) }, 'Its card'),
      el('button', { onclick: high(box => into(box, its.head)) }, 'Dictionary'), place().translated && el('button', { onclick: high(passage) }, 'In English'),
      its.level !== null && el('button', { onclick: () => app.go({ at: 'places', urn: place().urn, p: its.p, s: its.s }) }, 'In your texts'),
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
    const { p, s } = here, at = { urn: place().urn, p, s }, [its, forms] = await Promise.all([ask('headwords', at), ask('forms', at)]);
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

  /** Write something about a highlight. */
  function note(m) {
    const f = el('textarea', { rows: 4, 'aria-label': 'Your note' });
    f.value = m.text;
    const save = async () => { await ask('change_mark', { mark: m.id, note: f.value }); close(); await refresh(); };
    open(el('div.field', {}, el('label', {}, 'Your note', f)), el('div.row', {}, el('button.primary', { onclick: e => doing(e.target, save) }, 'Save'), el('button', { onclick: close }, 'Close')));
    f.focus();
  }

  async function translated(more = {}) {
    const wants = { urn: place().urn, page: place().page, ...more }, its = await ask('translation', wants);
    if (!its.get) return its;
    try { await send('english', { urn: place().urn }); } catch { throw new Error('the translation has to be fetched once, and that needs the internet.'); }
    return ask('translation', wants);
  }

  return { sheet, open, close, tap, note, swatches, translated, get here() { return here; }, forget() { here = null; } };
}
