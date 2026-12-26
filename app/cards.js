// Your cards outside a review: what's due, the decks, each card, the statistics and catching up.
import { app } from './app.js';
import { greekRow } from './greek.js';
import { el, fill, icon, kept, langOf } from './parts.js';
import { sure } from './packs.js';
import { exercises } from './practice.js';
import { ask } from './python.js';
import { cards, side } from './review.js';

const WHICH = { all: 'All', due: 'Due', new: 'New', struggling: 'Won’t stick', off: 'Off' };

/** A page that has to ask first: it's drawn when the answer is there. */
function asking(title, what, its, draw, more = {}) {
  const box = el('div', {}, el('p.small', {}, 'One moment…'));
  const again = async () => {
    if (!app.ready) return;
    try { fill(box, draw(await ask(what, its), again)); app.settled(); } catch (e) { fill(box, app.trouble(e)); }
  };
  again();
  return { title, page: [app.top(title), box], again, ...more };
}

// ---------------------------------------------------------------- what's due
const lasting = n => n > 90 ? `about ${Math.round(n / 60)} hours` : `about ${n} minute${n === 1 ? '' : 's'}`;

/** What there is to do today, for the first page and for Train. */
export function duty(day) {
  if (!day || !day.total) return null;
  const langs = day.langs.map(l => `${l.due} ${l.name}`).join(', '), out = [];
  if (day.due) {
    out.push(el('div.card.duty', {}, el('h2', {}, `${cards(day.due)} ${day.due === 1 ? 'is' : 'are'} due`),
      el('p', {}, [langs, lasting(day.minutes)].filter(Boolean).join(', ')),
      el('button.primary', { onclick: () => app.go({ at: 'review' }) }, 'Review')));
  } else {
    out.push(el('div.card.duty', {}, el('h2', {}, day.answered ? 'Done for today' : 'Nothing is due'),
      el('p', {}, day.answered ? `${cards(day.answered)} answered. ` : '', day.next && `The next one comes in ${day.next}.`),
      day.seen && el('button', { onclick: () => app.go({ at: 'review', seen: true }) }, 'Practise what you’ve seen')));
  }
  if (day.offer) {
    out.push(el('div.card', {}, el('h2', {}, `${cards(day.offer)} are waiting`), el('p', {}, 'That’s far more than on a usual day. You can spread them out.'),
      el('button', { onclick: () => app.go({ at: 'catchup' }) }, 'Spread them out')));
  } else if (day.catching) {
    out.push(el('div.card', {}, el('h2', {}, 'You’re catching up'), el('p', {}, `${cards(day.held)} can wait for another day.`), el('div.row', {},
      day.more > 0 && el('button', { onclick: async () => { app.setDay(await ask('catch_up', { more: true })); } }, `${day.more} more today`),
      el('button', { onclick: () => app.go({ at: 'catchup' }) }, 'Change it'))));
  }
  return out;
}

export function catchup() {
  let newToo = null;
  const long = days => days ? `about ${days} days` : 'more than two months';
  const page = asking('Catch up', 'ways', {}, function draw(its, again) {
    newToo ??= its.new_too;
    const start = async pace => { app.setDay(await ask('catch_up', { pace, new_too: newToo })); app.leave(); };
    return [el('p.lead', {}, `${cards(its.waiting)} ${its.waiting === 1 ? 'is' : 'are'} waiting. Choose how many to do a day, and the rest wait their turn. Nothing else `
      + 'about your cards changes, and you can stop at any time.'),
    el('ul.list', {}, its.ways.map(w => el('li', {}, el('button', { 'aria-pressed': String(w.pace === its.now), onclick: () => start(w.pace) },
      el('div', {}, `${w.pace} a day${w.pace === its.now ? ', as now' : ''}`), el('div.small', {}, long(w.days)))))),
    el('label.tick', {}, el('input', { type: 'checkbox', checked: newToo, onchange: async e => {
      newToo = e.target.checked;
      fill(e.target.closest('main').querySelector('div:not(.top)'), draw(await ask('ways', { new_too: newToo }), again));
    } }), 'Bring up new cards too'),
    el('p.small', {}, 'The days are a guess, if you do them every day.'),
    el('button', { onclick: async () => { app.setDay(await ask('catch_up')); app.leave(); } }, its.now ? 'Stop, and bring them all up' : 'Not now')];
  });
  return page;
}

// ---------------------------------------------------------------- the decks
export function train() {
  const top = app.top('Train', false), body = el('div');
  const draw = decks => fill(body, duty(app.day), app.day?.total ? [
    el('div.row.actions', {}, el('button', { onclick: () => app.go({ at: 'card' }) }, 'Add a card'),
      el('button', { onclick: () => app.go({ at: 'deck', deck: '' }) }, 'All cards'), el('button', { onclick: () => app.go({ at: 'stats' }) }, 'Statistics')),
    exercises(), el('section', {}, el('h2', {}, 'Decks'), el('ul.list', {}, decks.map(deckRow)))] : [beginning(), exercises()]);
  const again = async () => {
    if (!app.ready) { fill(body, el('p.small', {}, 'One moment…')); return; }
    try { await app.dayNow(); draw(await ask('decks')); app.settled(); } catch (e) { fill(body, app.trouble(e)); }
  };
  again();
  return { title: 'Train', page: [top, body], again };
}

const deckRow = d => el('li', {}, el('button.places', { style: { 'padding-left': `${d.depth * 1.1}rem` }, onclick: () => app.go({ at: 'deck', deck: d.deck }) },
  el('span', {}, el('div', { class: d.off ? 'dim' : null }, d.name), el('div.small', {}, d.off ? `Off · ${cards(d.total)}`
    : [d.due ? `${d.due} due` : '', d.new ? `${d.new} new` : '', cards(d.total)].filter(Boolean).join(' · '))), icon('on')));

/** For somebody who has no cards yet. */
function beginning() {
  const begin = deck => async () => { await ask('begin', { deck }); await app.dayNow(); app.go({ at: 'review' }); };
  return [el('p.lead', {}, 'Cards bring back each word just before you’d forget it.'),
    el('div.card', {}, el('h2', {}, 'Start with the commonest words'), el('p', {}, 'A thousand of each language, ten new ones a day.'), el('div.row', {},
      el('button.primary', { onclick: begin('Greek Top 1000') }, 'Greek'), el('button.primary', { onclick: begin('Latin Top 1000') }, 'Latin'))),
    el('div.card', {}, el('h2', {}, 'Or bring your cards from the computer'), el('p', {}, 'With everything you’ve learned already.'),
      el('button', { onclick: () => app.go({ at: 'copies' }) }, 'Open a copy')),
    el('button.plain', { onclick: () => app.go({ at: 'card' }) }, 'Or write your own')];
}

export function deck(state) {
  const list = el('div'), field = el('input', { type: 'search', 'aria-label': 'Find a card', placeholder: 'Find a card', autocomplete: 'off', autocapitalize: 'none',
    spellcheck: 'false', enterkeyhint: 'search', oninput: () => { clearTimeout(late); late = setTimeout(() => look(), 200); } });
  let late = 0, turn = 0, had = [];
  field.value = state.text ?? '';
  const which = el('div.choice.many', { role: 'group', 'aria-label': 'Which cards' }, Object.entries(WHICH).map(([k, name]) =>
    el('button', { 'data-which': k, onclick: () => { state.which = k; look(); } }, name)));
  const head = el('div'), title = state.deck ? state.deck.split('::').at(-1) : 'All cards';

  async function look(more = false) {
    const mine = ++turn;
    app.remember({ text: field.value, which: state.which ?? 'all' });
    for (const b of which.children) b.setAttribute('aria-pressed', String(b.dataset.which === (state.which ?? 'all')));
    try {
      const its = await ask('find', { text: field.value, deck: state.deck, which: state.which ?? 'all', start: more ? had.length : 0 });
      if (mine !== turn) return;
      had = more ? [...had, ...its.cards] : its.cards;
      fill(list, el('p.small', {}, cards(its.total)), el('ul.list', {}, had.map(c => el('li', {}, el('button.places', { onclick: () => app.go({ at: 'card', card: c.id }) },
        el('span', {}, el('div.word.one', { lang: langOf(c.front) }, c.front), el('div.small', {}, c.back)), el('span.small.when', {}, c.when))))),
      had.length < its.total && el('button', { onclick: () => look(true) }, 'Show more'));
    } catch (e) { fill(list, app.trouble(e)); }
  }

  async function drawHead(decks) {
    const d = decks.find(x => x.deck === state.deck);
    if (!d) { if (state.deck) app.leave(); return; }
    const again = async what => { drawHead(await what); app.dayNow(); }, n = d.off ? 0 : await ask('due', { deck: d.deck });
    fill(head, d.depth > 0 && el('p.small', {}, d.whole), el('div.row.actions', {},
      n > 0 && el('button.primary', { onclick: () => app.go({ at: 'review', deck: d.deck }) }, `Review ${n}`),
      d.total > d.new && !d.off && el('button', { onclick: () => app.go({ at: 'review', deck: d.deck, seen: true }) }, 'Practise'),
      el('button', { onclick: () => again(ask('pause', { deck: d.deck, on: !d.off })) }, d.off ? 'Turn on' : 'Turn off')),
    el('details.more', {}, el('summary', {}, 'Rename or delete'), el('div.row', {}, rename(d),
      el('button', { onclick: e => sure(e.target, async () => { await ask('delete_deck', { deck: d.deck }); await app.dayNow(); app.leave(); },
        `Delete ${cards(d.total)}?`) }, 'Delete the deck'))));
  }

  function rename(d) {
    const name = el('input', { type: 'text', 'aria-label': 'Its name', autocomplete: 'off' });
    name.value = d.deck;
    return [name, el('button', { onclick: async () => {
      const to = name.value.trim();
      if (!to || to === d.deck) return;
      await ask('rename', { deck: d.deck, name: to });
      app.swap({ at: 'deck', deck: to });
    } }, 'Rename')];
  }

  const again = async () => { if (app.ready) { if (state.deck) drawHead(await ask('decks')); await look(); app.settled(); } };
  again();
  return { title, page: [app.top(title), head, el('div.ask', {}, field, which), list], again };
}

// ---------------------------------------------------------------- one card
const FIELDS = { front: ['Front', 2], back: ['Back', 3], deck: ['Deck'], hint: ['Your own hint'] };       // each with its lines, if it's more than one

export function card(state) {
  const box = el('div'), title = state.card ? 'Card' : 'Add a card';

  /** What's written is kept as it's written: a new card's even if the app is closed. */
  function keep(name, text) {
    app.remember({ [name]: text });
    if (!state.card) kept.set('draft', Object.fromEntries([...Object.keys(FIELDS), 'unit'].map(k => [k, state[k] ?? ''])));
  }

  function field(name, text) {
    const [says, lines] = FIELDS[name], id = `f-${name}`, on = { id, oninput: e => keep(name, e.target.value) };
    const f = lines ? el('textarea', { rows: lines, ...on }) : el('input', { type: 'text', autocomplete: 'off', list: name === 'deck' ? 'decks' : null, ...on });
    f.value = text;
    return el('div.field', {}, el('label', { for: id }, says), f, lines && greekRow(f));
  }

  function draw(its, decks) {
    const draft = !state.card && state.front === undefined ? kept.get('draft', {}) : {}, usual = { deck: kept.get('deck', 'My words') };
    state.unit ??= draft.unit;
    const [front, back, deck, hint] = Object.keys(FIELDS).map(k => field(k, state[k] ?? draft[k] ?? its?.[k] ?? usual[k] ?? ''));
    const said = el('div', { role: 'status' }), save = el('button.primary', { onclick: () => doing(save, () => saved(said)) }, state.card ? 'Save' : 'Add it');
    fill(box, state.saved && el('p.note', { role: 'status' }, `Saved: ${state.saved}`),
      its && !its.front && side(its, 'front'), front, its?.images.back && side({ ...its, back: '' }, 'back'), back, deck, hint,
      el('datalist', { id: 'decks' }, decks.map(d => el('option', { value: d.deck }))), said, el('div.row.actions', {}, save), its && about(its));
    const first = front.querySelector('textarea');
    if (!state.card && !first.value) first.focus({ preventScroll: true });
  }

  /** Save it, unless there's something to say first. */
  async function saved(said, sure = false) {
    const its = Object.fromEntries(Object.keys(FIELDS).map(k => [k, box.querySelector(`#f-${k}`).value]));
    const got = await ask('save', { ...its, card: state.card ?? 0, unit: state.unit ?? '', sure });
    if (got.trouble) { fill(said, el('p.wrong', {}, got.trouble)); return; }
    if (got.already) {
      const { id, deck, front, back } = got.already, all = el('button', { onclick: () => doing(all, () => saved(said, true)) }, 'Add it all the same');
      fill(said, el('p.note', {}, `You have one like this in ${deck}: ${front} / ${back}`),
        el('div.row', {}, all, el('button', { onclick: () => app.swap({ at: 'card', card: id }) }, 'Go to that one')));
      return;
    }
    kept.set('deck', its.deck);
    await app.dayNow();
    if (!state.card) kept.set('draft', {});
    if (state.card || state.unit) app.leave();
    else app.swap({ at: 'card', deck: its.deck, front: '', saved: its.front.split('\n')[0] || 'the card' });         // (and on to another)
  }

  /** What's known of a card that you have, and what can be done with it. */
  function about(its) {
    const studied = its.state !== 'new', times = `${its.lapses} time${its.lapses === 1 ? '' : 's'}`;
    const when = { off: 'It’s turned off', new: 'You haven’t studied it yet', due: 'It’s due' }[its.when] ?? `It comes up ${its.when}`;
    const act = (what, more = {}) => e => doing(e.target, async () => { await ask(what, { card: its.id, ...more }); await app.dayNow(); await show(); });
    const drop = async () => { await ask('delete', { card: its.id }); await app.dayNow(); app.leave(); };
    return [
      el('section', {}, el('h2', {}, when), studied && el('p.small', {}, its.chance !== null && `You’d remember it now with a chance of ${its.chance} %. `,
        its.lapses > 0 && `Forgotten ${times}.`),
      its.can_gap && [el('label.tick', {}, el('input', { type: 'checkbox', checked: its.gap, onchange: e => act('in_a_sentence', { on: e.target.checked })(e) }), 'Ask for it in a sentence, with the word missing'),
        its.gap && el('p.small', {}, its.sentence ? ['Another sentence each time, such as: ', el('span.word', {}, its.sentence.whole)] : its.looking
          ? 'Your texts are being gone through for sentences. Until that’s done, the card shows as it’s written.' : 'None of your texts has a whole sentence with this word, so the card shows as it’s written.')]),
      el('div.row.actions', {}, el('button', { onclick: act('turn', { off: !its.off }) }, its.off ? 'Turn it on' : 'Turn it off'),
        studied && el('button', { onclick: act('forget') }, 'I’ve forgotten it'),
        studied && el('button', { onclick: e => sure(e.target, () => act('reset')(e), 'Make it new?') }, 'Start it again'),
        el('button', { onclick: e => sure(e.target, () => doing(e.target, drop)) }, 'Delete')),
      its.history.length > 0 && el('section', {}, el('h2', {}, 'Your answers'), el('ul.answers', {}, its.history.map(h => el('li', {},
        el('span', { 'data-rating': h.rating }, h.marked ? '–' : h.rating), el('span', {}, h.when),
        el('span.small', {}, h.marked ? 'marked as forgotten' : [h.band, h.gap && `, back in ${h.gap}`]))))),
    ];
  }

  async function show() {
    if (!app.ready) { fill(box, el('p.small', {}, 'One moment…')); return; }
    try {
      const its = state.card ? await ask('card', { card: state.card }) : null, decks = await ask('decks');
      if (state.card && !its) { fill(box, el('p.lead', {}, 'This card is gone.')); return; }
      draw(its, decks);
      app.settled();
    } catch (e) { fill(box, app.trouble(e)); }
  }
  show();
  return { title, page: [app.top(title), box], again: () => { if (!box.querySelector('textarea')) show(); } };
}

/** Do something that a button asks for. It can't be pressed again meanwhile, and if it goes wrong, that's said. */
export async function doing(button, fn) {
  button.disabled = true;
  try { await fn(); } catch (e) { app.say(`That didn’t work: ${e.message}`, el('button', { onclick: () => app.say('') }, 'Close')); }
  button.disabled = false;
}

// ---------------------------------------------------------------- the statistics
/** A row of bars. A tap on one says what it is, under them. */
function bars(its, about) {
  const most = Math.max(1, ...its.map(x => x.n)), told = el('p.small', { role: 'status' }, about);
  return el('figure.bars', {}, el('div.plot', {}, its.map(({ day, n }) => {
    const says = `${day}: ${n}`;
    return el('button', { 'aria-label': says, title: says, onclick: () => fill(told, says) }, el('span', { style: { height: `${100 * n / most}%` } }));
  })), told);
}

export function stats() {
  const number = n => n.toLocaleString('en'), tile = (n, says) => el('div', {}, el('b', {}, n), el('span.small', {}, says));
  const on = i => i > 1 ? `In ${i} days` : i ? 'Tomorrow' : 'Today';
  return asking('Statistics', 'statistics', {}, its => [
    el('div.tiles', {}, tile(number(its.reviewed_today), 'answers today'), tile(number(its.streak), its.streak === 1 ? 'day in a row' : 'days in a row'),
      tile(its.recall === null ? '–' : `${its.recall} %`, `remembered, of ${number(its.recall_n)} in 30 days. You aim for ${its.aim} %`)),
    el('section', {}, el('h2', {}, 'Answers a day'), bars(its.days.map(d => ({ day: d.day, n: d.answers })), 'The last 30 days. Tap one for its number.')),
    el('section', {}, el('h2', {}, 'Cards coming up'), bars(its.forecast.map((n, i) => ({ day: on(i), n })), 'The next 14 days, without new ones.')),
    el('section', {}, el('h2', {}, 'Your cards'),
      el('div.tiles', {}, tile(number(its.review), 'learned'), tile(number(its.learning), 'being learned'), tile(number(its.new), 'not started'))),
  ]);
}

// ---------------------------------------------------------------- how cards come up
export function rules() {
  return asking('Cards', 'settings', {}, function draw(its) {
    const set = async (e, name, value, lang = '') => {
      const box = e.target.closest('.rules'), now = await ask('set', { name, value, lang });
      box.replaceWith(draw(now));
      app.dayNow();
    };
    const about = (says, more) => el('span', {}, says, more && el('div.small', {}, more));
    const steps = (says, more, by, name, value = its[name], lang = '') => el('div.setting.steps', {}, about(says, more),
      el('button', { 'aria-label': `${says}: less`, onclick: e => set(e, name, value - by, lang) }, '−'), el('b', {}, value),
      el('button', { 'aria-label': `${says}: more`, onclick: e => set(e, name, value + by, lang) }, '+'));
    const tick = (says, more, on, change) => el('label.tick', {}, el('input', { type: 'checkbox', checked: on, onchange: change }), about(says, more));
    const ticked = (says, more, name) => tick(says, more, !!its[name], e => set(e, name, +e.target.checked));
    return el('div.rules', {},
      its.limits.length ? its.limits.map(l => steps(`New cards a day, ${l.name}`, '', 1, 'new_per_day', l.new, l.lang)) : steps('New cards a day', '', 1, 'new_per_day'),
      steps('Aim to remember', 'Percent of the cards that come up. More means more reviews.', 1, 'retention'),
      steps('A forgotten card is back in', 'Minutes', 5, 'popup_minutes'),
      ticked('Type the answers', 'What you type is checked, and a rating suggested.', 'type_answers'),
      !!its.type_answers && ticked('Accents and breathings count', '', 'type_accents'),
      ticked('First weeks', 'Five steps for somebody new to a language, on the Train page.', 'first_weeks'),
      tick('Rate from 1 to 10', 'As on the computer, in place of the four buttons. (Each of the four can be held for its numbers, too.)',
        kept.get('numbers', false), e => kept.set('numbers', e.target.checked)));
  });
}
