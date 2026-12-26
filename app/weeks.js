// First weeks: five steps for somebody who's new to a language, from its letters to a page of a real text. The next one is open. A step is
// done when it's been done somewhere in the app, or when somebody ticks it.
import { app } from './app.js';
import { doing } from './cards.js';
import { sure } from './packs.js';
import { el, fill } from './parts.js';
import { languages } from './practice.js';
import { ask } from './python.js';

const CARDS = 'They come as cards, a few new ones a day, and come back just before you’d forget them.';
const ABOUT = {
  letters: { grc: 'Twenty-four letters, half of which you know already. Learn the small ones, with their sounds, and the breathings. The quiz on the alphabet finishes this step.',
    la: 'The letters are ours, but a few were said differently: c is always a k, and v is a w. The quiz on the consonants finishes this step.' },
  words: { grc: `The fifty commonest words are about half of any Greek text. ${CARDS}`, la: `The fifty commonest words are about a third of any Latin text. ${CARDS}` },
  forms: 'The end of a word says what it does in the sentence. Read these tables through once or twice, and tick the step when they look familiar. You needn’t know them by heart: you’ll meet them in every sentence.',
  sentences: 'Whole sentences from the texts on your phone, with no more new words in them than you choose. Tap any word to see what it is, and look at the translation when you’ve had a try.',
  page: 'Slowly, a word at a time: tap any word you don’t know. When you’ve read it, mark the page as finished at the end of it.',
};
const said = (what, lang) => typeof what === 'string' ? what : what[lang];

export function weeks(state) {
  const body = el('div'), again = async () => {
    if (!app.ready) { fill(body, el('p.small', {}, 'One moment…')); return; }
    try { draw(await ask('first_weeks', { lang: state.lang ?? '' })); app.settled(); } catch (e) { fill(body, app.trouble(e)); }
  };

  const table = (t, lang) => el('section', {}, el('h3', {}, t.title), el('p.small', {}, t.about), el('div.wide', {}, el('table.forms', {}, el('thead', {}, el('tr', {}, t.head.map(h => el('th', {}, h)))),
    el('tbody', {}, t.rows.map(([first, ...cells]) => el('tr', { class: first.startsWith('Plural') ? 'plural' : null }, el('th', {}, first), cells.map((c, i) => el('td', { class: !t.section && !i ? 'english' : null, lang: !t.section && !i ? null : lang }, c))))))));

  /** What there is to do in a step: [what a button says, what it does]. */
  function actions(step, its) {
    const { lang, name } = its, go = page => () => app.go(page), { urn, title, here } = its.text;
    const text = here ? [`Read ${title}`, go({ at: 'reader', urn })] : [`Get ${title}`, go({ at: 'text', urn })];
    return { letters: [['Go to the letters', go({ at: 'letters', lang })]],
      words: [its.deck.on ? ['Review', go({ at: 'review' })] : [`Start the ${its.deck.name} deck`, async () => { await ask('begin', { deck: its.deck.name }); await app.dayNow(); await again(); }]],
      forms: [['Practise forms', go({ at: 'forms', lang })]], sentences: [its.texts ? ['Go to the sentences', go({ at: 'sentences', lang })] : text],
      page: [text, [`Other ${name} texts`, go({ at: 'library' })]] }[step.key];
  }

  function draw(its) {
    const tick = (step, on) => async () => { await ask('tick_step', { lang: its.lang, step, on }); await again(); }, next = its.steps.find(s => !s.done)?.key;
    fill(body, languages(its.langs, its.lang, lang => { state.lang = lang; app.remember({ lang }); again(); }),
      el('p.small.first', {}, next ? `From the first letter to a page of real ${its.name}, in five steps. Do them one after another, and tick what you can do already.` : `That’s all five: you can read real ${its.name} now.`),
      its.steps.map((s, i) => el('details.step', { open: s.key === next }, el('summary', {}, el('span', { class: s.done ? 'good' : null }, s.done ? '✓' : i + 1), el('b', {}, s.name), s.want > 0 && !s.done && el('span.small', {}, `${s.have} of ${s.want}`)),
        el('p', {}, said(ABOUT[s.key], its.lang)), s.key === 'forms' && its.tables.map(t => table(t, its.lang)),
        el('div.row', {}, actions(s, its).map(([says, does], k) => el('button', { class: k || s.done ? null : 'primary', onclick: e => doing(e.target, async () => does()) }, says)),
          (!s.done || s.ticked) && el('button.plain', { onclick: e => doing(e.target, tick(s.key, !s.ticked)) }, s.ticked ? 'I can’t do this yet' : s.key === 'page' ? 'I’ve done this' : 'I know these')))),
      el('p.small', {}, el('button.plain', { onclick: e => sure(e.target, () => doing(e.target, async () => { await ask('set', { name: 'first_weeks', value: 0 }); app.leave(); }), 'Hide it? More › Cards brings it back') }, 'Hide First weeks')));
  }
  again();
  return { title: 'First weeks', page: [app.top('First weeks'), body], again };
}
