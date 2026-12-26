// More: the dictionaries, how the app looks, and what it's made of.
import { app } from './app.js';
import { el, icon, kept } from './parts.js';
import { inAndroid } from './reminders.js';

const HOME = 'https://github.com/KleioTheGrammarian/Language-Scriptorium';

export function more() {
  const place = (at, picture, title, about) => el('li', {}, el('button.places', { onclick: () => app.go({ at }) }, icon(picture),
    el('span', {}, el('div', {}, title), el('div.small', {}, about)), icon('on')));
  const its = app.packs.filter(p => p.kind === 'dictionary');
  return {
    title: 'More',
    page: [app.top('More', false), el('ul.list', {},
      place('packs', 'book', 'Dictionaries', app.ready ? `${its.filter(p => p.here).length} of ${its.length} are on your phone` : 'What’s on your phone'),
      place('rules', 'cards', 'Cards', 'New ones a day, typed answers, how much to remember'),
      inAndroid() && place('reminders', 'bell', 'Pop-ups and reminders', 'Cards that come by themselves, and a word when some are due'),
      place('together', 'together', 'Phone and computer', 'Your cards, answers and marks the same on both'),
      place('copies', 'copy', 'Copies of your cards', 'Keep one safe, or open one from your computer'),
      place('looks', 'brush', 'Appearance', 'Dark or light, and how large the text is'),
      place('about', 'about', 'About Scriptorium', 'Whose work is in it, and which version this is'))],
  };
}

export function looks() {
  /** A row of choices, kept where theme.js looks for them. */
  const choice = (name, title, otherwise, its) => {
    const row = el('div.choice', { role: 'group', 'aria-label': title }, Object.entries(its).map(([value, says]) =>
      el('button', { 'data-value': value, onclick: () => { try { localStorage.setItem(name, value); } catch { /* (it's for this visit) */ } look.on(); mark(); } }, says)));
    const mark = () => { for (const b of row.children) b.setAttribute('aria-pressed', String(b.dataset.value === look.had(name, otherwise))); };
    mark();
    return el('div.setting', {}, el('h2', {}, title), row);
  };
  return {
    title: 'Appearance',
    page: [app.top('Appearance'), choice('theme', 'Colours', 'dark', { dark: 'Dark', light: 'Light', phone: 'As the phone' }),
      choice('size', 'Size of the text', '100', { 90: 'Small', 100: 'Normal', 115: 'Large', 135: 'Larger' }),
      el('div.card', {}, el('p.word', { lang: 'grc', style: { 'font-size': '1.35rem' } }, 'μῆνιν ἄειδε θεὰ Πηληϊάδεω Ἀχιλῆος'),
        el('p', {}, 'Sing, goddess, the wrath of Achilles, son of Peleus.'))],
  };
}

export function about() {
  const link = (href, text) => el('a', { href, target: '_blank', rel: 'noopener' }, text);
  return {
    title: 'About',
    page: [app.top('About Scriptorium'),
      el('p.lead', {}, 'Scriptorium is a free program for reading ancient Greek and Latin. This is its phone app, as far as it’s built.'),
      el('section', {}, el('h2', {}, 'Your data'), el('p.small', {}, 'What you look up, read and learn stays on your phone, and the app sends nothing about you anywhere, unless you connect Dropbox: then your cards, answers, '
        + 'marks and own texts go into your own Dropbox, to be the same on your computer. '
        + 'The English translations, and texts that aren’t ready-made, are fetched from GitHub, which sees that somebody asked for them.')),
      el('section', {}, el('h2', {}, 'Whose work is in it'), app.packs.filter(p => p.kind !== 'text').map(p => el('p.small', { style: { margin: '0 0 .7rem' } },
        el('b', {}, p.title.split(' · ')[0]), `: ${p.credit}. `, link(p.link, p.license))),
      [...new Map(app.packs.filter(p => p.kind === 'text').map(p => [p.credit, p])).values()].map(p => el('p.small', { style: { margin: '0 0 .7rem' } },
        el('b', {}, p.lang === 'la' ? 'Latin texts' : 'Greek texts'), `: ${p.credit}. `, link(p.link, p.license))),
      el('p.small', { style: { margin: '0 0 .7rem' } }, el('b', {}, 'The translations'), ': each says whose it is. From the Perseus Digital Library’s collections. ',
        link('https://creativecommons.org/licenses/by-sa/4.0/', 'Creative Commons Attribution-ShareAlike 4.0')),
      el('p.small', { style: { margin: '0 0 .7rem' } }, el('b', {}, 'Greek and Latin Top 1000'), ': the core vocabularies of Dickinson College Commentaries '
        + '(Christopher Francese), and the Scriptorium authors, with counts from the Perseus Digital Library. ',
      link('https://creativecommons.org/licenses/by-sa/4.0/', 'Creative Commons Attribution-ShareAlike 4.0')),
      el('p.small', { style: { margin: '0 0 .7rem' } }, el('b', {}, 'Python'), ': the Python Software Foundation. ', link('https://docs.python.org/3/license.html', 'PSF License'),
        '. In a browser: Pyodide and its contributors. ', link('https://github.com/pyodide/pyodide', 'Mozilla Public License 2.0')),
      el('p.small', {}, el('b', {}, 'Scriptorium'), ': the Scriptorium authors. ', link(HOME, 'GNU General Public License 3 or later; the source is on GitHub'))),
      el('p.small', {}, `Version ${app.version || kept.get('version', '')}${app.took ? `, started in ${(app.took / 1000).toFixed(1)} s` : ''}`)],
  };
}
