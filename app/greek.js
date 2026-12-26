// Writing Greek with any keyboard: a row of accents and breathings under a field, which go on the letter before the cursor, and a button
// that has Latin letters come out as Greek ones, as in Beta Code.
import { el } from './parts.js';

const ACCENTS = ['\u0301', '\u0300', '\u0342'], BREATHINGS = ['\u0313', '\u0314'], LENGTHS = ['\u0304', '\u0306'];
const MARKS = [['ά', '\u0301', 'acute'], ['ὰ', '\u0300', 'grave'], ['ᾶ', '\u0342', 'circumflex'], ['ἀ', '\u0313', 'smooth breathing'],
  ['ἁ', '\u0314', 'rough breathing'], ['ᾳ', '\u0345', 'iota below'], ['ϊ', '\u0308', 'two dots'], ['ᾱ', '\u0304', 'long']];
const LETTERS = Object.fromEntries([...'abgdezhqiklmncoprstufxyw'].map((c, i) => [c, [...'αβγδεζηθικλμνξοπρστυφχψω'][i]]));
const GREEK = /[Ͱ-Ͽἀ-῿]/;

/** The text with a mark on its last letter, or without it if it has it already. */
export function marked(text, mark) {
  const its = /(\p{L})(\p{M}*)$/u.exec(text.normalize('NFD'));
  if (!its) return text;
  const alike = [ACCENTS, BREATHINGS, LENGTHS].find(x => x.includes(mark)) ?? [mark];
  const marks = [...its[2]].filter(m => !alike.includes(m)), had = its[2].includes(mark);
  // (breathings come before accents, and the iota last, or they aren't put together into one letter)
  const order = m => LENGTHS.includes(m) ? 0 : BREATHINGS.includes(m) || m === '\u0308' ? 1 : ACCENTS.includes(m) ? 2 : 3;
  const all = (had ? marks : [...marks, mark]).sort((a, b) => order(a) - order(b)).join('');
  return (text.normalize('NFD').slice(0, its.index) + its[1] + all).normalize('NFC');
}

/** Latin letters as the Greek ones they stand for: logos is λογος. */
export function inGreek(text) {
  return text.replace(/[a-z]/gi, c => { const g = LETTERS[c.toLowerCase()] ?? c; return c === c.toLowerCase() ? g : g.toUpperCase(); })
    .replace(/σ(?![\p{L}\p{M}])/gu, 'ς').replace(/ς(?=\p{L})/gu, 'σ');
}

/** The row for a field. It's there while somebody is writing in it, and the accents while there's Greek in it. */
export function greekRow(field) {
  let turning = false;
  const put = (from, to, text) => {
    field.setRangeText(text, from, to, 'end');
    field.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const key = (says, about, press, more = {}) => el('button', { type: 'button', 'aria-label': about, onpointerdown: e => e.preventDefault(), onclick: press, ...more }, says);
  const turn = key('abc → αβγ', 'Have Latin letters come out as Greek', () => { turning = !turning; show(); field.focus(); }, { 'aria-pressed': 'false' });
  const marks = MARKS.map(([says, mark, about]) => key(says, about, () => {
    const at = field.selectionStart, text = field.value.slice(0, at);
    put(0, at, marked(text, mark));
  }, { lang: 'grc' }));
  const row = el('div.greek', { role: 'group', 'aria-label': 'Greek letters and accents' }, turn, marks);
  function show() {
    row.hidden = document.activeElement !== field;
    turn.setAttribute('aria-pressed', String(turning));
    for (const b of marks) b.hidden = !turning && !GREEK.test(field.value);
  }
  field.addEventListener('focus', show);
  field.addEventListener('blur', () => setTimeout(show, 150));       // (after a tap on something below has arrived there)
  field.addEventListener('input', e => {
    const at = field.selectionStart;
    if (turning && !e.isComposing && /[a-z]/i.test(field.value.slice(0, at))) {
      const text = field.value.slice(0, at), from = /[a-zςσ]+$/i.exec(text)?.index ?? at;
      field.setRangeText(inGreek(text.slice(from)), from, at, 'end');
    }
    show();
  });
  show();
  return row;
}
