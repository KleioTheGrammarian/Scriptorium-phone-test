// Searching the texts on the phone, for up to three words near each other, and every place with one word.
import { app } from './app.js';
import { el, fill, kept, langOf } from './parts.js';
import { ask, asking } from './python.js';

const LANGS = { grc: 'Greek', la: 'Latin' };
const NEAR = { sentence: 'in one sentence', within: 'within ten words', next: 'next to each other' };
const KINDS = { pos: 'Part of speech', case: 'Case', number: 'Number', gender: 'Gender', tense: 'Tense', mood: 'Mood', voice: 'Voice', person: 'Person', degree: 'Degree' };
const FIRST = 4;                                       // sentences of a text that are shown before somebody asks for the rest

export function search(state) {
  let turn = 0, choices = null;
  state.lang ??= kept.get('library-lang', 'grc');
  state.parts ??= [{ text: '' }];
  const form = el('form', { onsubmit: e => { e.preventDefault(); document.activeElement?.blur(); look(); } }), found = el('div');

  /** One of the words: what's typed, whether just so, and what form of it. */
  function word(p, i) {
    const asked = p.asked ??= {}, chosen = () => [p.exact && 'just as typed', ...Object.entries(asked).map(([k, v]) => choices[k].find(x => x[0] === v)?.[1])].filter(Boolean).join(', ') || 'Any form of it';
    const said = el('summary', {}, chosen()), changed = () => { said.textContent = chosen(); };
    return el('div.part', {}, el('div.row', {}, el('input', { type: 'search', value: p.text, lang: state.lang, 'aria-label': i ? `Word ${i + 1}` : 'A word', placeholder: i ? 'Another word, or only its form' : state.lang === 'la' ? 'ut' : 'λόγος, or logos',
      autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'search', oninput: e => { p.text = e.target.value; } }),
    i > 0 && el('button.icon', { type: 'button', 'aria-label': `Without word ${i + 1}`, onclick: () => { state.parts.splice(i, 1); draw(); } }, '✕')),
    el('details.more', { open: p.open || null, ontoggle: e => { p.open = e.target.open; } }, said,
      el('label.tick', {}, el('input', { type: 'checkbox', checked: !!p.exact, onchange: e => { p.exact = e.target.checked; changed(); } }), 'Just as typed (* is any letters)'),
      el('div.asked', {}, Object.entries(choices).map(([k, its]) => el('select', { 'aria-label': KINDS[k] ?? k, onchange: e => { if (e.target.value) asked[k] = e.target.value; else delete asked[k]; changed(); } },
        el('option', { value: '' }, `${KINDS[k] ?? k}: any`), its.map(([value, name]) => el('option', { value, selected: asked[k] === value }, name)))))));
  }

  async function draw() {
    choices = await ask('can_ask', { lang: state.lang }, true);
    fill(form, state.urn ? el('p.lead', {}, 'In ', el('span.word', {}, state.title), '. ', el('button.plain', { type: 'button', onclick: () => { state.urn = ''; draw(); } }, 'Search all texts'))
      : el('div.choice', {}, Object.entries(LANGS).map(([lang, name]) => el('button', { type: 'button', 'aria-pressed': String(lang === state.lang), onclick: () => { state.lang = lang; for (const p of state.parts) p.asked = {}; draw(); } }, name))),
    state.parts.map(word), state.parts.length > 1 && el('div.row.near', {}, el('select', { 'aria-label': 'How near', onchange: e => { state.near = e.target.value; } }, Object.entries(NEAR).map(([k, name]) => el('option', { value: k, selected: k === state.near }, name))),
      el('label.tick', {}, el('input', { type: 'checkbox', checked: !!state.ordered, onchange: e => { state.ordered = e.target.checked; } }), 'in this order')),
    el('div.row.actions', {}, el('button.primary', {}, 'Search'), state.parts.length < 3 && el('button', { type: 'button', onclick: () => { state.parts.push({ text: '' }); draw(); } }, 'And another word')));
  }

  async function look() {
    const mine = ++turn, { lang, parts, near = 'sentence', ordered = false, urn = '' } = state;
    app.remember({ lang, parts, near, ordered, urn, looked: true });
    if (!parts.some(p => p.text.trim() || Object.keys(p.asked ?? {}).length)) { fill(found); return; }
    await results(found, () => mine === turn, told => asking('search', { lang, near, ordered, urn, parts: parts.map(({ text, exact, asked }) => ({ text, exact, asked })) }, told));
  }

  const again = async () => {
    if (!app.ready) { fill(form, el('p.small', {}, 'One moment…')); return; }
    try { await draw(); if (state.looked) { await look(); app.settled(); } } catch (e) { fill(found, app.trouble(e)); }
  };
  again();
  return { title: 'Search', page: [app.top('Search your texts'), form, found], again: () => { if (!choices) again(); } };
}

/** Every place with the word that somebody tapped in a text. */
export function places({ urn, p, s }) {
  const found = el('div');
  let begun = false;
  const more = el('div'), again = async () => {
    if (!app.ready || begun) return;
    begun = true;
    const its = await results(found, () => true, told => asking('places', { urn, p, s }, told));
    if (its) fill(more, el('button.first', { onclick: () => app.go({ at: 'uses', word: its.said }) }, 'Its family, and how it’s used'));
    app.settled();
  };
  again();
  return { title: 'In your texts', page: [app.top('In your texts'), more, found], again };
}

/** Show what's found, text by text, as it comes. */
async function results(box, still, begin) {
  const said = el('p.small', { role: 'status' }, 'Searching…'), list = el('div'), texts = new Map();
  fill(box, said, list);
  const told = its => {
    if (!still()) return;
    let t = texts.get(its.urn);
    if (!t) { t = { places: [], times: 0, box: el('section') }; texts.set(its.urn, t); list.append(t.box); }
    t.places.push(...its.places);
    t.times = its.times || t.times;
    if (its.times || t.places.length <= FIRST) show(t, its);
  };
  const show = (t, { author, title, urn }) => {
    const all = t.all || t.places.length <= FIRST + 1;
    fill(t.box, el('h2', {}, el('span.word', {}, title), el('span.small', {}, ` ${author}${t.times ? `, ${t.times.toLocaleString('en')}×` : ''}`)), el('ul.list', {}, t.places.slice(0, all ? undefined : FIRST).map(x => el('li', {}, el('button', {
      onclick: () => app.go({ at: 'reader', urn, tapped: [x.p, x.s], tab: 'read' }) }, el('span.small', {}, `${x.cite} `), el('span.word', { lang: langOf(x.text) }, marked(x)))))),
    !all && el('button.plain', { onclick: () => { t.all = true; show(t, { author, title, urn }); } }, `All ${t.places.length}`), t.times > t.places.length && all && el('p.small', {}, 'The rest are only counted.'));
  };
  try {
    const its = await begin(told);
    if (!still()) return;
    said.textContent = its.unknown ? `None of your texts has ${its.unknown}.` : !its.said ? '' : its.total ? `${its.said}: ${its.total.toLocaleString('en')} time${its.total === 1 ? '' : 's'}, in ${texts.size} text${texts.size === 1 ? '' : 's'}.` : `${its.said}: not in your texts.`;
    return its;
  } catch (e) { if (still()) fill(box, app.trouble(e)); }
}

/** A sentence, with the words that were found standing out. */
function marked({ text, words }) {
  const out = [];
  let at = 0;
  for (const [a, b] of words) { out.push(text.slice(at, a), el('b', {}, text.slice(a, b))); at = b; }
  return [...out, text.slice(at)];
}
