// The forms of words: what to practise, and a round of questions: name this form, give the form, or fill in the table.
import { app } from './app.js';
import { doing } from './cards.js';
import { greekRow } from './greek.js';
import { el, fill } from './parts.js';
import { languages, over, pick, round } from './practice.js';
import { ask } from './python.js';

const ABOUT = { name: 'You see a form, in a sentence of your texts if there is one, and say what it is. Many can be several things, and any of them is right.',
  give: 'You’re told which form of a word is wanted, and write it.', table: 'A whole table to fill in.' };
const big = its => its[0].toUpperCase() + its.slice(1);
const SHORT = { Nominative: 'Nom.', Genitive: 'Gen.', Dative: 'Dat.', Accusative: 'Acc.', Ablative: 'Abl.', Vocative: 'Voc.', Masculine: 'Masc.', Feminine: 'Fem.', Neuter: 'Neut.' };
/** The name of a row or column, short if the table is wide. */
const short = (t, name) => t.head.length > 2 ? SHORT[name] ?? name : name;

export function forms(state) {
  const body = el('div'), again = async () => {
    if (!app.ready) { fill(body, el('p.small', {}, 'One moment…')); return; }
    try { draw(await ask('forms_choices', { lang: state.lang ?? '' })); app.settled(); } catch (e) { fill(body, app.trouble(e)); }
  };

  function draw(its) {
    let { drill, accents } = its;
    let chosen = new Set(its.chosen);
    const what = el('div'), show = () => fill(what, pick('What to do', its.drills, x => x === drill, x => { drill = x; show(); }), el('p.small.first', {}, ABOUT[drill]),
      el('h2', {}, 'Which forms'), pick('Which forms', { '': 'Everything', ...its.topics }, x => x ? chosen.has(x) : !chosen.size, x => {
        if (!x) chosen = new Set(); else if (chosen.has(x)) chosen.delete(x); else chosen.add(x);
        if (chosen.size === Object.keys(its.topics).length) chosen = new Set();
        show();
      }), drill !== 'name' && its.greek && el('label.tick', {}, el('input', { type: 'checkbox', checked: accents, onchange: e => { accents = e.target.checked; } }), 'Accents and breathings count'));
    show();
    fill(body, languages(its.langs, its.lang, lang => { state.lang = lang; app.remember({ lang }); again(); }), its.there ? [what,
      el('div.row.actions', {}, el('button.primary', { onclick: () => app.go({ at: 'forming', its: { lang: its.lang, drill, topics: [...chosen], accents } }) }, 'Begin'))]
      : [el('p.lead', {}, `This needs the ${its.langs[its.lang]} dictionary and its word forms.`), el('button.primary', { onclick: () => app.go({ at: 'packs' }) }, 'Dictionaries')]);
  }
  again();
  return { title: 'Forms', page: [app.top('Forms'), body], again };
}

/** A table of a word's forms, with the one that was asked standing out. */
export const formTable = (t, lang) => el('table.forms', {}, el('thead', {}, el('tr', {}, el('th'), t.head.map(h => el('th', {}, short(t, h))))),
  el('tbody', {}, t.rows.map(([name, cells]) => el('tr', {}, el('th', {}, short(t, name)), cells.map(([form, lit]) => el('td', { lang, class: lit ? 'lit' : null }, form))))));

export function forming(state) {
  let q = null, chosen = {}, boxes = {}, said = null;
  const begin = () => its.go('begin_forms', state.its, 'Looking for forms…');
  const its = round('Forms', what => {
    if (what.right !== undefined) said = what; else if (what !== q) { q = what; chosen = {}; said = null; }
    boxes = {};
    return q.over ? ended() : { where: [`${q.done} of ${q.of} done`, q.again ? ' · again' : q.before ? ' · you missed this before' : ''], body: [question(), said && told()], ...below() };
  });

  function ended() {
    const them = q.tables ? 'tables' : 'forms';
    if (!q.of) return over('There are none', 'There are no such forms among these words. Choose more to practise.', el('button.primary', { onclick: () => app.leave() }, 'Choose'));
    return over(q.first === q.of ? 'All of them' : 'Done', q.first === q.of ? `You knew all ${q.of} ${them} the first time.` : [`You knew ${q.first} of the ${q.of} ${them} the first time. These come up again:`, el('ul.missed', {}, q.missed.map(m => el('li', { lang: q.lang }, m)))],
      el('button.primary', { onclick: begin }, 'Another round'), el('button.plain', { onclick: () => app.leave() }, 'Close'));
  }

  // ---------------------------------------------------------------- what's asked
  const question = () => [el('div.r-front', { lang: q.lang }, q.form ?? q.lemma), el('p', {}, q.form && ['from ', el('b.word', { lang: q.lang }, q.lemma), q.gloss && ': '], q.gloss), q.drill === 'name' ? [sentence(), rows()] : q.drill === 'give' ? give() : table()];

  const sentence = () => q.sentence && el('div.from', {}, el('p.word', { lang: q.lang }, q.sentence.text.slice(0, q.sentence.start), el('mark', {}, q.sentence.text.slice(q.sentence.start, q.sentence.end)), q.sentence.text.slice(q.sentence.end)), el('p.small', {}, q.sentence.source));

  /** What the rows are, which for a verb depends on its mood. */
  const now = () => q.rows[(said ? said.mood : chosen[q.mood]) ?? ''] ?? q.rows[''];
  const rows = () => now().map(r => el('div.part', {}, el('div.small', {}, r.title), el('div.picks', { role: 'group', 'aria-label': r.title }, r.its.map(([x, name]) => {
    const on = chosen[r.slot] === x, right = said?.right_is[r.slot] === x;
    return el('button', { 'aria-pressed': String(on), disabled: !!said, class: said ? right ? 'right' : on ? 'not' : 'rest' : null, onclick: () => {
      chosen[r.slot] = x;
      if (r.slot === q.mood) { const there = q.rows[x]; for (const k of Object.keys(chosen)) if (!there.some(t => String(t.slot) === String(k) && t.its.some(([y]) => y === chosen[k]))) delete chosen[k]; }
      its.show(q);
    } }, said && (right ? '✓ ' : on ? '✗ ' : ''), big(name));
  }))));

  const box = (key, about, more = {}) => boxes[key] = el('input', { type: 'text', lang: q.lang, 'aria-label': about, autocomplete: 'off', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'done', ...more });
  function give() {
    const field = said ? null : box('it', `The ${q.wanted}`, { onkeydown: e => { if (e.key === 'Enter') check(); } });
    return [el('p.wanted', {}, `Give the ${q.wanted}.`), said ? el('p.word.typed', { class: said.how === 'right' ? 'right' : 'not', lang: q.lang }, typed.it || '—') : [field, q.lang === 'grc' && greekRow(field)]];
  }
  let typed = {};
  function table() {
    const t = q.table, first = [], field = c => { const its = box(c.tag, c.tag); if (!first.length) first.push(its); return its; };
    const grid = el('table.forms.fills', {}, el('thead', {}, el('tr', {}, el('th'), t.head.map(h => el('th', {}, short(t, h))))), el('tbody', {}, t.rows.map(([name, cells]) => el('tr', {}, el('th', {}, short(t, name)), cells.map(c => el('td', { lang: q.lang }, !c.ask ? c.form
      : said ? [typed[c.tag] && el('div', { class: said.cells[c.tag].how === 'right' ? 'right' : 'not' }, typed[c.tag]), said.cells[c.tag].form && el('div.right', {}, said.cells[c.tag].form)] : field(c)))))));
    if (said) return [el('h2', {}, t.title), grid];
    const marks = el('div');
    for (const f of Object.values(boxes)) f.addEventListener('focus', () => q.lang === 'grc' && fill(marks, greekRow(f)));
    return [el('h2', {}, t.title), grid, marks];
  }

  // ---------------------------------------------------------------- and answered
  function told() {
    const card = el('div');
    if (said.card) {
      const both = el('input', { type: 'checkbox' });
      fill(card, el('details.more', {}, el('summary', {}, 'Make a card of it'), el('label.tick', {}, both, 'And one that asks for the form'), el('button', { onclick: e => doing(e.currentTarget, async () => {
        const made = await ask('card_of_form', { both: both.checked });
        fill(card, el('p.small', {}, `${made.cards === 2 ? 'Two cards are' : 'A card is'} in the deck ${made.deck}.`));
        await app.dayNow();
      }) }, 'Add it')));
    }
    return el('div.told', {}, el('h2', { class: said.right ? 'good' : said.heading.startsWith('Now') ? null : 'wrong' }, said.heading), said.said.map(x => el('p', {}, x)), said.table && [el('div.small', {}, said.table.title), formTable(said.table, q.lang)],
      el('p.small', {}, said.kind, said.section && `. A word like it: ${said.section}`), card);
  }

  const ready = () => q.drill === 'name' ? now().every(r => chosen[r.slot]) && (q.mood === null || now().length > 1) : Object.values(boxes).some(b => b.value.trim());
  function check(nothing = false) {
    typed = Object.fromEntries(Object.entries(boxes).map(([k, b]) => [k, b.value]));
    its.go('say_form', { answer: nothing ? null : q.drill === 'name' ? chosen : q.drill === 'give' ? typed.it : typed });
  }
  function below() {
    if (said) { const next = el('button.primary', { onclick: () => its.go('next_form', {}, 'Looking for forms…') }, 'Next'); return { bottom: next, focus: next }; }
    const go = el('button.primary', { disabled: !ready(), onclick: () => check() }, 'Check'), show = el('button', { onclick: () => check(true) }, 'Show me');
    for (const b of Object.values(boxes)) b.addEventListener('input', () => { go.disabled = !ready(); });
    return { bottom: el('div.two', {}, show, go), focus: boxes.it };
  }

  its.page.again = () => { if (app.ready && !its.begun) { its.begun = true; begin(); } };
  its.page.again();
  return its.page;
}
