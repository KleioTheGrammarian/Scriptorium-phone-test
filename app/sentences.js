// Whole sentences from somebody's own texts, in which they know every word, or all but one, two or three: which to read, then one after
// another, each word to tap, with room for a translation and the published one to compare it with; and the translations they've written.
import { app } from './app.js';
import { doing } from './cards.js';
import { sure } from './packs.js';
import { panel } from './panel.js';
import { el, fill, langOf } from './parts.js';
import { languages, over, pick, round } from './practice.js';
import { ask, asking, send } from './python.js';

const NEW = ['None', 'One', 'Two', 'Three'];
const HAS = ['no words that are new to you', 'just one word that’s new to you', 'two words that are new to you', 'three words that are new to you'];
const number = n => n.toLocaleString('en');

export function sentences(state) {
  const body = el('div'), again = async () => {
    if (!app.ready) { fill(body, el('p.small', {}, 'One moment…')); return; }
    try { draw(await asking('sentences_choices', { lang: state.lang ?? '' }, its => fill(body, el('p.small', { role: 'status' }, its.say)))); app.settled(); } catch (e) { fill(body, app.trouble(e)); }
  };

  function draw(its) {
    const what = el('div'), choose = async more => {
      try { Object.assign(its, await ask('choose_sentences', { new: its.new, kind: its.kind, origin: its.from, ...more })); show(); } catch (e) { fill(what, app.trouble(e)); }
    };
    const show = () => fill(what, el('h2', {}, 'Words that are new to you'), pick('Words that are new to you', NEW.map((n, i) => `${n} · ${number(its.counts[i])}`), i => +i === its.new, i => choose({ new: +i })),
      pick('Prose or verse', { '': 'Prose and verse', prose: 'Prose', verse: 'Verse' }, x => x === its.kind, kind => choose({ kind })),
      el('div.field', {}, el('label', {}, 'From', el('select', { onchange: e => choose({ origin: e.target.value }) }, its.places.map(([x, name]) => el('option', { value: x, selected: x === its.from }, name))))),
      its.few && el('p.small', {}, `There ${its.counts[its.new] === 1 ? 'is only one' : its.counts[its.new] ? `are only ${its.counts[its.new]}` : 'are none'} with ${HAS[its.new]}. ${its.new < 3 ? 'Allow more new words, or add' : 'Add'} more texts or cards, and there are more.`),
      el('div.row.actions', {}, el('button.primary', { disabled: !its.counts[its.new], onclick: () => app.go({ at: 'sentence', lang: its.lang, first: {} }) }, 'Begin'),
        its.mine > 0 && el('button', { onclick: () => app.go({ at: 'translated' }) }, `Your translations · ${number(its.mine)}`)));
    show();
    fill(body, languages(its.langs, its.lang, lang => { state.lang = lang; app.remember({ lang }); again(); }), its.places.length > 1 ? what
      : [el('p.lead', {}, 'The sentences come from the texts on your phone, and there are none in this language yet.'), el('button.primary', { onclick: () => app.go({ at: 'library' }) }, 'Library')],
      its.trouble && el('p.wrong', {}, `Your texts couldn’t all be gone through: ${its.trouble}`));
  }
  again();
  return { title: 'Sentences', page: [app.top('Sentences'), body], again };
}

export function sentence(state) {
  let now = null, since = 0, english = null, own = '', keeping = 0, box = null;
  const its = round('Sentences', what => {
    if (what !== now) { now = what; since = Date.now(); english = null; own = what.mine ?? ''; }
    box = null;
    back.hidden = !what.past;
    at.hidden = !what.urn;
    if (what.none) {
      return what.counts[what.new] ? over('All of them', 'You’ve translated every one of these.', el('button.primary', { onclick: () => app.leave() }, 'Choose others'))
        : over('There are none', `None of your texts has a sentence with ${HAS[what.new]}.`, el('button.primary', { onclick: () => app.leave() }, 'Choose others'));
    }
    box = el('textarea', { rows: 2, 'aria-label': 'Your translation', placeholder: 'Your translation, if you’d like to try', oninput: () => { own = box.value; clearTimeout(keeping); keeping = setTimeout(keep, 700); }, onchange: keep });
    box.value = own;
    return { where: what.source, body: [el('p.sentence', { lang: what.lang, 'data-verse': String(what.verse), 'data-by': 1 }, words(what)), box, answers],
      bottom: el('div.two', {}, el('button', { disabled: !!english, onclick: e => doing(e.target, () => compare(e.target)) }, 'In English'), el('button.primary', { onclick: next }, 'Next')) };
  });
  const frame = its.page.page, card = frame.querySelector('.r-card'), answers = el('div.beneath');
  const back = el('button.plain', { hidden: true, onclick: e => doing(e.target, async () => { await keep(); await its.go('sentence_before'); }) }, 'Back'), at = el('button.plain', { hidden: true, onclick: e => doing(e.target, open) }, 'Open');
  card.removeAttribute('aria-live');
  frame.querySelector('.r-top').append(back, at);

  /** The sentence, with every word to tap and those that are new standing out. */
  function words({ text, words }) {
    const out = [];
    let at = 0;
    for (const w of words) {
      out.push(text.slice(at, w.a), el('span.t', { 'data-p': w.p }, el('span.w', { class: w.new ? `w new L${w.level}` : 'w', 'data-s': w.s }, text.slice(w.a, w.b))));
      at = w.b;
    }
    return [...out, text.slice(at)];
  }

  // ---------------------------------------------------------------- a word that's tapped
  const word = panel(frame, card, {
    place: () => ({ urn: now.urn, lang: now.lang, translated: now.translated, page: 0 }),
    /** Its card or how it's read has changed: only the words are drawn anew, so nothing that's open goes. */
    async refresh() {
      const { words: known } = await ask('sentence_now');
      if (known) { now.words = known; fill(card.querySelector('.sentence'), words(now)); }
    },
    mark(p, s) {
      card.querySelector('.on')?.classList.remove('on');
      const w = card.querySelector(`.t[data-p="${p}"] .w[data-s="${s}"]`);
      w?.classList.add('on');
      return w;
    },
    say: text => app.say(text),
  });
  frame.append(word.sheet);
  card.addEventListener('click', e => {
    const w = e.target.closest('.w');
    if (w && !w.classList.contains('on')) word.tap(+w.closest('.t').dataset.p, +w.dataset.s); else if (!e.target.closest('textarea')) word.close();
  });

  // ---------------------------------------------------------------- in English
  async function keep() {
    clearTimeout(keeping);
    if (now && !now.none && own !== now.mine) { now.mine = own; await ask('keep_sentence', { mine: own }); }
  }

  async function compare(button) {
    await keep();
    const wait = text => fill(answers, el('p.small', { role: 'status' }, text));
    wait('One moment…');
    let said = await asking('compare_sentence', {}, x => x?.say && wait(x.say));
    if (said.get) {
      wait('Fetching the translation. That’s only once…');
      try { await send('english', { urn: now.urn }); said = await asking('compare_sentence', {}, x => x?.say && wait(x.say)); } catch { said = { ...said, blocks: [], said: 'The translation has to be fetched once, and that needs the internet.', get: null, again: true }; }
    }
    english = said.again ? null : said;
    button.disabled = !!english;
    fill(answers, told(said));
    (answers.querySelector('mark') ?? answers.firstChild).scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  const told = said => [el('h2', {}, said.name ? 'The published translation' : 'In English'), said.said && el('p.small', {}, said.said),
    said.blocks?.map(b => el('p.published', {}, b.map(([text, yours]) => yours ? el('mark', {}, text) : text))), said.name && el('p.small', {}, said.name),
    said.words.length > 0 && [el('h2', {}, 'Word by word'), el('dl.each', {}, said.words.map(w => [el('dt', { lang: now.lang }, w.form), el('dd', {}, w.gloss, el('div.small', {}, w.lemma && ['from ', el('span', { lang: langOf(w.lemma) }, w.lemma), w.parse && ' · '], w.parse))]))]];

  // ---------------------------------------------------------------- one after another
  async function next() {
    const seconds = (Date.now() - since) / 1000;
    word.close();
    try { await keep(); } catch (e) { app.say(e.message); }
    fill(answers);
    await its.go('next_sentence', { seconds });
  }

  async function open() { await keep(); const at = await ask('sentence_place'); if (at) app.go({ at: 'reader', urn: at.urn, page: at.page, tapped: [at.p, at.s] }); }

  let begun = false;
  const begin = async () => {
    if (!app.ready || begun) return;
    begun = true;
    await its.go('sentences_on', { lang: state.lang ?? '', ...state.first && { fresh: true, ...state.first } }, 'Looking for sentences…');
    app.remember({ first: null });
  };
  begin();
  return { ...its.page, again: begin };
}

/** The sentences somebody has translated. */
export function translated() {
  const list = el('div'), draw = all => fill(list, all.length ? el('ul', {}, all.map(its => el('li.pack', {}, el('p.quote', { lang: its.lang }, its.text), el('p', {}, its.mine), el('p.small', {}, `${its.source} · ${its.when}`),
    el('div.row', {}, el('button', { onclick: () => app.go({ at: 'sentence', lang: its.lang, first: { number: its.id } }) }, 'Open'),
      el('button', { onclick: e => sure(e.target, () => doing(e.target, async () => draw(await ask('forget_sentence', { number: its.id })))) }, 'Delete')))))
    : el('p.lead', {}, 'What you write under a sentence is kept here.'));
  const again = async () => { if (app.ready) { try { draw(await ask('my_sentences')); app.settled(); } catch (e) { fill(list, app.trouble(e)); } } };
  again();
  return { title: 'Your translations', page: [app.top('Your translations'), list], again };
}
