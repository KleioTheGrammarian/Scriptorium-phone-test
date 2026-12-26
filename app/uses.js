// A word beyond its entry: its family, and how your texts use it; and the rare words of a text.
import { app } from './app.js';
import { el, fill, langOf, word } from './parts.js';
import { ask, asking } from './python.js';

const go = its => app.go({ at: 'entry', word: its });
const tappable = its => el('button.plain.word', { lang: langOf(its), onclick: () => go(its) }, its);
const several = its => el('p.relatives', {}, its.map(tappable));
const part = (title, ...inside) => el('section', {}, el('h2', {}, title), inside);

/** All of it for one headword. */
export function uses(state) {
  const family = el('div'), used = el('div', {}, el('p.small', {}, 'One moment…')), top = app.top(state.word);
  top.querySelector('h1').classList.add('word');
  let begun = false;
  const again = async () => {
    if (!app.ready || begun) return;
    begun = true;
    try { fill(family, relatives(await ask('family', { word: state.word }, true))); } catch (e) { fill(family, app.trouble(e)); }
    app.settled();
    try { fill(used, inTexts(await asking('used', { word: state.word }))); } catch (e) { fill(used, app.trouble(e)); }
  };
  again();
  return { title: state.word, page: [top, family, used], again };
}

function relatives(its) {
  const out = [];
  if (its.from.length) out.push(part('It comes from', el('p.relatives', {}, its.from.map(o => o.kind === 'prefix' ? el('span.word', {}, `${o.word} `) : [o.kind === 'akin' && el('span.small', {}, 'akin to '), tappable(o.word)]), its.further.map(w => [' ‹ ', tappable(w)]))));
  if (its.made.length) out.push(part('Made from it', several(its.made)));
  if (its.akin.length) out.push(part('Akin to it', several(its.akin)));
  for (const { word: top, words } of its.others) out.push(part(['Also from ', word(top)], several(words)));
  if (its.english.length) out.push(part('In English', its.english.map(x => el('p', {}, word(x.word), `: ${x.english}`))));
  return out.length ? out : el('p.small', {}, 'Nothing is noted of its family.');
}

function inTexts(its) {
  if (!its.times) return its.listed ? part('In your texts', el('p', {}, 'None of them has it.'), catalogue(its)) : part('In your texts', el('p', {}, 'None of them has it.'));
  const share = ({ what, of }) => {
    const all = of.reduce((n, x) => n + x.times, 0);
    return el('p', {}, el('b', {}, what), ': ', of.slice(0, 6).map(x => `${x.name} ${Math.round(100 * x.times / all)} %`).join(', '));
  };
  return [part('In your texts', el('p', {}, `${its.times.toLocaleString('en')} times, ${its.rate} in 10,000 words.`), el('ul.answers', {}, its.uses.map(u => el('li.use', {}, el('span', {}, el('span.word', {}, u.title), el('span.small', {}, ` ${u.author}`)), el('span', {}, `${u.times}×`))))),
    its.shares.length > 0 && part('Its forms', its.shares.map(share)), part(its.shares.length ? 'The commonest of them' : 'Its forms', el('ul.answers', {}, its.forms.map(f => el('li.use', {}, el('span', {}, f.spelt.map((x, i) => [i > 0 && ', ', word(x)]), el('span.small', {}, ` ${f.said}`)), el('span', {}, `${f.times}×`))))),
    its.beside.length > 0 && part('Often beside it', el('p.small', {}, 'More often than chance would have it.'), several(its.beside.map(b => b.word))), its.out_of > 0 && part('In all the texts there are', catalogue(its))];
}

const catalogue = its => el('p', {}, `${its.listed.toLocaleString('en')} of ${its.out_of.toLocaleString('en')} have it${its.most.length ? `. Most often: ${its.most.slice(0, 5).map(m => `${m.author}, ${m.title}`).join('; ')}.` : '.'}`);

/** The rare words of a text. */
export function rare(state) {
  const body = el('div', {}, el('p.small', {}, 'Comparing its words with those of your other texts…'));
  let begun = false;
  const row = w => el('li', {}, el('button', { onclick: () => go(w.word) }, word(w.word), el('span.small', {}, ` ${w.times}×`), el('div.small', {}, w.gloss)));
  const again = async () => {
    if (!app.ready || begun) return;
    begun = true;
    try {
      const its = await asking('rare', { urn: state.urn });
      fill(body, el('p.lead', {}, el('span.word', {}, its.title)), its.few.length > 0 && part('Hardly anywhere else', el('p.small', {}, `In no more than one of a hundred of the other ${its.out_of.toLocaleString('en')} texts there are.`), el('ul.list', {}, its.few.map(row))),
        its.others > 0 && its.only.length > 0 && part('In none of your other texts', el('p.small', {}, 'Those it has most often first.'), el('ul.list', {}, its.only.map(row))), !its.few.length && !its.only.length && el('p', {}, 'It has none.'));
      app.settled();
    } catch (e) { fill(body, app.trouble(e)); }
  };
  again();
  return { title: 'Rare words', page: [app.top('Rare words'), body], again };
}
