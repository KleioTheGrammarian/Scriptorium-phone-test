// A text of your own: pasted, typed or from a file. The phone reads it by itself.
import { app } from './app.js';
import { doing } from './cards.js';
import { el, fill } from './parts.js';
import { ask, send } from './python.js';

const LANGS = { grc: 'Greek', la: 'Latin' };

export function own(state) {
  let its = { lang: '', verse: null }, late = 0, turn = 0, loaded = !state.urn;
  const title = el('input', { type: 'text', id: 'o-title', autocomplete: 'off' }), author = el('input', { type: 'text', id: 'o-author', autocomplete: 'off' });
  const text = el('textarea', { id: 'o-text', rows: 9, autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', placeholder: 'Paste it here', oninput: () => { clearTimeout(late); late = setTimeout(look, 500); } });
  const seen = el('div', { role: 'status' }), file = el('input', { type: 'file', accept: '.txt,text/plain', hidden: true, onchange: async () => {
    const f = file.files[0];
    if (!f) return;
    text.value = await f.text();
    title.value ||= f.name.replace(/\.\w+$/, '');
    look();
  } });

  /** What will come of it, before it's kept. */
  async function look() {
    const mine = ++turn;
    if (!text.value.trim() || !app.ready) { fill(seen); return; }
    try {
      const got = await ask('look_at', { text: text.value, lang: its.lang, verse: its.verse });
      if (mine !== turn) return;
      const pick = more => { its = { lang: got.lang, verse: got.verse, ...more }; look(); };
      fill(seen, el('div.row', {}, el('div.choice', {}, Object.entries(LANGS).map(([lang, name]) => el('button', { type: 'button', 'aria-pressed': String(lang === got.lang), onclick: () => pick({ lang }) }, name))),
        el('div.choice', {}, [['Prose', false], ['Verse', true]].map(([name, verse]) => el('button', { type: 'button', 'aria-pressed': String(verse === got.verse), onclick: () => pick({ verse }) }, name)))),
      el('p.small', {}, got.passages ? `${got.passages} ${got.verse ? 'line' : 'paragraph'}${got.passages === 1 ? '' : 's'}, ${got.numbered ? `with its own numbers, up to ${got.last}` : 'numbered from 1'}. It begins:` : `There’s no ${LANGS[got.lang]} in it.`),
      el('div.begin', { lang: got.lang }, got.begin.map(p => el('p', {}, p.cite && el('span.small', {}, `${p.cite} `), p.kind === 'h' ? el('b', {}, p.text) : p.text))));
      its = { ...its, lang: got.lang, verse: got.verse };
    } catch (e) { if (mine === turn) fill(seen, app.trouble(e)); }
  }

  async function keep() {
    if (!text.value.trim()) return;
    if (its.verse === null) await look();
    const urn = await ask('keep_own', { text: text.value, title: title.value, author: author.value, lang: its.lang, verse: its.verse, urn: state.urn ?? '' });
    app.readings.set(urn, { urn, coming: true, far: 0 });
    await send('read', { urn, title: title.value, mine: true });
    app.swap({ at: 'text', urn });
  }

  const again = async () => {
    if (!app.ready || loaded) return;
    loaded = true;
    try { const had = await ask('own', { urn: state.urn }); its = { lang: had.lang, verse: had.verse }; title.value = had.title; author.value = had.author; text.value = had.text; look(); } catch (e) { fill(seen, app.trouble(e)); }
  };
  if (!state.urn && app.passed) { [text.value, app.passed] = [app.passed, '']; look(); }
  again();
  return { title: 'A text of your own', again, page: [app.top(state.urn ? 'Change your text' : 'A text of your own'), !state.urn && el('p.lead', {}, 'Greek or Latin that isn’t in the Library: from a class, a website or a book. Your phone looks up its words.'),
    el('div.field', {}, el('label', { for: 'o-text' }, 'The text'), text, el('div.row', {}, el('button', { type: 'button', onclick: () => file.click() }, 'Open a text file'), file)), seen,
    el('div.field', {}, el('label', { for: 'o-title' }, 'What it’s called'), title), el('div.field', {}, el('label', { for: 'o-author' }, 'Whose it is'), author),
    el('div.row.actions', {}, el('button.primary', { onclick: e => doing(e.target, keep) }, 'Read it in'))] };
}
