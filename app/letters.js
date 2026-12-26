// The letters of Greek and Latin: how each was said, and a quiz, a group at a time.
import { app } from './app.js';
import { el, fill } from './parts.js';
import { choices, languages, over, round } from './practice.js';
import { ask } from './python.js';

const big = its => its[0].toUpperCase() + its.slice(1);

export function letters(state) {
  const body = el('div'), again = async () => {
    if (!app.ready) { fill(body, el('p.small', {}, 'One moment…')); return; }
    try { draw(await ask('letters', { lang: state.lang ?? '' })); app.settled(); } catch (e) { fill(body, app.trouble(e)); }
  };

  function draw(its) {
    const choose = lang => { state.lang = lang; app.remember({ lang }); again(); };
    fill(body, languages(its.langs, its.lang, choose), el('p.small.first', {}, its.about), its.groups.map(g => {
      const told = el('div', { 'aria-live': 'polite' }), tiles = el('div.tiles', {}, g.letters.map(x => el('button', { lang: its.lang, 'aria-label': `${x.shown}, ${x.name}`, 'aria-expanded': 'false', onclick: e => {
        const on = e.currentTarget.getAttribute('aria-expanded') === 'true';
        for (const b of tiles.children) b.setAttribute('aria-expanded', 'false');
        e.currentTarget.setAttribute('aria-expanded', String(!on));
        fill(told, !on && about(x, its));
      } }, x.shown)));
      return el('section', {}, el('div.row.between', {}, el('h2', {}, g.name), g.quiz && el('button', { onclick: () => app.go({ at: 'quiz', lang: its.lang, group: g.key }) }, 'Quiz me')), g.about && el('p.small', {}, g.about), tiles, told);
    }));
  }
  again();
  return { title: 'Letters', page: [app.top('Letters'), body], again };
}

/** All there is to say of a letter. */
const about = (x, its) => el('div.card', {}, el('div.head', { lang: its.lang }, x.shown), el('p.small', {}, x.name), el('p', {}, `${big(x.like)}.`), x.more && el('p', {}, x.more),
  x.often && el('p', {}, el('b', {}, `${its.often}: `), `${x.often}.`), x.example && el('p', {}, el('b.word', { lang: its.lang }, x.example), ` ${x.meaning}`), x.ipa && el('p.small', {}, `In phonetic letters: ${x.ipa}`));

export function quiz(state) {
  const go = group => { app.remember({ group }); its.go('quiz_letters', { lang: state.lang, group }); };
  const its = round('Letters', q => {
    const x = q.letter;
    if (!x) {
      return over(q.first === q.of ? 'You know them all' : 'Done', q.first === q.of ? `All ${q.of}, the first time.` : `You knew ${q.first} of the ${q.of} the first time. Once more tomorrow, and they’ll stay.`,
        q.next && el('button.primary', { onclick: () => go(q.next.key) }, q.next.name), el('button', { onclick: () => go(q.group) }, 'Again'), el('button.plain', { onclick: () => app.leave() }, 'Close'));
    }
    const next = q.answer && el('button.primary', { onclick: () => its.go('next_letter') }, 'Next');
    return {
      where: `${q.name} · ${q.done} of ${q.of}`, bottom: next, focus: next,
      body: [el('div.r-front.large', { lang: q.lang }, x.shown), el('p.small', {}, q.marks ? 'What does it mean?' : 'How is it said?'), choices(q.choices, q.answer, x.like, choice => its.go('say_letter', { choice }), big),
        q.answer && el('p.small', {}, `${x.name}. ${x.more}`)],
    };
  });
  its.page.again = () => { if (app.ready && !its.begun) { its.begun = true; go(state.group); } };
  its.page.again();
  return its.page;
}
