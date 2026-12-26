// Greek and Latin together, for those who study both: words to match, a verse to put into the other language, the words that the one gives
// you in the other, two words' forms, the texts that go together, with the Bible in both, and words that only look alike.
import { app } from './app.js';
import { doing } from './cards.js';
import { formTable } from './forms.js';
import { greekRow } from './greek.js';
import { pair } from './packs.js';
import { el, fill, icon, langOf } from './parts.js';
import { pick } from './practice.js';
import { ask } from './python.js';

const FILE = 'greek-latin', NEEDS = 'It has the words of both languages, and the Bible in both. It’s downloaded once and stays on your phone.';
const PARTS = { pairs: ['Match pairs', 'Greek words and the Latin ones they go with', true], verse: ['Translate a verse', 'Greek into Latin, or Latin into Greek', true],
  half: ['Words you half know', 'What your one language gives you in the other', true], beside: ['Forms side by side', 'λέγω and legō, table by table', false],
  models: ['Texts side by side', 'The Bible in both, and Latin with Greek behind it', false], alike: ['Lookalikes', 'Words that look related, and aren’t', false] };
const look = its => el('button.plain.word', { lang: langOf(its), onclick: () => app.go({ at: 'entry', word: its }) }, its);

/** A page that's drawn from what the core says. needs: only once the file with both languages is here, and these too. */
function page(title, begin, needs = false) {
  const body = el('div'), again = async () => {
    if (!app.ready) { fill(body, el('p.small', {}, 'One moment…')); return; }
    const wants = needs ? [FILE, ...needs === true ? [] : needs].filter(n => app.packs.some(p => p.name === n && !p.here)) : [];
    if (wants.length) {
      const box = wants.includes(FILE) ? pair('Greek and Latin', NEEDS, [FILE]) : pair('the lists of texts', 'They say how common each word is.', wants);
      fill(body, box);
      app.watch(box, () => { if (wants.every(n => app.packs.find(p => p.name === n).here)) again(); });
      return;
    }
    try { await begin(body); app.settled(); } catch (e) { fill(body, app.trouble(e)); }
  };
  again();
  return { title, page: [app.top(title), body], again };
}

export function both() {
  return page('Greek and Latin', async body => fill(body, el('ul.list', {}, Object.entries(PARTS).map(([at, [name, about]]) =>
    el('li', {}, el('button.places', { onclick: () => app.go({ at }) }, el('span', {}, el('div', {}, name), el('div.small', {}, about)), icon('on')))))));
}

// ---------------------------------------------------------------- pairs
export function pairs(state) {
  return page('Match pairs', async body => {
    let its, chosen = { greek: '', latin: '' }, wrong = [];
    const start = async () => { its = await ask('begin_pairs', { mine: !!state.mine }); chosen = { greek: '', latin: '' }; draw(); };
    const tap = async (side, word) => {
      if (wrong.length) return;
      chosen = { ...chosen, [side]: chosen[side] === word ? '' : word };
      if (chosen.greek && chosen.latin) {
        const tried = [chosen.greek, chosen.latin];
        its = await ask('match_pair', chosen);
        chosen = { greek: '', latin: '' };
        if (!its.right) { wrong = tried; setTimeout(() => { wrong = []; draw(); }, 900); }
      }
      draw();
    };
    const tile = side => ({ word, done }) => el('button', { lang: side === 'greek' ? 'grc' : 'la', disabled: done, class: `tile ${done ? 'done' : wrong.includes(word) ? 'not' : ''}`, 'aria-pressed': String(chosen[side] === word), onclick: () => tap(side, word) }, word);
    const cards = front => async () => { const n = await ask('cards_of_pairs', { front }); await app.dayNow(); app.say(n.made ? `${n.made} card${n.made === 1 ? '' : 's'} in the deck ${n.deck}.` : `They’re in the deck ${n.deck} already.`); setTimeout(() => app.say(''), 3500); };
    const draw = () => fill(body, pick('Which words', { '': 'Common words', mine: 'Words in my cards' }, x => !!x === !!state.mine, x => { state.mine = !!x; app.remember({ mine: state.mine }); start(); }),
      its.greek.length ? [el('p.small', { role: 'status' }, `${its.greek.filter(x => x.done).length} of ${its.greek.length}${its.wrong ? ` · ${its.wrong} wrong` : ''}`),
        its.over ? [el('ul.pairs', {}, its.pairs.map(p => el('li', { class: p.missed ? 'missed' : null }, look(p.greek), look(p.latin), el('div.small', {}, p.gloss)))),
          el('div.row.actions', {}, el('button.primary', { onclick: e => doing(e.target, start) }, 'Another round')), el('div.row', {}, el('button', { onclick: e => doing(e.target, cards('grc')) }, 'Cards: Greek → Latin'), el('button', { onclick: e => doing(e.target, cards('la')) }, 'Cards: Latin → Greek'))]
          : el('div.board', {}, el('div', {}, its.greek.map(tile('greek'))), el('div', {}, its.latin.map(tile('latin'))))]
        : el('p.lead', {}, 'None of the commonest words is in your cards yet.'));
    await start();
  }, true);
}

// ---------------------------------------------------------------- a verse
const HOW = { same: 'as it is there', form: 'another form', sense: 'another word for it' };
/** Some text with how each of its words does. */
const compared = (text, words, lang) => { let at = 0; return el('p.sentence', { lang }, words.flatMap(([a, b, how]) => { const its = [text.slice(at, a), how ? el('span', { 'data-how': how }, text.slice(a, b)) : text.slice(a, b)]; at = b; return its; }), text.slice(at)); };

export function verse(state) {
  return page('Translate a verse', async body => {
    const from = () => ({ la: 'grc', grc: 'la' })[state.to ?? 'la'];
    async function next(more = {}) {
      Object.assign(state, more);
      app.remember({ to: state.to ?? 'la', book: state.book ?? '' });
      draw(await ask('a_verse', { to: state.to ?? 'la', book: state.book ?? '' }));
    }
    function draw(its) {
      const box = el('textarea', { rows: 3, 'aria-label': 'Your translation', lang: its.to, autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false' }), answer = el('div', { 'aria-live': 'polite' });
      const compare = async () => {
        const got = await ask('compare_verse', { typed: box.value });
        fill(answer, el('h2', {}, 'The Bible'), compared(...got.theirs, got.to), got.yours[0] && [el('h2', {}, 'Yours'), compared(...got.yours, got.to), el('p.small', {}, `You have ${got.right} of its ${got.of} words: `, Object.entries(HOW).map(([how, says], i) => [i > 0 && ', ', el('span', { 'data-how': how }, says)]), '. Yours may be as good: only the words are compared, and not their order.')],
          el('button.plain', { onclick: () => app.go({ at: 'bible', book: its.in, chapter: its.chapter }) }, 'The whole chapter'));
        answer.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      };
      fill(body, pick('Into which language', its.ways, x => x === its.to, to => next({ to })), el('select', { 'aria-label': 'From which book', onchange: e => next({ book: e.target.value }) }, el('option', { value: '' }, 'Any book'), its.books.map(([code, title]) => el('option', { value: code, selected: code === its.book }, title))),
        its.text ? [el('p.small.first', {}, its.name), el('p.sentence', { lang: from() }, its.text), box, its.to === 'grc' && greekRow(box),
          el('div.two.actions', {}, el('button', { onclick: e => doing(e.target, () => next()) }, 'Another'), el('button.primary', { onclick: e => doing(e.target, compare) }, 'Compare')), answer] : el('p.lead', {}, 'There’s no verse of a good length in it. Choose another book.'));
    }
    await next();
  }, true);
}

// ---------------------------------------------------------------- the words you half know
export function half(state) {
  return page('Words you half know', async body => {
    fill(body, el('p.small', {}, 'Looking through your cards…'));
    const its = await ask('half_known', { lang: state.lang ?? 'la' }), picked = new Set(its.words.slice(0, 10).map(w => w.word));
    const add = async () => {
      const made = await ask('learn_half', { lang: its.lang, words: [...picked] });
      await app.dayNow();
      app.say(`${made.made} new card${made.made === 1 ? '' : 's'} in ${made.deck.replaceAll('::', ' › ')}.`);
      setTimeout(() => app.say(''), 3500);
      app.again();
    };
    const button = el('button.primary', { onclick: e => doing(e.target, add) }), count = () => { button.textContent = `Add ${picked.size} card${picked.size === 1 ? '' : 's'}`; button.disabled = !picked.size; };
    count();
    fill(body, pick('Which language', its.langs, x => x === its.lang, lang => { state.lang = lang; app.remember({ lang }); app.again(); }),
      its.total ? [el('p.small.first', {}, `${its.total.toLocaleString('en')} ${its.name} words you haven’t got go with ${its.other} words you know. The commonest first:`),
        el('ul', {}, its.words.map(w => el('li', {}, el('label.tick', {}, el('input', { type: 'checkbox', checked: picked.has(w.word), onchange: e => { picked[e.target.checked ? 'add' : 'delete'](w.word); count(); } }),
          el('span', {}, el('span.word', { lang: its.lang }, w.word), ` ${w.gloss} `, el('div.small', {}, el('span.word', { lang: langOf(w.by) }, w.by), ` · ${w.how}`)))))), el('div.stuck', {}, button)]
        : el('p.lead', {}, `Nothing here yet. It has the ${its.name} words that the ${its.other} words you know give you a start on, so it fills up as you learn ${its.other}.`));
  }, ['catalogue-grc', 'catalogue-la']);
}

// ---------------------------------------------------------------- forms beside each other
export function beside(state) {
  return page('Forms side by side', async body => {
    const show = async (greek, latin) => { Object.assign(state, { greek, latin, table: '' }); draw(await ask('beside', { greek, latin })); app.remember({ greek, latin }); };
    const field = (lang, name, text) => { const f = el('input', { type: 'text', 'aria-label': name, placeholder: name, lang, autocomplete: 'off', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false' }); f.value = text; return f; };
    function draw(its) {
      const greek = field('grc', 'Greek word', its.words.grc), latin = field('la', 'Latin word', its.words.la), tables = el('div');
      const names = [...new Set(its.tables.map(t => t.name))], choose = name => {
        const t = its.tables.find(x => x.name === name);
        fill(tables, names.length > 1 && pick('Which forms', Object.fromEntries(names.map(n => [n, n])), x => x === name, choose), t.note && el('p.small', {}, t.note),
          t.sides.map(s => el('section', {}, el('h2', {}, el('span.word', { lang: s.lang }, s.lemma)), s.table ? [el('p.small', {}, s.table.title), formTable(s.table, s.lang)] : el('p.small', {}, s.none))), t.why && el('p.small', {}, `Lit up: ${t.why}`));
      };
      if (names.length) choose(names[0]); else fill(tables, el('p.lead', {}, its.said));
      fill(body, el('form', { onsubmit: e => { e.preventDefault(); show(greek.value, latin.value); } }, el('div.two', {}, greek, latin), greekRow(greek), el('div.row.actions', {}, el('button.primary', {}, 'Show'), el('select', { 'aria-label': 'Some to begin with', onchange: e => show(...its.suggested[e.target.value]) },
        el('option', { value: '' }, 'Some to begin with'), its.suggested.map(([a, b], i) => el('option', { value: i }, `${a}, ${b}`))))), el('p.small', {}, 'Leave one empty for the usual translation of the other.'), tables);
    }
    draw(await ask('beside', { greek: state.greek ?? '', latin: state.latin ?? '' }));
  });
}

// ---------------------------------------------------------------- texts that go together
export function models() {
  return page('Texts side by side', async body => {
    const its = await ask('models'), open = side => async () => {
      if (!side.here) { app.go({ at: 'text', urn: side.urn }); return; }
      const at = side.cite ? await ask('go', { urn: side.urn, to: side.cite }) : null;
      app.go({ at: 'reader', urn: side.urn, page: at?.page ?? 0, tapped: at ? [at.p, at.s] : null });
    };
    fill(body, el('div.card', {}, el('h2', {}, 'The Bible in Greek and Latin'), el('p', {}, 'Verse by verse. Tap a word, and the one that stands for it is lit.'), el('button.primary', { onclick: () => app.go({ at: 'bible' }) }, 'Open')),
      el('p.small', {}, 'Latin that has a Greek text behind it:'), el('ul', {}, its.map(m => el('li.pack', {}, el('b', {}, m.title), el('p.small', {}, m.note),
        el('div.row', {}, m.sides.map(s => el('button', { onclick: e => doing(e.target, open(s)) }, `${s.name}${s.place ? ` ${s.place}` : ''}`, !s.here && el('span.small', {}, ' · get it'))))))));
  });
}

export function bible(state) {
  return page('The Bible in both', async body => {
    const go = async (book, chapter) => { app.remember({ book, chapter }); draw(await ask('bible', { book, chapter }, true)); scrollTo(0, 0); };
    function draw(its) {
      const said = el('div.stuck.small', { role: 'status', hidden: true }), at = its.chapters.indexOf(its.chapter), box = el('div');
      const tap = async (n, side, start) => {
        const got = await ask('bible_word', { book: its.book, chapter: its.chapter, verse: n, side, start }, true);
        for (const w of box.querySelectorAll('.on')) w.classList.remove('on');
        for (const [s, x] of [[side, start], [1 - side, got.other]]) box.querySelector(`[data-at="${n}.${s}.${x}"]`)?.classList.add('on');
        said.hidden = false;
        fill(said, got.said, got.word && [' ', el('button.plain', { onclick: () => app.go({ at: 'entry', word: got.word }) }, 'Look it up')]);
      };
      const line = (n, side, words) => el('p', { lang: ['grc', 'la'][side] }, words.map(([before, word, start]) => [before, word && el('span.w', { 'data-at': `${n}.${side}.${start}`, onclick: () => tap(n, side, start) }, word)]));
      const turn = by => el('button.icon', { 'aria-label': by < 0 ? 'The chapter before' : 'The next chapter', disabled: !its.chapters[at + by], onclick: () => go(its.book, its.chapters[at + by]) }, icon(by < 0 ? 'back' : 'on'));
      fill(box, its.verses.map((v, n) => el('div.verse', {}, el('span.small', {}, v.cite), line(n, 0, v.greek), line(n, 1, v.latin))));
      fill(body, el('div.asked', {}, el('select', { 'aria-label': 'Book', onchange: e => go(e.target.value, '') }, its.books.map(([code, title]) => el('option', { value: code, selected: code === its.book }, title))),
        el('div.row', {}, turn(-1), el('select', { 'aria-label': 'Chapter', onchange: e => go(its.book, e.target.value) }, its.chapters.map(c => el('option', { value: c, selected: c === its.chapter }, c))), turn(1))), box, said);
    }
    draw(await ask('bible', { book: state.book ?? '', chapter: state.chapter ?? '' }, true));
  }, true);
}

// ---------------------------------------------------------------- and those that don't
export function alike() {
  return page('Lookalikes', async body => {
    const its = await ask('lookalikes', {}, true);
    fill(body, el('p.small', {}, 'These look like one word in two languages. They aren’t, whatever the ancients thought.'), el('ul', {}, its.map(([greek, latin, why]) => el('li.pack', {}, look(greek), look(latin), el('p', {}, why)))));
  });
}
