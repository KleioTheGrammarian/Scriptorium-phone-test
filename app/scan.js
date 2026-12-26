// Verse to scan: which metre and how, then line after line from somebody's own texts. Each syllable is marked long or short with one of
// two large buttons, or the feet are chosen from the first on. Then it's shown how the line scans, and why.
import { app } from './app.js';
import { doing } from './cards.js';
import { el, fill } from './parts.js';
import { languages, over, pick, round } from './practice.js';
import { ask } from './python.js';

const FEET = { LSS: '– ⏑ ⏑', LL: '– –' }, SIGN = { L: 'long', S: 'short', X: 'either' }, SHOWN = { L: '–', S: '⏑', X: '×' };
const ABOUT = { mark: 'Each syllable of a line is long (–) or short (⏑).', feet: 'Each foot of a line is – ⏑ ⏑ or – –, from the first on.' };

export function scansion(state) {
  const body = el('div'), again = async () => {
    if (!app.ready) { fill(body, el('p.small', {}, 'One moment…')); return; }
    try { draw(await ask('scan_choices', { lang: state.lang ?? '' })); app.settled(); } catch (e) { fill(body, app.trouble(e)); }
  };

  function draw(its) {
    let { way } = its, chosen = new Set(its.chosen);
    const what = el('div'), there = () => Object.fromEntries(Object.entries(its.kinds).filter(([k]) => way === 'mark' || its.with_feet.includes(k)));
    const show = () => {
      const kinds = there(), on = [...chosen].filter(k => k in kinds);
      fill(what, pick('What to do', its.ways, x => x === way, x => { way = x; show(); }), el('p.small.first', {}, ABOUT[way]), el('h2', {}, 'Which metres'),
        pick('Which metres', { '': 'Every metre', ...kinds }, x => x ? chosen.has(x) : !on.length, x => { if (!x) chosen = new Set(); else if (chosen.has(x)) chosen.delete(x); else chosen.add(x); show(); }),
        el('div.row.actions', {}, el('button.primary', { onclick: () => app.go({ at: 'scanning', its: { lang: its.lang, way, kinds: on } }) }, 'Begin')));
    };
    show();
    fill(body, languages(its.langs, its.lang, lang => { state.lang = lang; app.remember({ lang }); again(); }), its.there ? what
      : [el('p.lead', {}, `The lines come from the verse on your phone, and there’s none in ${its.langs[its.lang]} yet. ${its.lang === 'la' ? 'The Aeneid or Ovid’s Metamorphoses' : 'Homer’s Iliad or Odyssey'} would do.`),
        el('button.primary', { onclick: () => app.go({ at: 'library' }) }, 'Library')]);
  }
  again();
  return { title: 'Scansion', page: [app.top('Scansion'), body], again };
}

export function scanning(state) {
  let q = null, given = [], at = 0, said = null;
  const free = k => q.syllables[k][4], move = by => { let k = at + by; while (q.syllables[k] && free(k)) k += by; if (q.syllables[k]) at = k; };
  const begin = () => its.go('begin_scan', state.its, 'Looking for lines…');
  const its = round('Scansion', what => {
    if (what.right !== undefined) said = what;
    else if (what !== q) { q = what; said = null; if (!q.over) { given = q.way === 'mark' ? q.syllables.map(() => '') : q.feet.filter(f => !f).map(() => ''); at = 0; if (q.way === 'mark' && free(0)) move(1); } }
    if (q.over) return ended();
    return { where: [`${(said ?? q).done} of ${q.of} done`, q.again && ' · again'], body: [el('div', {}, el('b', {}, q.metre), el('div.small', {}, q.source)), line(), told, said ? answer() : asked()], bottom: said ? next() : marks() };
  });
  const told = el('p.small', { role: 'status' });

  function ended() {
    if (!q.of) return over('There are none', 'There are no lines in this metre among your texts that the app is sure of.', el('button.primary', { onclick: () => app.leave() }, 'Choose another'));
    return over('Done', `You scanned ${q.first === q.of ? 'all' : `${q.first} of the`} ${q.of} lines right the first time.`, el('button.primary', { onclick: begin }, 'Another round'), el('button.plain', { onclick: () => app.leave() }, 'Close'));
  }

  // ---------------------------------------------------------------- the line
  /** The feet that were chosen, laid along the line from its start: for each syllable its foot's number, its mark and the foot's name. */
  function laid() {
    const out = [];
    let n = 0;
    for (const [i, fixed] of q.feet.entries()) { const foot = fixed ?? given[n++]; if (!foot) break; for (const m of foot) out.push([i, m, { LSS: 'dactyl', LL: 'spondee' }[foot] ?? 'part']); }
    return out;
  }

  function line() {
    const feet = q.way === 'feet' && !said ? laid() : [], text = q.text;
    fill(told, over_());
    return el('p.scan-line', { lang: q.lang }, q.syllables.map(([a, b, from, to, either], k) => {
      const mark = said ? said.lengths[k] : either && q.way === 'mark' ? 'X' : q.way === 'mark' ? given[k] : feet[k]?.[1], band = said && said.bands.findIndex(f => from < f[1]);
      const edges = [...new Set([a, from, to, b, ...q.unheard.flat().filter(x => x > a && x < b)])].sort((x, y) => x - y);
      const wrong = said && said.wrong.includes(q.way === 'mark' ? k : q.feet.slice(0, band).filter(f => !f).length) && (q.way === 'mark' || q.feet[band] === null);
      const inside = edges.slice(0, -1).map((x, i) => el('span', { class: q.unheard.some(([c, d]) => x >= c && x < d) ? 'unheard' : null, 'data-q': x === from && mark ? SIGN[mark] : null }, text.slice(x, edges[i + 1])));
      return el('span', { class: ['syl', said ? `ft ${said.bands[band]?.[2] || 'part'}` : feet[k]?.[2] ?? '', (said ? band : feet[k]?.[0] ?? k) % 2 ? 'odd' : '',
        !said && q.way === 'mark' && k === at ? 'here' : '', wrong ? 'not' : '', said && said.caesura !== null && a <= said.caesura && said.caesura < b ? 'rest' : ''].filter(Boolean).join(' '), 'data-k': k,
      role: 'button', 'aria-label': `${text.slice(a, b).trim()}${mark ? `, ${SIGN[mark]}` : ''}`, onclick: () => tap(k) }, inside);
    }));
  }

  function tap(k) {
    if (said) { fill(told, reason(k)); return; }
    if (q.way !== 'mark' || free(k)) return;
    at = k;
    its.show(q);
  }

  /** With all the feet chosen, whether they come to as many syllables as the line has. */
  function over_() {
    if (said || q.way !== 'feet' || given.some(f => !f)) return '';
    const by = q.syllables.length - q.rest - laid().length, n = Math.abs(by);
    return by && `With these feet the line would have ${n} ${by < 0 ? 'more' : 'fewer'} syllable${n === 1 ? '' : 's'} than it has.`;
  }

  // ---------------------------------------------------------------- marking it
  const ready = () => given.every((m, k) => m || q.way === 'mark' && free(k));
  const check = (whole = true) => its.go('say_scan', { given: whole ? given : null });

  function put(mark) {
    if (q.way === 'mark') { given[at] = mark; const next = given.findIndex((m, k) => k > at && !m && !free(k)); if (next >= 0) at = next; else move(1); }
    else { const n = given.findIndex(f => !f); if (n >= 0) given[n] = mark; }
    its.show(q);
  }

  function back() {
    if (q.way === 'mark') { if (!given[at]) move(-1); given[at] = ''; } else { const n = given.findLastIndex(f => f); if (n >= 0) given[n] = ''; }
    its.show(q);
  }

  const marks = () => el('div.stack', {}, el('div.two.signs', {}, Object.entries(q.way === 'mark' ? { L: 'Long', S: 'Short' } : FEET).map(([m, name]) => el('button', { onclick: () => put(m), 'aria-label': q.way === 'mark' ? name : m === 'LL' ? 'Two long syllables' : 'One long syllable and two short ones' },
    q.way === 'mark' ? [el('b', {}, SHOWN[m]), ` ${name}`] : el('b', {}, name)))),
  el('div.two', {}, el('button', { disabled: !given.some(Boolean), onclick: back }, 'Take back'), el('button.primary', { disabled: !ready(), onclick: () => check() }, 'Check')));

  const asked = () => [el('button.plain', { onclick: () => check(false) }, 'Show me how it scans'),
    el('details.more', {}, el('summary', {}, 'How to tell'), el('p', {}, q.shape), q.rules.map(r => el('p.small', {}, r)))];

  // ---------------------------------------------------------------- the answer
  const reason = k => { const [a, b] = q.syllables[k]; return [el('b.word', { lang: q.lang }, q.text.slice(a, b).trim()), ` ${SHOWN[said.lengths[k]]}  `, said.whys[k]]; };
  const answer = () => el('div.told', {}, el('h2', { class: said.right ? 'good' : said.heading.startsWith('How') ? null : 'wrong' }, said.heading), said.about && el('p', {}, said.about),
    said.explain.map(k => el('p', {}, reason(k))), el('p.small', {}, 'Tap any syllable to see why it’s long or short.'),
    said.resting && el('p.small', {}, 'The orange lines are the caesura, a word’s end inside a foot, where the voice can rest: after ', el('span.word', { lang: q.lang }, said.resting), '.'),
    el('button.plain', { onclick: e => doing(e.target, open) }, 'Open it in its text'));
  const next = () => el('button.primary', { onclick: () => its.go('next_scan', {}, 'Looking for lines…') }, 'Next');
  const open = async () => { const at = await ask('scan_place'); if (at) app.go({ at: 'reader', urn: at.urn, page: at.page, tapped: [at.p, at.s] }); };

  its.page.page.addEventListener('keydown', e => {
    if (!q || q.over || said || e.ctrlKey || e.metaKey || e.altKey) return;
    const mark = q.way === 'mark' ? { ArrowUp: 'L', ArrowDown: 'S' }[e.key] : { 3: 'LSS', 2: 'LL' }[e.key];
    if (mark) put(mark); else if (e.key === 'Backspace') back(); else return;
    e.preventDefault();
  });
  its.page.again = () => { if (app.ready && !its.begun) { its.begun = true; begin(); } };
  its.page.again();
  return its.page;
}
