// The exercises: the list of them, and what they have in common. Each begins with a question at once, so that a few minutes are enough,
// and has the whole screen, as reviewing does. What comes of an answer is worked out by the core, as on a computer.
import { app } from './app.js';
import { el, fill, icon } from './parts.js';
import { ask, asking } from './python.js';

// { its page: [its picture, its name, what it's about] }
const ALL = {
  weeks: ['today', 'First weeks', 'New to Greek or Latin? Five steps to a page of a real text'],
  sentences: ['read', 'Sentences', 'Whole ones from your texts, with words you know'],
  forms: ['forms', 'Forms', 'Name them, give them, or fill in a table'],
  writing: ['pen', 'Writing', 'Change a sentence, join two, or translate one'],
  scansion: ['scan', 'Scansion', 'Lines of verse to mark long and short'],
  letters: ['letters', 'Letters', 'How each is said, and a quiz'],
  both: ['both', 'Greek and Latin', 'The two together: words, forms and texts'],
};

let some = {};                                         // of those that aren't for everybody, which are shown

/** The list, for the Train page. */
export function exercises() {
  const list = el('ul.list'), draw = () => fill(list, Object.entries(ALL).filter(([at]) => some[at] ?? !['weeks', 'both'].includes(at)).map(([at, [picture, name, about]]) =>
    el('li', {}, el('button.places', { onclick: () => app.go({ at }) }, icon(picture), el('span', {}, el('div', {}, name), el('div.small', {}, about)), icon('on')))));
  draw();
  if (app.ready) ask('exercises').then(its => { if (JSON.stringify(its) !== JSON.stringify(some)) { some = its; draw(); } }).catch(() => { /* (then those aren't shown) */ });
  return el('section', {}, el('h2', {}, 'Practice'), list, el('p.small', {}, 'Nothing here changes when your cards are due.'));
}

/** The languages to choose from, if there's more than one: { code: name }. */
export const languages = (its, lang, choose) => Object.keys(its).length > 1 && el('div.choice', { role: 'group', 'aria-label': 'Language' },
  Object.entries(its).map(([code, name]) => el('button', { 'aria-pressed': String(code === lang), onclick: () => code !== lang && choose(code) }, name)));

/** A row of things to choose from, one or several of them pressed. */
export const pick = (title, its, on, choose) => el('div.picks', { role: 'group', 'aria-label': title }, Object.entries(its).map(([key, name]) =>
  el('button', { 'aria-pressed': String(on(key)), onclick: () => choose(key) }, name)));

/** A page for a round of questions. go(what, its) asks the core for something and draws what it says; draw(its) says what to show then:
 * { where: how far it is, body, bottom }. */
export function round(title, draw) {
  const box = el('div.review'), where = el('span.small.r-where'), card = el('div.r-card.asks', { 'aria-live': 'polite' }), bottom = el('div.r-bottom');
  fill(box, el('div.r-top', {}, el('button.icon', { 'aria-label': 'Stop', onclick: () => app.leave() }, icon('close')), where), card, bottom);
  let busy = false, now = null;
  const its = {
    page: { title, page: box, whole: true },
    /** Show something, or what the core said last once more. */
    show(what = now) {
      now = what;
      const said = draw(what);
      fill(where, said.where ?? '');
      fill(card, said.body);
      fill(bottom, said.bottom ?? '');
      card.scrollTop = 0;
      (said.focus || null)?.focus({ preventScroll: true });
    },
    wait: text => { fill(card, el('p.small', {}, text)); fill(bottom); },
    async go(what, more = {}, long = '') {
      if (busy) return;
      busy = true;
      if (long) its.wait(long);
      try { const said = await (long ? asking(what, more, sofar => sofar?.say && its.wait(sofar.say)) : ask(what, more)); if (box.isConnected || !now) its.show(said); } catch (e) { fill(card, app.trouble(e)); }
      busy = false;
    },
  };
  its.wait('One moment…');
  return its;
}

/** Answers to choose from; once one has been chosen, what's right. more(choice): how it's written. */
export const choices = (its, answer, right, choose, more = x => x) => el('div.choices', {}, its.map(c => el('button', {
  class: answer ? c === right ? 'right' : c === answer ? 'not' : 'rest' : null, disabled: !!answer, onclick: () => choose(c) }, answer && (c === right ? '✓ ' : c === answer ? '✗ ' : ''), more(c))));

/** The end of a round: how it went, and what could come next. */
export const over = (title, says, ...buttons) => ({ body: el('div.r-over', {}, el('h1', { tabindex: -1 }, title), el('p.lead', {}, says)), bottom: el('div.stack', {}, buttons) });
