// The Library: every text there is. What to read next, the reading sets, texts by author and by level, and what there is to say of one.
import { app } from './app.js';
import { doing } from './cards.js';
import { coming, get, sure } from './packs.js';
import { el, fill, icon, kept, langOf, size } from './parts.js';
import { ask, asking, send } from './python.js';

const LANGS = { grc: 'Greek', la: 'Latin' };
const LISTS = {
  now: ['Read now', 'You know at least nine words in ten.'], few: ['With a few more words', 'No more than 60 words to learn, and you’d know nine in ten.'],
  stretch: ['A stretch', 'You know eight words in ten: slower going.'], nearest: ['The nearest', 'Not in reach yet, but these need the fewest words.'],
};
const FORMS = { grc: 'greek-forms', la: 'latin-forms' };
const SPEED = 2000;                                    // words that a phone reads in a second, about
let shown = {};                                        // what was recommended last, by language: working it out takes a moment

export const words = n => n > 9999 ? `${Math.round(n / 1000).toLocaleString('en')},000 words` : `${n.toLocaleString('en')} word${n === 1 ? '' : 's'}`;
export const packOf = urn => app.packs.find(p => p.kind === 'text' && p.urn === urn);
const listOf = lang => app.packs.find(p => p.name === `catalogue-${lang}`);
const name = t => t.part ? `${t.title} ${t.part}` : t.title;
const level = said => said && `level ${parseInt(said, 10)}`;      // ("7 · Advanced")

/** What's chosen last, or the language there's a dictionary for. */
const chosen = () => kept.get('library-lang', !app.here.grc.length && app.here.la.length ? 'la' : 'grc');

const languages = (now, then) => el('div.choice', { role: 'group', 'aria-label': 'In which language' }, Object.entries(LANGS).map(([lang, name]) =>
  el('button', { 'data-lang': lang, 'aria-pressed': String(lang === now), onclick: () => then(lang) }, name)));

/** The list of a language's texts is needed: it's downloaded without asking, as it's small. Whether it's here. */
function listed(lang, box) {
  const p = listOf(lang);
  if (p.here) { if (p.old && !p.coming && !p.trouble) get(p.name)(); return true; }
  if (!p.coming && !p.trouble) get(p.name)();
  fill(box, p.trouble ? [el('p.lead.wrong', {}, p.trouble), el('button', { onclick: get(p.name) }, 'Try again')]
    : [el('p.lead', {}, `The list of all ${LANGS[lang]} texts is coming, ${size(p.packed)}.`), coming()]);
  return false;
}

// ---------------------------------------------------------------- its first page
export function library(state) {
  let lang = state.lang ?? chosen(), late = 0, turn = 0, drawn = '';
  const choice = el('div'), body = el('div'), field = el('input', { type: 'search', 'aria-label': 'An author or a title', placeholder: 'An author or a title', autocomplete: 'off',
    autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'search', oninput: () => { clearTimeout(late); late = setTimeout(draw, 200); },
    onkeydown: e => { if (e.key === 'Enter') field.blur(); } });
  field.value = state.text ?? '';
  const pick = to => { lang = to; kept.set('library-lang', to); app.remember({ lang }); fill(choice, languages(lang, pick)); draw(); };

  async function draw() {
    const mine = ++turn, text = field.value.trim();
    app.remember({ text: field.value });
    if (!app.ready) { fill(body, el('p.small', {}, 'One moment…')); return; }
    if (!listed(lang, body)) return;
    try {
      if (text) {
        const its = await ask('browse', { lang, text });
        if (mine === turn) fill(body, el('p.small', {}, its.total ? its.total === 1 ? 'One text' : `${its.total} texts` : `No ${LANGS[lang]} text or author is called that.`), list(its.texts));
        return;
      }
      const next = el('div', {}, shown[lang] ? recommended(shown[lang], lang, draw) : el('p.small', {}, 'Looking for what you could read next…'));
      const [sets, bands] = await Promise.all([ask('sets', { lang }), ask('bands', {}, true)]);
      if (mine !== turn) return;
      fill(body, next, el('section', {}, el('h2', {}, 'Reading sets'), el('ul.list', {}, sets.map(x => el('li', {}, el('button.places', { onclick: () => app.go({ at: 'set', set: x.id, lang }) },
        el('span', {}, el('div', {}, x.name), el('div.small', {}, x.about)), icon('on')))))),
      el('section', {}, el('h2', {}, 'All texts'), el('div.row', {}, el('button', { onclick: () => app.go({ at: 'authors', lang }) }, 'By author'),
        bands.map((b, i) => el('button', { onclick: () => app.go({ at: 'works', lang, band: i + 1, name: `${b.name} (${b.levels})` }) }, b.name)))));
      if (drawn !== lang) { drawn = lang; app.settled(); }
      shown[lang] = await asking('recommended', { lang });
      if (mine === turn) fill(next, recommended(shown[lang], lang, draw));
    } catch (e) { if (mine === turn) fill(body, app.trouble(e)); }
  }
  pick(lang);
  let was = '';
  app.watch(body, () => {                              // (its list has come, or can't)
    const p = listOf(lang), now = [lang, p?.here, p?.trouble].join();
    if (now !== was) { was = now; draw(); }
  });
  return { title: 'Library', page: [app.top('Library'), choice, el('div.beneath', {}, field), body], again: draw };
}

function recommended(its, lang, again) {
  if (its.known < its.start) {
    return el('section', {}, el('h2', {}, 'What to read next'), el('p.small', {}, `Once you know ${its.start} ${LANGS[lang]} words, you’ll see here which texts are within reach. `
      + `By your cards you know ${its.known || 'none'} so far.`));
  }
  return [its.lists.map(({ kind, texts }) => el('section', {}, el('h2', {}, LISTS[kind][0]), el('p.small', {}, LISTS[kind][1]), el('ul.list', {}, texts.map(t => el('li', {}, el('button.places', { onclick: () => open(t) },
    el('span', {}, el('div.word', {}, name(t)), el('div.small', {}, [t.author, `you know ${t.here ? '' : 'about '}${t.known} %`, t.more > 0 && t.known < 90 && `${t.more} more words make it ${t.goal} %`, level(t.level)].filter(Boolean).join(' · '))), marked(t))))))),
  !its.lists.length && el('p.small', {}, 'There’s nothing to recommend just now.'),
  el('p.small', {}, `By the ${its.known.toLocaleString('en')} ${LANGS[lang]} words you know. `, its.hidden > 0 && el('button.plain', { onclick: e => doing(e.target, async () => { await ask('bring_back', { lang }); again(); }) }, `Bring back the ${its.hidden} you’ve hidden`))];
}

// ---------------------------------------------------------------- lists of texts
const open = t => app.go({ at: 'text', urn: t.urn, part: t.part || undefined });
const marked = t => t.here ? el('span.good', { 'aria-label': 'On your phone' }, '✓') : icon('on');
const list = its => el('ul.list', {}, its.map(t => el('li', {}, el('button.places', { onclick: () => open(t) },
  el('span', {}, el('div.word', {}, t.title), el('div.small', {}, [t.author, t.words && words(t.words), level(t.level), !t.english && 'no translation'].filter(Boolean).join(' · '))), marked(t)))));

/** A page that asks for something once Python is there. Its title can be told later. */
function asked(title, draw) {
  const body = el('div'), top = app.top(title), again = async () => {
    if (!app.ready) { fill(body, el('p.small', {}, 'One moment…')); return; }
    try { await draw(body, top.querySelector('h1')); app.settled(); } catch (e) { fill(body, app.trouble(e)); }
  };
  again();
  return { title: title || 'Library', page: [top, body], again };
}

export const authors = ({ lang }) => asked(`${LANGS[lang]} authors`, async body => {
  const its = await ask('authors', { lang });
  fill(body, el('ul.list', {}, its.map(a => el('li', {}, el('button.places', { onclick: () => app.go({ at: 'works', lang, author: a.name, name: a.name }) }, el('span', {}, a.name), el('span.small', {}, a.texts))))));
});

export const works = state => asked(state.name, async body => {
  const { lang, author = '', band = 0 } = state, draw = async most => {
    const its = await ask('browse', { lang, author, band, ...most && { most } });
    fill(body, band > 0 && el('p.small', {}, 'The easiest first.'), list(its.texts), its.total > its.texts.length && el('button', { onclick: e => doing(e.target, () => { app.remember({ all: true }); return draw(9999); }) }, `Show all ${its.total}`));
  };
  await draw(state.all && 9999);
});

// ---------------------------------------------------------------- a reading set
export const set = ({ lang, set }) => asked('', async (body, title) => {
  const its = (await ask('sets', { lang })).find(x => x.id === set);
  if (!its) { fill(body, el('p.lead', {}, 'There’s no such set any more.')); return; }
  const missing = [...new Set(its.texts.filter(t => !t.here).map(t => t.urn))].map(packOf).filter(p => p && !p.coming), all = missing.reduce((n, p) => n + p.packed, 0);
  title.textContent = its.name;
  fill(body, el('p.lead', {}, its.about), coming(), el('ul.list', {}, its.texts.map(t => el('li', {}, el('button.places', { onclick: () => open(t) },
    el('span', {}, el('div.word', {}, name(t)), el('div.small', {}, t.why)), marked(t))))),
  missing.length > 0 && el('div.row.actions', {}, el('button.primary', { onclick: e => { e.target.disabled = true; for (const p of missing) get(p.name)(); } },
    missing.length === 1 ? `Download the other one, ${size(all)}` : `Download ${missing.length} texts, ${size(all)}`)));
});

// ---------------------------------------------------------------- one text
export function text(state) {
  const body = el('div'), { urn, part } = state, top = app.top(state.title ?? '');
  let its = null, drawn = '';
  const again = async () => {
    if (!app.ready) { fill(body, el('p.small', {}, 'One moment…')); return; }
    try {
      its = await ask('text', { urn });
      top.querySelector('h1').textContent = its.title;
      app.remember({ title: its.title });
      drawn = '';
      draw();
    } catch (e) { fill(body, app.trouble(e)); }
  };
  const model = () => app.packs.find(x => x.kind === 'model' && x.lang === its.lang);
  const draw = () => {
    if (!its) return;
    const p = packOf(urn), r = app.readings.get(urn), now = [its.here, model()?.here, model()?.coming, p?.here, p?.old, p?.coming, p?.putting, p?.trouble, r?.coming, r?.trouble].join(), bar = body.querySelector('progress');
    if (now === drawn && bar) { bar.value = r?.coming ? r.far : p.came / p.packed; return; }
    if (now === drawn) return;
    drawn = now;
    const facts = [its.words && words(its.words), its.level && `level ${its.level.replace(' · ', ', ').toLowerCase()}`, its.english ? 'with an English translation' : 'no English translation', its.done && `${its.done} finished`];
    fill(body, el('p.lead', {}, its.author, its.author_own && its.author_own !== its.author && [' ', el('span.word', { lang: langOf(its.author_own) }, its.author_own)]),
      its.title_own && its.title_own !== its.title && el('p.word.own', { lang: langOf(its.title_own) }, its.title_own),
      el('p', {}, facts.filter(Boolean).join(' · ')), its.why && el('details.more', {}, el('summary', {}, 'Why it has this level'), el('p.small', {}, its.why)),
      its.known > 0 && el('p', {}, `You’d know about ${its.known} % of its words.`, its.more > 0 && its.known < its.goal && ` About ${its.more.toLocaleString('en')} more would make it ${its.goal} %.`),
      ways(its, p, r, part));
  };
  again();
  app.watch(body, draw);
  return { title: 'Text', page: [top, body], again };
}

/** What can be done with a text: read it, get it, or have the phone read it. */
function ways(its, p, r, part) {
  const model = app.packs.find(x => x.kind === 'model' && x.lang === its.lang), again = () => { app.readings.set(urn, { urn, coming: true, far: 0 }); send('read', { urn, title: its.title, mine: its.own }).catch(e => app.say(e.message)); };
  const { urn } = its, name = its.part ? `${its.title} ${its.part}` : its.title;
  if (r?.coming || p?.coming) {
    return el('div.card', {}, el('p', {}, r?.coming ? r.far ? 'Your phone is reading it…' : 'One moment…' : p.putting ? 'Putting it in your library…' : `It’s coming, ${size(p.packed)}…`), el('progress', { value: r?.coming ? r.far : p.came / p.packed, 'aria-label': `Getting ${name}` }));
  }
  const wrong = (r?.trouble || p?.trouble) && el('p.wrong', {}, r?.trouble || p.trouble);
  if (its.here) {
    return [wrong, el('div.row.actions', {}, el('button.primary', { onclick: () => app.go({ at: 'reader', urn, part }) }, part ? `Read ${its.title} ${part}` : 'Read'),
      el('button', { onclick: () => app.go({ at: 'learn', urn, part }) }, 'Words to learn'), el('button', { onclick: () => app.go({ at: 'search', lang: its.lang, urn, title: its.title }) }, 'Search in it'),
      el('button', { onclick: () => app.go({ at: 'rare', urn }) }, 'Rare words')),
    its.simply && !its.own && p && el('div.card', {}, el('p', {}, 'Your phone has read this one by itself. There’s a better version of it now.'), el('button', { onclick: get(p.name) }, `Download it, ${size(p.packed)}`)),
    its.simply && !(p && !its.own) && model && el('div.card', {}, model.here ? [el('p', {}, `Your phone looked its words up one by one. With ${model.title} it can read each in its sentence now.`), el('button', { onclick: again }, 'Read it again')]
      : [el('p', {}, better(model)), el('button', { onclick: get(model.name) }, `Download ${model.title}, ${size(model.packed)}`)]),
    p?.here && p.old && el('p', {}, el('button', { onclick: get(p.name) }, `Update, ${size(p.packed)}`)),
    el('div.row.actions', {}, its.own && el('button', { onclick: () => app.go({ at: 'own', urn }) }, 'Change the text'),
      el('button', { onclick: e => sure(e.target, () => doing(e.target, () => remove(its, p))) }, its.own ? 'Delete it for good' : 'Delete from the phone'))];
  }
  if (p) return [wrong, el('button.primary', { onclick: get(p.name) }, `Download, ${size(p.packed)}`), hide(its)];
  const forms = app.packs.find(x => x.name === FORMS[its.lang]), seconds = Math.max(5, Math.round((its.words || 5000) / SPEED / 5) * 5);
  if (!app.here[its.lang].length || !forms?.here) {
    return [el('p.note', {}, `Your phone can read this one by itself, with a ${LANGS[its.lang]} dictionary and the word forms.`), el('button', { onclick: () => app.go({ at: 'packs' }) }, 'Get them')];
  }
  const takes = seconds < 90 ? `about ${seconds} seconds` : `some ${Math.round(seconds / 60)} minutes`;
  return [wrong, el('div.card', {}, el('p', {}, 'This one isn’t ready-made. Your phone can download it from the collection and ', model?.here ? `read it by itself with ${model.title}, nearly as well as the ready-made ones. It takes ${takes}.`
    : `look up its words by itself. It gets some 95 words in 100 as the ready-made texts have them, and takes ${takes}.`), el('button.primary', { onclick: again }, 'Read it in')),
  model && !model.here && !model.coming && el('p', {}, better(model), ' ', el('button.plain', { onclick: get(model.name) }, `Download it, ${size(model.packed)}`)), hide(its)];
}

const better = model => `With ${model.title} your phone reads each word in its sentence, and gets nearly all of them as the ready-made texts have them.`;
const hide = its => its.known !== null && el('p', {}, el('button.plain', { onclick: e => doing(e.target, async () => { await ask('hide', { urn: its.urn }); shown = {}; app.leave(); }) }, 'Don’t recommend this one'));

async function remove(its, p) {
  if (its.own) await ask('forget_own', { urn: its.urn }); else if (p?.here) await send('remove', { name: p.name }); else await ask('remove', { urn: its.urn });
  app.gone(its.urn);
  app.leave();
}

// ---------------------------------------------------------------- the words to learn for it
export function learn(state) {
  const { urn } = state, body = el('div');
  let part = state.part ?? '', its = null, picked = new Set();
  const again = async () => {
    if (!app.ready) { fill(body, el('p.small', {}, 'One moment…')); return; }
    fill(body, el('p.small', {}, 'Counting its words…'));
    try { its = await ask('to_learn', { urn, part }); picked = new Set(its.words.slice(0, 20).map(w => w.unit)); draw(); } catch (e) { fill(body, app.trouble(e)); }
  };
  const draw = () => {
    const add = async () => {
      const done = await ask('learn', { urn, part, units: [...picked] });
      await app.dayNow();
      app.say(`${done.made} new card${done.made === 1 ? '' : 's'} in ${done.deck.replaceAll('::', ' › ')}.`);
      setTimeout(() => app.say(''), 3500);
      again();
    };
    const button = el('button.primary', { onclick: e => doing(e.target, add) }), count = () => { button.textContent = `Add ${picked.size} card${picked.size === 1 ? '' : 's'}`; button.disabled = !picked.size; };
    count();
    fill(body, el('p.lead', {}, el('span.word', {}, its.title), its.parts.length > 0 && [' ', el('select', { 'aria-label': 'Which part', onchange: e => { part = e.target.value; app.remember({ part }); again(); } },
      el('option', { value: '' }, 'all of it'), its.parts.map(p => el('option', { value: p, selected: p === part }, p)))]),
    el('p', {}, its.total ? `You have cards for ${its.have} % of its words. ${its.marks.slice(0, 2).map(m => `${m.words.toLocaleString('en')} more make it ${m.pct} %`).join(', ')}.` : 'You have a card for every word in it.'),
    its.total > 0 && [el('p.small', {}, 'The commonest first:'), el('ul', {}, its.words.map(w => el('li', {}, el('label.tick', {}, el('input', { type: 'checkbox', checked: picked.has(w.unit), onchange: e => { picked[e.target.checked ? 'add' : 'delete'](w.unit); count(); } }),
      el('span', {}, el('span.word', { lang: langOf(w.front) }, w.front), ` ${w.back} `, el('span.small', {}, `${w.times}×`)))))),
    el('div.stuck', {}, button)]);
  };
  again();
  return { title: 'Words to learn', page: [app.top('Words to learn'), body], again: () => { if (!its) again(); } };
}
