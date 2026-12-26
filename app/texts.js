// The texts on the phone, and what's been saved from them. The Library has all the others (library.js).
import { app } from './app.js';
import { doing } from './cards.js';
import { words } from './library.js';
import { coming, sure } from './packs.js';
import { el, fill, icon, kept } from './parts.js';
import { ask } from './python.js';

const MANY = 8;                                        // texts on the phone, from which on there's a field to find one

/** What was read last, to go on with: for the first page too. It's remembered, as Python isn't there yet when that's drawn. */
export function goOn() {
  const last = kept.get('reading', null);
  return last && el('div.card', {}, el('h2', {}, 'Go on reading'), el('p', {}, el('span.word', {}, last.title), ` ${last.label}`, last.known > 0 && `. You have cards for ${last.known} % of its words`),
    el('button.primary', { onclick: () => app.go({ at: 'reader', urn: last.urn, tab: 'read' }) }, 'Read'));
}

export function read() {
  const top = app.top('Read', false), body = el('div'), to = (at, name, what = 'button') => el(what, { onclick: () => app.go({ at }) }, name);
  const again = async () => {
    if (!app.ready) { fill(body, goOn(), el('p.small', {}, 'One moment…')); return; }
    try {
      const its = await ask('shelf');
      if (!its.length) {
        fill(body, el('p.lead', {}, 'Read Greek and Latin with every word to tap: what it means, what form it is, and a card for it.'), coming(),
          el('div.row.actions', {}, to('library', 'Choose a text', 'button.primary'), to('own', 'Add your own')));
        return;
      }
      const list = el('ul.list', {}, its.map(row)), find = its.length >= MANY && el('input', { type: 'search', 'aria-label': 'Find one of them', placeholder: 'Find one of them', autocomplete: 'off', oninput: e => {
        const text = e.target.value.trim().toLowerCase();
        fill(list, its.filter(t => `${t.author} ${t.title}`.toLowerCase().includes(text)).map(row));
      } });
      fill(body, its[0].read ? goOn() : null, el('div.row.actions', {}, to('library', 'Library', 'button.primary'), to('search', 'Search'), to('saved', 'Quotes and marks'), to('own', 'Add your own')),
        coming(), el('section', {}, el('h2', {}, 'On this phone'), find && el('div.beneath', {}, find), list));
      app.settled();
    } catch (e) { fill(body, app.trouble(e)); }
  };
  again();
  return { title: 'Read', page: [top, body], again };
}

const row = t => el('li.mine', {}, el('button.places', { onclick: () => app.go({ at: 'reader', urn: t.urn }) },
  el('span', {}, el('div.word', {}, t.title), el('div.small', {}, `${t.author} · ${t.language} · ${words(t.words)}${t.done ? ` · ${t.done} finished` : ''}`))),
  el('button.icon', { 'aria-label': `About ${t.title}`, onclick: () => app.go({ at: 'text', urn: t.urn, title: t.title }) }, icon('about')));

/** Your quotes, highlights and notes, from every text. */
export function saved() {
  const list = el('div');
  const copy = async its => { try { await navigator.clipboard.writeText(its.cited); app.say('Copied.'); setTimeout(() => app.say(''), 1500); } catch (e) { app.say(e.message); } };
  const open = async its => {
    const at = await ask('place_of', { kind: its.kind, number: its.id });
    if (at) app.go({ at: 'reader', urn: at.urn, page: at.page, tapped: at.p === undefined ? null : [at.p, at.s] });
    else app.say('That text isn’t on this phone.');
  };
  const draw = all => fill(list, all.length ? el('ul', {}, all.map(its => el('li.pack', {}, el('p.quote', { lang: its.lang, 'data-color': its.color || null }, its.text), el('p.small', {}, its.source),
    its.note && el('p', {}, its.note), el('div.row', {}, its.here && el('button', { onclick: e => doing(e.target, () => open(its)) }, 'Open'), el('button', { onclick: () => copy(its) }, 'Copy'),
      el('button', { onclick: e => sure(e.target, () => doing(e.target, async () => draw(await ask('forget_saved', { kind: its.kind, number: its.id })))) }, 'Delete')))))
    : el('p.lead', {}, 'Nothing yet. In a text, hold a word and drag over some more, and you can highlight them or save them as a quote.'));
  const again = async () => { if (app.ready) { try { draw(await ask('saved')); app.settled(); } catch (e) { fill(list, app.trouble(e)); } } };
  again();
  return { title: 'Quotes and marks', page: [app.top('Quotes and marks'), list], again };
}
