// Copies of the cards: to keep one elsewhere, to take one to the computer, and to open one from there.
import { app } from './app.js';
import { doing } from './cards.js';
import { sure } from './packs.js';
import { el, fill, kept, size } from './parts.js';
import { ask, send } from './python.js';
import { cards } from './review.js';

const CAME = 'came.db';

export function copies() {
  const given = el('div', { role: 'status' }), taken = el('div', { role: 'status' }), list = el('div');
  const answers = n => `${n.toLocaleString('en')} answer${n === 1 ? '' : 's'}`;

  /** Make one, and offer it: a phone only lets a file go when somebody has just tapped. */
  async function make() {
    const { name, path } = await ask('copy'), file = new File([await send('file', { path })], name, { type: 'application/octet-stream' });
    const done = () => kept.set('copied', Date.now()), share = () => navigator.share({ files: [file] }).then(done, () => { /* (not after all) */ });
    fill(given, el('p.note', {}, `${name}, ${size(file.size)}`), el('div.row', {},
      navigator.canShare?.({ files: [file] }) && el('button.primary', { onclick: share }, 'Share it'),
      el('a.button.primary', { href: URL.createObjectURL(file), download: name, onclick: done }, 'Save the file')));
    show();
  }

  /** Say what's in one, beside what's here, and ask. */
  async function look(name, where) {
    const its = await ask('look_into', { name }), { now } = its;
    if (its.trouble) { fill(where, el('p.wrong', {}, its.trouble)); return; }
    const go = async () => { app.setDay(await ask('go_back', { name })); app.go({ at: 'train', tab: 'train' }); };
    const instead = `On this phone there are ${cards(now.cards)} and ${answers(now.answers)}, which it replaces. A copy of those is made first.`;
    fill(where, el('div.card', {}, el('p', {}, `It has ${cards(its.cards)} and ${answers(its.answers)}. `, now.cards > 0 && instead), el('div.row', {},
      el('button.primary', { onclick: e => now.answers ? sure(e.target, () => doing(e.target, go), 'Really replace them?') : doing(e.target, go) },
        now.cards ? 'Replace the cards here' : 'Use these cards'),
      el('button', { onclick: () => fill(where) }, 'Leave it'))));
    where.scrollIntoView({ block: 'nearest' });
  }

  async function open(e) {
    const blob = e.target.files[0];
    if (!blob) return;
    fill(taken, el('p.small', {}, 'One moment…'));
    try { await send('take', { name: CAME, blob }); await look(CAME, taken); } catch (x) { fill(taken, app.trouble(x)); }
    e.target.value = '';
  }

  function row(c) {
    const where = el('div'), b = el('button', { onclick: () => doing(b, () => look(c.name, where)) }, el('div', {}, c.when),
      el('div.small', {}, `${cards(c.cards)}, ${answers(c.answers)}, ${c.why}`));
    return el('li', {}, b, where);
  }

  async function show() {
    if (!app.ready) return;
    try {
      const its = await ask('copies');
      fill(list, its.length > 0 && el('section', {}, el('h2', {}, 'On this phone'), el('ul.list', {}, its.map(row))));
    } catch (e) { fill(list, app.trouble(e)); }
  }
  show();
  return {
    title: 'Copies of your cards', again: show,
    page: [app.top('Copies of your cards'),
      el('section', {}, el('h2', {}, 'Save a copy'), el('p.lead', {}, 'Keep one outside the app now and then: deleting the app deletes your cards. '
        + 'On your computer, put it in the folder that Settings → Go back to a copy opens, and choose it there.'),
      el('button.primary', { onclick: e => doing(e.target, make) }, 'Make a copy'), given),
      el('section', {}, el('h2', {}, 'Open a copy'), el('p.lead', {}, 'One from your computer (Settings → Back up now) or from another phone. '
        + 'It takes the place of the cards here.'),
      el('label.button', {}, 'Choose a file', el('input.hidden', { type: 'file', onchange: open })), taken), list],
  };
}

/** Days since a copy was saved, or since there was anything to lose. */
export const daysSince = () => { const at = kept.get('copied', 0); return at ? Math.floor((Date.now() - at) / 86400e3) : 0; };
