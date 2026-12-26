// The dictionaries: what there is, what's on the phone, and getting it there.
import { app } from './app.js';
import { el, fill, size } from './parts.js';
import { send } from './python.js';

const LANGS = { grc: 'Greek', la: 'Latin', both: 'Greek and Latin' };

export function packs() {
  const room = el('p.small');
  if (app.ready) send('room').then(({ usage = 0, kept }) => {
    room.textContent = `The app takes ${size(usage)} on your phone. ${kept ? 'The phone keeps it until you delete it.'
      : 'If the phone runs out of room, it may clear this, and you’d download it again.'}`;
  }).catch(() => {});
  return {
    title: 'Dictionaries',
    page: [app.top('Dictionaries'), el('p.lead', {}, 'What you download stays on your phone and needs no internet.'),
      !app.ready && el('p.small', {}, 'One moment…'), app.ready && Object.entries(LANGS).map(([lang, name]) =>
        el('section', {}, el('h2', {}, name), app.packs.filter(p => ['dictionary', 'model'].includes(p.kind) && p.lang === lang).map(p => pack(p.name)))), room],
  };
}

/** Some of them with one button, for the first page. */
export function pair(title, about, names) {
  const box = el('div.card', { 'data-packs': names.join(' ') }), draw = () => {
    const its = app.packs.filter(p => names.includes(p.name)), all = its.reduce((n, p) => n + p.packed, 0);
    const came = its.reduce((n, p) => n + (p.here ? p.packed : p.came), 0), wrong = its.find(p => p.trouble)?.trouble, bar = box.querySelector('progress');
    const coming = its.some(p => p.coming), far = `${size(came)} of ${size(all)}${its.some(p => p.waiting) ? '. Waiting for a connection…' : ''}`;
    if (coming && bar) { bar.value = came / all; box.querySelector('.far').textContent = far; return; }
    fill(box, el('h2', {}, title), el('p', {}, about), wrong && el('p.wrong', {}, wrong), coming
      ? [el('progress', { value: came / all, 'aria-label': `Downloading ${title}` }), el('span.small.far', {}, far)]
      : el('button.primary', { onclick: () => names.forEach(n => get(n)()) }, came ? `Go on, ${size(all - came)} left` : `Download ${title}, ${size(all)}`));
  };
  draw();
  app.watch(box, draw);
  return box;
}

/** What's coming now, while there's something to do already. */
export function coming() {
  const box = el('div'), draw = () => {
    const its = [...app.packs.filter(p => p.coming).map(p => [p.title.split(' · ')[0], p.putting ? 'is being put in your library' : ['is coming: ', far(p)], p.came / p.packed]),
      ...[...app.readings.values()].filter(r => r.coming).map(r => [r.title, 'is being read by your phone', r.far])];
    fill(box, its.length > 0 && el('div.card', {}, its.slice(0, 3).map(([title, what, far]) => [el('p', {}, `${title} `, what), el('progress', { value: far, 'aria-label': title })]),
      its.length > 3 && el('p.small', {}, `And ${its.length - 3} more after that.`)));
  };
  draw();
  app.watch(box, draw);
  return box;
}

/** One of them, which changes as its download gets on. */
function pack(name) {
  const box = el('div.pack', { 'data-pack': name });
  let drawn = '';
  const draw = () => {
    const p = app.packs.find(x => x.name === name), now = [p.here, p.old, p.coming, p.waiting, p.trouble].join(), bar = box.querySelector('progress');
    if (now === drawn && bar) { bar.value = p.came / p.packed; box.querySelector('.far').textContent = far(p); return; }
    if (now === drawn) return;
    drawn = now;
    const [title, more] = p.title.split(' · ');
    fill(box, el('h2', {}, title), el('p', {}, more && `${more}. `, p.about), doing(p),
      el('p.small', {}, `${p.credit}. `, el('a', { href: p.link, target: '_blank', rel: 'noopener' }, p.license)));
  };
  draw();
  app.watch(box, draw);
  return box;
}

const far = p => p.waiting ? `${size(p.came)} of ${size(p.packed)}. Waiting for a connection…` : `${size(p.came)} of ${size(p.packed)}`;
export const get = name => () => { navigator.storage.persist?.().catch(() => {}); send('get', { name }).catch(e => app.say(e.message)); };

function doing(p) {
  const { name } = p, title = p.title.split(' · ')[0];
  if (p.coming) {
    return [el('progress', { value: p.came / p.packed, 'aria-label': `Downloading ${title}` }),
      el('div.row', {}, el('span.small.far', {}, far(p)), el('button', { onclick: () => send('stop', { name }), 'aria-label': `Stop downloading ${title}` }, 'Stop'))];
  }
  const wrong = p.trouble && el('p.small.wrong', {}, p.trouble);
  if (p.here) {
    return [wrong, el('div.row', {}, el('span.small', {}, `On your phone, ${size(p.size)}`),
      p.old && el('button.primary', { onclick: get(name) }, `Update, ${size(p.packed)}`),
      el('button', { 'aria-label': `Delete ${title} from the phone`, onclick: e => sure(e.target, () => send('remove', { name })) }, 'Delete'))];
  }
  const says = p.came ? `Go on, ${size(p.packed - p.came)} left` : `Download, ${size(p.packed)}`;
  return [wrong, el('div.row', {}, el('button.primary', { 'aria-label': `${title}: ${says}`, onclick: get(name) }, says))];
}

/** A button that asks once more before it does something. */
export function sure(button, then, says = 'Really delete?') {
  if (button.dataset.sure) { then(button); return; }
  const was = button.textContent;
  button.dataset.sure = 'yes';
  button.textContent = says;
  setTimeout(() => { delete button.dataset.sure; button.textContent = was; }, 4000);
}
