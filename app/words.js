// Looking words up: the search, and a word's entries.
import { app } from './app.js';
import { el, fill, icon, kept, langOf, word } from './parts.js';
import { ask } from './python.js';

const HINTS = {
  grc: 'λόγος, or logos, or a form: legousi', la: 'rex, or a form: regem', en: 'An English meaning: anger',
};
const LANGS = { grc: 'Greek', la: 'Latin', en: 'English' };
const PAUSE = { grc: 120, la: 120, en: 350 };          // milliseconds without a letter typed before it's looked for

// ---------------------------------------------------------------- the search
export function find(state) {
  let turn = 0, late = 0;
  const list = el('div', { 'aria-live': 'polite' }), field = el('input', {
    type: 'search', 'aria-label': 'Look up a word', autocomplete: 'off', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false',
    enterkeyhint: 'search', maxlength: 60, oninput: () => { clearTimeout(late); late = setTimeout(look, PAUSE[state.lang]); },
    onkeydown: e => { if (e.key === 'Enter') { look(); field.blur(); } },
    onfocus: () => document.body.classList.add('typing'), onblur: () => document.body.classList.remove('typing'),
  });
  field.value = state.text ?? '';
  const choice = el('div.choice', { role: 'group', 'aria-label': 'In which language' }, Object.entries(LANGS).map(([lang, name]) =>
    el('button', { type: 'button', 'data-lang': lang, onpointerdown: e => e.preventDefault(), onclick: () => pick(lang) }, name)));

  function pick(lang) {
    state.lang = lang;
    kept.set('lang', lang);
    for (const b of choice.children) b.setAttribute('aria-pressed', b.dataset.lang === lang);
    field.placeholder = HINTS[lang];
    field.lang = lang;
    look();
  }

  async function look() {
    const mine = ++turn, text = field.value.trim();
    clearTimeout(late);
    app.remember({ text: field.value, lang: state.lang });
    if (!text) { fill(list, lately()); return; }
    if (!app.ready) { fill(list, el('p.small', {}, 'One moment: the dictionaries are being opened.')); return; }       // (again() comes then)
    try {
      const its = state.lang === 'en' ? await ask('english', { text }, true) : await ask('typed', { text, lang: state.lang }, true);
      if (mine === turn) fill(list, state.lang === 'en' ? meanings(its, text) : headwords(its, text, state.lang));
    } catch (e) { if (mine === turn) fill(list, app.trouble(e)); }
  }

  pick(state.lang ?? kept.get('lang', 'grc'));
  return {
    title: 'Look up a word', focus: field, again: look,
    page: [el('div.ask', {}, el('div.top', {}, app.back(), field), choice), list],
  };
}

const row = (head, about, open) => el('li', {}, el('button', { onclick: open }, word(head, 'div.word'), about && el('div.small', {}, about)));

function headwords({ heads, forms }, text, lang) {
  if (!app.here[lang].length) return missing(lang);
  if (!heads.length && !forms.length) {
    return [el('p.lead', {}, `Nothing begins with “${text}”`, app.packs.some(p => p.name.endsWith('-forms') && p.lang === lang && !p.here)
      ? [', and forms of words can’t be looked up yet. ', el('button.plain', { onclick: () => app.go({ at: 'packs' }) }, 'Get the word forms')] : '.')];
  }
  const rows = its => its.map(h => row(h.head, h.gloss, () => app.go({ at: 'entry', word: h.head, ids: h.ids })));
  return el('ul.list', { 'aria-label': 'What there is' }, rows(heads.filter(h => h.whole)), forms.map(f =>
    row(f.head, [word(f.form), ' is a form of it', f.gloss && `: ${f.gloss}`], () => app.go({ at: 'entry', word: f.head, from: f.form }))),
  rows(heads.filter(h => !h.whole)));
}

function meanings(its, text) {
  if (!its.length) return missing();
  if (its.every(d => !d.heads.length)) return [el('p.lead', {}, `No entry’s meaning mentions “${text}”.`)];
  return its.filter(d => d.heads.length).flatMap(d => [el('h2', {}, `${LANGS[d.lang]}, from ${d.name}`),
    el('ul.list', {}, d.heads.map(h => row(h.head, h.gloss, () => app.go({ at: 'entry', word: h.head, dict: d.dict, ids: h.ids }))))]);
}

/** What to say when there's no dictionary to look in. */
export function missing(lang) {
  return [el('div.card', {}, el('h2', {}, lang ? `There’s no ${LANGS[lang]} dictionary on your phone yet` : 'There’s no dictionary on your phone yet'),
    el('p', {}, 'Once it’s downloaded it needs no internet.'), el('button.primary', { onclick: () => app.go({ at: 'packs' }) }, 'Choose dictionaries'))];
}

/** The words looked up lately. */
export function lately() {
  const its = kept.get('lately', []);
  return its.length ? [el('h2', {}, 'Looked up lately'), el('ul.list', {}, its.map(w => row(w.word, w.about, () => app.go({ at: 'entry', word: w.word }))))] : [];
}

/** The first few things that a text is translated by. */
const means = (runs, most) => [...new Set(runs.filter(r => r[1] === 'tr').map(r => r[0].trim().replace(/[,.:;]+$/, '')))].slice(0, most).join(', ');

function remember(its) {
  if (its.entries.length) kept.set('lately', [{ word: its.word, about: its.gloss }, ...kept.get('lately', []).filter(w => w.word !== its.word)].slice(0, 12));
}

// ---------------------------------------------------------------- an entry
const GREEK_WORD = /[Ͱ-Ͽἀ-῿][Ͱ-Ͽἀ-῿̀-ͯ᾽’'ʼ]*/g, LATIN_WORD = /\p{Script=Latin}[\p{Script=Latin}\p{M}]*/gu;
const GREEK = new Set(['g', 'gb', 'noteg']);           // styles that are in Greek
const LATIN = new Set(['la', 'lab', 'lh']);            // and in Latin: every word can be tapped, as every Greek one can

export function entry(state) {
  const body = el('div', {}, el('p.small', {}, 'One moment…')), title = el('h1.head', { tabindex: -1, lang: 'grc' }, state.word), chips = el('div');
  (async () => {
    try {
      await app.begun;
      const its = await ask('entry', { word: state.word, d: state.dict ?? '', ids: state.ids ?? null }, true);
      if (!body.isConnected && !title.isConnected) return;
      title.textContent = its.entries[0]?.head ?? its.word;
      title.lang = its.lang;
      fill(chips, others(state, its));
      fill(body, drawn(its, state));
      remember(its);
      app.settled();
    } catch (e) { fill(body, app.trouble(e)); }
  })();
  return { title: state.word, focus: title, page: [el('div.top', {}, app.back(), title, app.finder()), chips, body] };
}

/** A word's entry in a box of another page: the reader's sheet. The words in it can be tapped there too. */
export async function into(box, word) {
  fill(box, el('p.small', {}, 'One moment…'));
  try {
    const its = await ask('entry', { word }, true);
    fill(box, its.name && el('p.small', {}, its.name), drawn(its, { word }, true));
  } catch (e) { fill(box, app.trouble(e)); }
}

/** The dictionaries that have the word, to change between. */
function others(state, its) {
  if (!its.also.length) return its.name ? [el('p.small.which', {}, its.name)] : [];
  const all = [{ dict: its.dict, name: its.name }, ...its.also].sort((a, b) => a.dict < b.dict ? -1 : 1);
  return [el('div.choice', { role: 'group', 'aria-label': 'Dictionary', style: { 'margin-bottom': '1rem' } }, all.map(d =>
    el('button', { 'aria-pressed': String(d.dict === its.dict), onclick: () => app.swap({ at: 'entry', word: its.entries[0]?.head ?? its.word, dict: d.dict }) }, d.name)))];
}

function drawn(its, state, inside = false) {
  if (!app.here[its.lang].length) return missing(its.lang);
  const out = [], from = state.from ?? (its.forms.length ? its.word : ''), go = head => () => app.go({ at: 'entry', word: head });
  if (from && its.entries.length) {
    const more = its.forms.slice(1, 5);
    out.push(el('p.note', {}, word(from), ' is a form of ', word(its.entries[0].head), more.length > 0 && ['. It could also be from ',
      more.map((h, i) => [i > 0 && ', ', el('button.plain.word', { lang: its.lang, onclick: go(h) }, h)])], '.'));
  }
  if (!its.entries.length) {
    const of = its.of.filter(h => h !== its.word);
    out.push(el('p.lead', {}, of.length > 0 && [word(its.word), ' is a form of ', of.map((h, i) => [i > 0 && ' or ', word(h)]), '. '],
      `${its.name} has no entry for ${of.length > 1 ? 'them' : 'it'}`, /^\p{Lu}/u.test(of[0] ?? its.word) && ', as it leaves out most names', '.'));
    if (its.near.length) out.push(el('h2', {}, 'Close to it'), el('ul.list', {}, its.near.map(h => row(h, '', go(h)))));
    return out;
  }
  if (!inside) out.push(el('div.row.actions', {}, el('button', { onclick: async e => {
    e.target.disabled = true;
    try {
      const got = await ask('offer', { word: its.entries[0].head });
      app.go(got.have ? { at: 'card', card: got.have } : { at: 'card', ...got });
    } catch (x) { app.say(x.message); }
    e.target.disabled = false;
  } }, 'Make a card'), el('button', { onclick: () => app.go({ at: 'uses', word: its.entries[0].head }) }, 'Family and use')));
  for (const e of its.entries) {
    const parts = e.senses.map((s, i) => el('div.sense', { style: { '--deep': Math.min(s.level, 3) } },
      s.label && el('span.n', {}, s.label), text(s.runs, its.lang, !i)));
    const article = el('article.entry', { onclick: tapped }, parts);
    if (e.senses.length > 7) out.push(outline(e.senses, parts));
    out.push(article);
  }
  if (its.across) out.push(el('p.across', {}, `${its.across.name}: `, its.across.words.map((w, i) => [i > 0 && ', ', el('button.plain.word', { lang: langOf(w), onclick: go(w) }, w)])));
  return out;
}

/** A long entry's meanings, one line each, to go to. */
function outline(senses, parts) {
  const rows = senses.map((s, i) => {
    const about = means(s.runs, 4) || s.runs.map(r => r[0]).join('').trim().slice(0, 60);
    return s.label && about && el('button', { style: { '--deep': Math.min(s.level, 3) }, onclick: () => parts[i].scrollIntoView() },
      el('span.n', {}, s.label), el('span', {}, about));
  });
  return el('details.outline', {}, el('summary', {}, `${rows.filter(Boolean).length} meanings, at a glance`), rows);
}

/** An entry's text in its styles. Greek and Latin are marked as what they are. */
function text(runs, lang, first) {
  return runs.map(([t, style], i) => {
    if (!style) return t;
    const its = GREEK.has(style) ? 'grc' : LATIN.has(style) || style === 'f' ? 'la' : style === 'h' ? lang : null;
    return el(`span.${style}${style === 'h' && first && !i ? '.h1' : ''}`, { lang: its }, t);
  });
}

/** The word under a finger, if it's Greek or Latin, with the place where it stands. */
function under(x, y) {
  const at = document.caretPositionFromPoint?.(x, y) ?? document.caretRangeFromPoint?.(x, y), node = at?.offsetNode ?? at?.startContainer;
  if (node?.nodeType !== Node.TEXT_NODE) return null;
  const offset = at.offset ?? at.startOffset, its = node.parentElement, latin = LATIN.has(its.classList[0]) || its.matches('.h[lang=la]');
  for (const m of node.data.matchAll(latin ? LATIN_WORD : GREEK_WORD)) {
    if (offset < m.index || offset > m.index + m[0].length) continue;
    const range = new Range();
    range.setStart(node, m.index);
    range.setEnd(node, m.index + m[0].length);
    if ([...range.getClientRects()].some(r => x > r.left - 6 && x < r.right + 6 && y > r.top - 6 && y < r.bottom + 6)) return { text: m[0], range };
  }
  return null;
}

function tapped(e) {
  if (!getSelection().isCollapsed) return;             // (somebody is marking some of it, to copy)
  const its = under(e.clientX, e.clientY);
  if (!its || its.text.length < 2) return;
  if (window.Highlight) { CSS.highlights.set('tapped', new Highlight(its.range)); setTimeout(() => CSS.highlights.delete('tapped'), 600); }
  app.go({ at: 'entry', word: its.text });
}
