// Reviewing: a card, its answer, and how well you knew it. Four large buttons stand for the ten numbers of the computer; held for a
// moment, each shows its own.
import { app } from './app.js';
import { greekRow } from './greek.js';
import { el, fill, icon, kept, langOf } from './parts.js';
import { ask } from './python.js';

const HOLD = 420;                                      // milliseconds that a button is held to show its numbers
const ROUND = 20;                                      // cards of practice before it asks whether to go on
// each button: its name, its numbers, the one it gives (scheduler.py: BANDS, RATING_LABELS)
const BUTTONS = [['Forgot', [1, 2, 3], 2], ['Hard', [4, 5], 5], ['Good', [6, 7, 8, 9], 7], ['Easy', [10], 10]];
const SAYS = { 1: 'Complete blank', 2: 'Wrong, didn’t recognise it', 3: 'Wrong, but it felt familiar', 4: 'Right, but barely',
  5: 'Right after real effort', 6: 'Right, some hesitation', 7: 'Right, normal effort', 8: 'Right, fairly quickly',
  9: 'Quick and confident', 10: 'Instant, trivially easy' };

export const cards = n => `${n.toLocaleString('en')} card${n === 1 ? '' : 's'}`;

export function review(state) {
  let its = null, card = null, shown = false, busy = false, suggested = null, meaning = false;       // (meaning: what a missing word means is shown)
  const box = el('div.review'), say = text => fill(box, el('p.small', {}, text));
  state.given ??= [];                                  // the ratings given since this began

  /** Have Python do something, and go on with the card it gives. */
  async function go(what, more = {}) {
    if (busy) return;
    busy = true;
    try {
      its = await ask(what, { deck: state.deck ?? '', ...more });
      card = its.card;
      shown = !!card?.again;
      meaning = false;
      suggested = null;
      app.remember({ card: card?.id ?? 0, given: state.given });
      draw();
    } catch (e) { app.say(`That didn’t work: ${e.message}`, el('button', { onclick: () => { app.say(''); draw(); } }, 'Go on')); }
    busy = false;
  }

  function rate(n) {
    if (!shown || busy) return;
    state.given.push(n);
    if (!kept.get('copied', 0)) kept.set('copied', Date.now());        // (from now on there's something to lose)
    go('answer', { card: card.id, rating: n, reps: card.reps, practice: card.practice, seen: !!state.seen });
  }

  const undo = () => { state.given.pop(); go('undo'); };

  async function show(typed) {
    if (shown || !card || busy) return;
    shown = true;
    let verdict = null;
    if (typed !== undefined) { try { verdict = await ask('check', { card: card.id, text: typed }); } catch { /* (then you compare it yourself) */ } }
    suggested = verdict?.rating ?? null;
    draw(typed === undefined ? null : { typed, said: verdict?.said ?? '' });
  }

  // ---------------------------------------------------------------- drawing it
  function draw(answer = null) {
    const top = el('div.r-top', {}, el('button.icon', { 'aria-label': 'Stop reviewing', onclick: () => app.leave() }, icon('close')),
      el('span.small.r-where', {}, card ? [card.deck, card.practice ? ' · practice' : ` · ${its.left} left`] : ''),
      its?.undo && el('button.plain', { onclick: undo }, 'Undo'),
      card && el('button.icon', { 'aria-label': 'Change this card', onclick: () => app.go({ at: 'card', card: card.id }) }, icon('pen')));
    if (!card || card.practice && !card.again && state.given.length && state.given.length % ROUND === 0 && state.rested !== state.given.length) {
      fill(box, top, over());
      return;
    }
    const gap = card.sentence;
    const field = !shown && card.typing && el('input', { type: 'text', 'aria-label': 'Your answer', placeholder: gap ? 'Type the missing word' : 'Type the answer', autocomplete: 'off',
      autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'go', onkeydown: e => { if (e.key === 'Enter') show(field.value); } });
    const middle = el('div.r-card', { onclick: e => { if (!field && !e.target.closest('button, input, a')) show(); } },
      gap ? [el('div.r-front.long', { lang: langOf(gap.whole) }, shown ? filled(gap) : gap.asked), shown ? el('p.small', {}, gap.place)
        : meaning ? el('p', {}, gap.means) : el('button.plain', { onclick: e => { meaning = true; e.target.replaceWith(el('p', {}, gap.means)); } }, 'What it means')]
        : [side(card, 'front'), card.asks && el('p.small', {}, card.asks)], field && [field, greekRow(field)],
      shown && [answer?.typed && el('p.verdict', { 'data-rating': suggested ?? '' }, `You typed: ${answer.typed}`, el('br'), answer.said),
        el('hr'), gap && side(card, 'front'), side(card, 'back'), card.hint && el('p.small', {}, `Your hint: ${card.hint}`)],
      !shown && card.hint && el('button.plain', { onclick: e => e.target.replaceWith(el('p.small', {}, card.hint)) }, 'Hint'),
      shown && card.practice && el('p.small', {}, `Practice doesn’t change when it comes up (${card.due ? `in ${card.due}` : 'now'}).`),
      shown && card.struggling && el('p.small', {}, 'This one won’t stick. ', el('button.plain', { onclick: () => app.go({ at: 'card', card: card.id }) },
        'Give it a hint, or turn it off')));
    const bottom = el('div.r-bottom', {}, shown ? ratings()
      : el('button.primary', { onclick: () => show(field ? field.value : undefined) }, field ? 'Check' : 'Show answer'));
    fill(box, top, middle, bottom);
    middle.scrollTop = 0;
    if (field) field.focus({ preventScroll: true });
    else (shown ? bottom.querySelector('.suggested') ?? middle : bottom.querySelector('button')).focus?.({ preventScroll: true });
  }

  function ratings() {
    if (kept.get('numbers', false)) {
      return el('div.numbers', {}, Object.keys(SAYS).map(n => el(`button.rate${+n === suggested ? '.suggested' : ''}`, { 'data-rating': n,
        'aria-label': `${n}, ${SAYS[n]}`, onclick: () => rate(+n) }, n, el('small', {}, card.when[n]))));
    }
    return el('div.four', {}, BUTTONS.map(([name, numbers, usual]) => {
      const on = numbers.includes(suggested), gives = on ? suggested : usual;
      let held = 0, late = 0;
      const b = el(`button.rate${on ? '.suggested' : ''}`, { 'data-rating': gives, onclick: () => { if (!held) rate(gives); held = 0; },
        onpointerdown: () => { held = 0; late = setTimeout(() => { held = numbers.length > 1; if (held) exact(name, numbers); }, HOLD); },
        onpointerup: () => clearTimeout(late), onpointerleave: () => clearTimeout(late), oncontextmenu: e => e.preventDefault() },
      name, el('small', {}, card.when[gives]));
      return b;
    }));
  }

  /** The numbers of one button, each with what it means. */
  function exact(name, numbers) {
    const panel = el('div.exact', { role: 'group', 'aria-label': `${name}: which number` }, numbers.map(n =>
      el('button.rate', { 'data-rating': n, onclick: () => rate(n) }, el('b', {}, n), ` ${SAYS[n]}`)), el('button.plain', { onclick: () => draw() }, 'Back'));
    fill(box.querySelector('.r-bottom'), panel);
  }

  function over() {
    const n = state.given.length, right = state.given.filter(x => x > 3).length;
    const more = card && el('button.primary', { onclick: () => { state.rested = n; draw(); } }, 'Go on practising');
    return el('div.r-over', {}, el('h1', { tabindex: -1 }, card ? 'A round done' : n ? 'Done for now' : 'Nothing is due'),
      n > 0 && el('p.lead', {}, `You answered ${cards(n)} and knew ${right === n ? 'all of them' : right}.`),
      !card && its?.next && el('p.lead', {}, `The next card comes in ${its.next}.`),
      !card && its?.held > 0 && el('p.lead', {}, `${cards(its.held)} can wait for another day.`),
      el('div.row', {}, more, el('button', { onclick: () => app.leave() }, 'Close')));
  }

  box.addEventListener('keydown', e => {
    if (e.target.matches('input') || e.ctrlKey || e.metaKey || e.altKey) return;
    const n = e.key === '0' ? 10 : +e.key;
    if (e.key === ' ' && !shown) { e.preventDefault(); show(); }
    else if (shown && n >= 1 && n <= 10) rate(n);
    else if (e.key === 'u' && its?.undo) undo();
  });

  say('One moment…');
  if (app.ready) go('next', { seen: !!state.seen, keep: state.card ?? 0 });
  return { title: 'Review', page: [box], whole: true, again: () => { if (!its && app.ready) go('next', { seen: !!state.seen, keep: state.card ?? 0 }); } };
}

/** A sentence with the word that was missing. */
function filled({ whole, spans }) {
  let at = 0;
  return [...spans.flatMap(([a, b]) => { const its = [whole.slice(at, a), el('mark', {}, whole.slice(a, b))]; at = b; return its; }), whole.slice(at)];
}

/** One side of a card: its picture, if it has one, and its text. */
export function side(card, which) {
  const text = card[which];
  return [card.images[which] && el('img.r-image', { src: card.images[which], alt: '' }),
    card.cutouts.includes(which) && el('p.small', {}, 'There’s a piece of a manuscript here. It’s on your computer.'),
    text && el(`div.r-${which}${text.length > 90 ? '.long' : ''}`, { lang: langOf(text) === 'grc' ? 'grc' : null }, text)];
}
