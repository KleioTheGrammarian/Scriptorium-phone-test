// The texts: those on the phone, getting more, and what's been saved from them.
import { app } from './app.js';
import { doing } from './cards.js';
import { coming, get, sure } from './packs.js';
import { el, fill, icon, kept, size } from './parts.js';
import { ask, send } from './python.js';

const LANGS = { grc: 'Greek', la: 'Latin' };
const words = n => n > 9999 ? `${Math.round(n / 1000).toLocaleString('en')},000 words` : `${n.toLocaleString('en')} words`;

/** What was read last, to go on with: for the first page too. It's remembered, as Python isn't there yet when that's drawn. */
export function goOn() {
  const last = kept.get('reading', null);
  return last && el('div.card', {}, el('h2', {}, 'Go on reading'), el('p', {}, el('span.word', {}, last.title), ` ${last.label}`, last.known > 0 && `. You have cards for ${last.known} % of its words`),
    el('button.primary', { onclick: () => app.go({ at: 'reader', urn: last.urn, tab: 'read' }) }, 'Read'));
}

export function read() {
  const top = app.top('Read', false), body = el('div'), more = el('button', { onclick: () => app.go({ at: 'texts' }) }, 'Get texts');
  const again = async () => {
    if (!app.ready) { fill(body, goOn(), el('p.small', {}, 'One moment…')); return; }
    try {
      const its = await ask('shelf');
      if (!its.length) {
        fill(body, el('p.lead', {}, 'Read Greek and Latin with every word to tap: what it means, what form it is, and a card for it.'), coming(),
          el('button.primary', { onclick: () => app.go({ at: 'texts' }) }, 'Choose a text'));
        return;
      }
      fill(body, its[0].read ? goOn() : null, coming(), el('section', {}, el('h2', {}, 'On this phone'), el('ul.list', {}, its.map(row))),
        el('div.row.actions', {}, more, el('button', { onclick: () => app.go({ at: 'saved' }) }, 'Quotes and marks')));
      app.settled();
    } catch (e) { fill(body, app.trouble(e)); }
  };
  again();
  return { title: 'Read', page: [top, body], again };
}

const row = t => el('li', {}, el('button.places', { onclick: () => app.go({ at: 'reader', urn: t.urn }) },
  el('span', {}, el('div.word', {}, t.title), el('div.small', {}, `${t.author} · ${t.language} · ${words(t.words)}${t.done ? ` · ${t.done} finished` : ''}`)), icon('on')));

/** All the texts there are to download. */
export function texts() {
  const list = el('div'), its = () => app.packs.filter(p => p.kind === 'text');
  const draw = () => fill(list, !app.ready && el('p.small', {}, 'One moment…'), app.ready && Object.entries(LANGS).map(([lang, name]) => {
    const some = its().filter(p => p.lang === lang);
    return some.length > 0 && el('section', {}, el('h2', {}, name), el('div', {}, some.map(text)));
  }), app.ready && !its().length && el('p.lead', {}, 'There are none here yet.'));
  draw();
  return { title: 'Texts', page: [app.top('Texts'), el('p.lead', {}, 'Each comes with its words looked up, and its English translation, where there is one. After that it needs no internet.'), list,
    el('p.small', {}, 'From the Perseus Digital Library and First Thousand Years of Greek. The translations are fetched from their collections on GitHub.')], again: draw };
}

function text(first) {
  const box = el('div.pack', { 'data-pack': first.name });
  let drawn = '';
  const draw = () => {
    const p = app.packs.find(x => x.name === first.name), now = [p.here, p.old, p.coming, p.putting, p.trouble].join(), bar = box.querySelector('progress');
    if (now === drawn && bar) { bar.value = p.came / p.packed; return; }
    if (now === drawn) return;
    drawn = now;
    fill(box, el('div.text', {}, el('div', {}, el('div.word', {}, p.title), el('div.small', {}, `${p.about} · ${words(p.words)}${p.english ? '' : ' · no translation'}`)), button(p)),
      p.coming && el('progress', { value: p.came / p.packed, 'aria-label': `Downloading ${p.title}` }), p.trouble && el('p.small.wrong', {}, p.trouble));
  };
  draw();
  app.watch(box, draw);
  return box;
}

function button(p) {
  if (p.coming) return el('span.small', {}, p.putting ? 'Putting it in…' : 'Coming…');
  if (!p.here || p.old) return el('button', { 'aria-label': `Download ${p.title}, ${size(p.packed)}`, onclick: get(p.name) }, p.old ? 'Update' : size(p.packed));
  return el('div.row', {}, el('button.primary', { 'aria-label': `Read ${p.title}`, onclick: () => app.go({ at: 'reader', urn: p.urn }) }, 'Read'),
    el('button.icon', { 'aria-label': `Delete ${p.title} from the phone`, onclick: e => { const b = e.currentTarget; sure(b, () => doing(b, () => send('remove', { name: p.name })), 'Delete?'); } }, '✕'));
}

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
