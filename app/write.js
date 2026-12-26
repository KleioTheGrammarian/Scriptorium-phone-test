// Writing: change a sentence, join two, or translate one. What's written is shown beside a model answer, and is never called wrong.
import { app } from './app.js';
import { greekRow } from './greek.js';
import { el, fill } from './parts.js';
import { languages, over, pick, round } from './practice.js';
import { ask } from './python.js';

export function writing(state) {
  const body = el('div'), again = async () => {
    if (!app.ready) { fill(body, el('p.small', {}, 'One moment…')); return; }
    try { draw(await ask('writing_choices', { lang: state.lang ?? '' })); app.settled(); } catch (e) { fill(body, app.trouble(e)); }
  };

  function draw(its) {
    let { level } = its, chosen = new Set(its.chosen);
    const what = el('div'), show = () => {
      const those = its.all.filter(([kind, l]) => (!chosen.size || chosen.has(kind)) && (!level || l === level)), done = those.filter(x => x[2]).length;
      fill(what, pick('What to do', { '': 'Everything', ...its.kinds }, x => x ? chosen.has(x) : !chosen.size, x => {
        if (!x) chosen = new Set(); else if (chosen.has(x)) chosen.delete(x); else chosen.add(x);
        if (chosen.size === Object.keys(its.kinds).length) chosen = new Set();
        show();
      }), pick('How hard', { 0: 'Any level', ...its.levels }, x => +x === level, x => { level = +x; show(); }), el('p.small', {}, `${done} of ${those.length} done.`),
      el('div.row.actions', {}, el('button.primary', { onclick: () => app.go({ at: 'write', its: { lang: its.lang, kinds: [...chosen], level } }) }, 'Begin')));
    };
    show();
    fill(body, languages(its.langs, its.lang, lang => { state.lang = lang; app.remember({ lang }); again(); }), what);
  }
  again();
  return { title: 'Writing', page: [app.top('Writing'), body], again };
}

export function write(state) {
  let q = null, said = null, typed = '';
  const its = round('Writing', what => {
    if (what.answer !== undefined) said = what; else if (what !== q) { q = what; said = null; typed = ''; }
    if (q.none) return over('There are none', 'There are no exercises like that.', el('button.primary', { onclick: () => app.leave() }, 'Choose others'));
    const box = el('textarea', { rows: 3, 'aria-label': 'Your answer', placeholder: 'Your answer', lang: q.lang, autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', oninput: e => { typed = e.target.value; } });
    box.value = typed;
    const compare = whole => { typed = box.value; its.go('say_writing', { typed: whole ? typed : '' }); }, next = el('button.primary', { onclick: () => its.go('next_writing') }, 'Next');
    return { where: `${q.done} of ${q.of} done`, body: [el('p.small', {}, `${q.what} · ${q.level} · ${q.section}`), q.task && el('p', {}, q.task), el(`p.sentence${q.english ? '.plainly' : ''}`, { lang: q.english ? null : q.lang }, q.given),
      q.words && el('p', {}, 'With ', el('span.word', { lang: q.lang }, q.words)), said ? told() : [box, q.greek && greekRow(box)]],
    bottom: said ? next : el('div.two', {}, el('button', { onclick: () => compare(false) }, 'Show me'), el('button.primary', { onclick: () => compare(true) }, 'Compare')), focus: said ? next : box };
  });

  const word = x => el('span.word', { lang: q.lang }, x);
  function told() {
    const { answer, missing, others, same, moved, accents } = said, parts = [];
    let at = 0;
    for (const [a, b] of missing) { parts.push(answer.slice(at, a), el('mark', {}, answer.slice(a, b))); at = b; }
    return el('div.told', {}, said.typed && el('p.sentence', { lang: q.lang }, said.typed),
      same ? [el('h2.good', {}, moved ? 'The same words, in another order' : 'That’s it'), moved && el('p.small', {}, 'The order of words is free enough for that to be fine, but it can change what’s stressed.')] : el('h2', {}, said.typed ? 'An answer' : 'The answer'),
      accents.map(([mine, right]) => el('p', {}, 'Only look at the accents of ', word(mine), ': here it’s ', word(right), '.')),
      (!same || moved) && el('p.sentence', { lang: q.lang }, parts, answer.slice(at)), said.typed && !same && el('p.small', {}, 'In colour is what yours doesn’t have. That needn’t be wrong: there may be more ways to say it than are given here.'),
      others.length > 0 && [el('p.small', {}, same && !moved ? 'It could also be' : 'or'), others.map(a => el('p', {}, word(a)))]);
  }

  its.page.again = () => { if (app.ready && !its.begun) { its.begun = true; its.go('begin_writing', state.its); } };
  its.page.again();
  return its.page;
}
