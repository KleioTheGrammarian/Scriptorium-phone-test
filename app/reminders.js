// The Android app (the folder `android`): Chrome shows this same page in it, without its own bars, and it adds what a page can't do: cards
// that come by themselves, a reminder when some are due, and a widget. The two talk through a port that Chrome opens when the page has
// loaded. The Android side can't see the cards, so the page hands it the next ones, and how many there'll be on the coming days. It says
// how things stand there, and what has been answered. Turning something on is a link that Android opens, so that it can ask whether it may.
import { app } from './app.js';
import { el, fill, kept } from './parts.js';
import { ask } from './python.js';

const PACKAGE = 'org.languagescriptorium.app', LOTS = [1, 2, 3, 5];
const PACE = { 15: ['15 min', '15 minutes'], 30: ['30 min', 'half hour'], 60: ['1 hour', 'hour'], 120: ['2 hours', 'two hours'] };
let port = null, sent = '', given = [], taking = null, last = 0;
let remind = null, pop = null;                         // how they stand: { on, at: "18:00", allowed } and { on, every, cards, from, to, lock, allowed }

/** Whether the page is in the Android app. */
export const inAndroid = () => !!port;
const link = (what, more = {}) => `intent://${what}?${new URLSearchParams(more)}#Intent;scheme=scriptorium;package=${PACKAGE};end`;

addEventListener('message', ({ source, ports: [its] }) => {
  if (!its || source) return;                          // (it has a source if it's from another page)
  port = its;
  sent = '';
  port.onmessage = ({ data }) => {
    let said;
    try { said = JSON.parse(data); } catch { return; }
    ({ reminders: remind = remind, popups: pop = pop, answers: given = given } = said);
    if (said.shared) { port.postMessage('{"got": true}'); app.shared(said.shared); }
    if (remind) kept.set('remind', remind.at);
    app.reminded();
    tellAhead();
  };
  tellAhead();
  app.reminded();
});

/** Save the answers given in the pop-ups, and tell the Android side that they're safe. */
async function takeAnswers() {
  const its = given;
  given = [];
  if (!its.length) return;
  const day = await ask('popped', { answers: its.map(([, card, rating, at]) => [card, rating, at]) });
  last = Math.max(last, its.at(-1)[0]);
  port?.postMessage(JSON.stringify({ took: last }));
  app.answered(day);
}

/** Take what's been answered in the pop-ups, and tell the Android side what's next, if that has changed. One after the other. */
export function tellAhead() {
  taking = (taking ?? Promise.resolve()).then(async () => {
    if (!port || !app.ready) return;
    await takeAnswers();
    const due = await ask('ahead', { at: remind?.at ?? kept.get('remind', '18:00') }), cards = pop?.on ? await ask('pop_ups') : '';
    // (the first number is for now, and the time beside it is always another)
    const same = JSON.stringify([due.map(([, n]) => n), remind?.at, last, cards.replaceAll(/\x1f\d{9,}\x1f/g, '')]);
    if (same === sent) return;
    sent = same;
    port?.postMessage(JSON.stringify({ due, cards, knows: last, retry: app.retry }));
  }).catch(() => { /* (it's told the next time) */ });
  return taking;
}

// ---------------------------------------------------------------- the page
/** A row of choices, one of them pressed: { node, value }. */
function choice(title, its, value, changed) {
  const out = { value, node: el('div.choice', { role: 'group', 'aria-label': title }, its.map(([v, says]) => el('button', { type: 'button', 'data-value': v, onclick: () => { out.value = v; mark(); changed(); } }, says))) };
  const mark = () => { for (const b of out.node.children) b.setAttribute('aria-pressed', String(b.dataset.value === String(out.value))); };
  mark();
  return out;
}
const time = (id, value, changed) => el('input', { type: 'time', id, value, required: true, oninput: changed });
const field = (id, name, ...its) => el('div.field', {}, el(id ? 'label' : 'b', id ? { for: id } : {}, name), its);
const refused = () => el('p.note.wrong', {}, 'Android doesn’t let the app show notifications. Allow them in its settings, and it’s on. ', el('a', { href: link('settings') }, 'Open the settings'));

/** The button that turns something on or changes it, and the one that turns it off. what: the link; now: how it stands; its(): what's chosen. */
function buttons(what, now, its, names) {
  const on = el('a.button.primary', {}), mark = () => {
    const chosen = its(), same = now?.on && now.allowed && Object.entries(chosen).every(([k, v]) => String(now[k]) === String(v));
    on.href = link(what, { on: 1, ...bits(chosen) });
    on.textContent = names(chosen, !!now?.on);
    on.hidden = !!same;
  };
  return { mark, node: el('div.row', {}, on, now?.on && el('a.button', { href: link(what, { on: 0, ...bits(its()) }) }, 'Turn it off')) };
}
const bits = its => Object.fromEntries(Object.entries(its).map(([k, v]) => [k, typeof v === 'boolean' ? +v : v]));

function popUps() {
  const its = pop ?? { every: 30, cards: 1, from: '09:00', to: '21:00', lock: true }, mark = () => does.mark();
  const every = choice('How often', Object.entries(PACE).map(([n, [short]]) => [n, short]), its.every, mark), lot = choice('How many at a time', LOTS.map(n => [n, String(n)]), its.cards, mark);
  const from = time('p-from', its.from, mark), to = time('p-to', its.to, mark), lock = el('input', { type: 'checkbox', checked: its.lock, onchange: mark });
  const does = buttons('popups', pop, () => ({ every: +every.value, cards: +lot.value, from: from.value || '09:00', to: to.value || '21:00', lock: lock.checked }), (_, on) => on ? 'Change it' : 'Turn it on');
  mark();
  return el('section', {}, el('h2', {}, 'Cards that come by themselves'),
    el('p', {}, 'As on your computer: every now and then a card comes up over whatever you’re doing. Look at the answer and say how well you knew it, without opening the app. The first one comes a few minutes after you’ve turned it on and left the app.'),
    pop?.on && (pop.allowed ? el('p.note', {}, `It’s on: about every ${PACE[pop.every]?.[1] ?? `${pop.every} minutes`}, between ${pop.from} and ${pop.to}, while cards are due.`) : refused()),
    field('', 'About every', every.node), field('', 'Cards at a time', lot.node),
    el('div.row', {}, field('p-from', 'From', from), field('p-to', 'To', to)),
    el('label.tick', {}, lock, 'Show them when the phone is locked too'), does.node,
    el('p.small', {}, 'Android puts them off now and then to save the battery, and none come while the phone lies there unused. Your answers go into your schedule, and to your computer, the next time you open the app. Cards with pictures wait for you here.'));
}

function reminder() {
  const at = time('r-at', remind?.at ?? kept.get('remind', '18:00'), () => does.mark());
  const does = buttons('remind', remind, () => ({ at: at.value || '18:00' }), (its, on) => `${on ? 'Change it to' : 'Remind me at'} ${its.at}`);
  does.mark();
  return el('section', {}, el('h2', {}, 'A reminder once a day'), el('p', {}, 'It says how many cards are due, if there are any.'),
    remind?.on && (remind.allowed ? el('p.note', {}, `It’s on: every day at ${remind.at}, if cards are due.`) : refused()),
    field('r-at', 'When', at), does.node,
    el('p.small', {}, 'It can come some minutes later. What you’ve reviewed on your computer it learns when you open the app. After a month without opening it, it stops.'));
}

export function reminders() {
  const body = el('div.step'), draw = () => {
    if (!port) { fill(body, el('p.lead', {}, 'This needs the Android app. In a browser there’s nothing that could bring up a card while it’s closed.')); return; }
    fill(body, el('p.lead', {}, 'Your phone does this by itself: nothing about you goes anywhere for it, and it needs no internet.'), popUps(), reminder(),
      el('section', {}, el('h2', {}, 'On the home screen'), el('p.small', {}, 'There’s a widget with the number of cards due: hold a free place on your home screen, and look for Scriptorium among the widgets.')));
  };
  draw();
  return { title: 'Pop-ups and reminders', page: [app.top('Pop-ups and reminders'), body], again: draw };
}
