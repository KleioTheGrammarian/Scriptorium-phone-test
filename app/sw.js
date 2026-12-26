// Keeps the app on the phone, so that it needs no internet: the pages, the program and Python, each checked against what it must add up
// to. maintenance/build_phone.py writes in here what there is. A new build is fetched beside the one in use, taking over what hasn't
// changed, and is used from the next start on: never half of one and half of the other. The dictionaries aren't kept here: they're
// among the phone's files (worker.js).
const BUILD = "079e170dd9";
const KEEP = {
 "app.js": [
  "sha256-9D8IAhPF4tUJR56+t6DiHhjeFRgjcgWHj6opMv2rwrs=",
  18835
 ],
 "both.js": [
  "sha256-E4RjANMP4SiShWvnS8xjZ4ztpfmrDA3yVkwgLYeWQ4M=",
  15250
 ],
 "cards.js": [
  "sha256-/rvkFPhKL73LaZ1GZsqIa2b602yV03+6iQCN4ndSqFI=",
  19417
 ],
 "copies.js": [
  "sha256-a0sqDuAcLJrev2z68IK5NRQRQSVUIMmAqxI+wg/zaHU=",
  4110
 ],
 "core.zip": [
  "sha256-bjcyAcsWhKCGn7arRkoafPiBuuz7Kkhrrr6gnem+zUo=",
  3021668
 ],
 "dropbox.js": [
  "sha256-VXU0H5pDiaXYuRTB/3ExHetldLn2xuKtnzzgTr0xrxk=",
  9913
 ],
 "dropbox.json": [
  "sha256-8T36FuvPUVCfRgqzFyy+vWqsyqmei8GPq39Oj984dEQ=",
  63
 ],
 "files.js": [
  "sha256-YGLq3ktWI0J0DfgI3HjOmx4ERAebou74kNEJMPaEIBc=",
  18196
 ],
 "folder.js": [
  "sha256-GOeM2Vb62oWuVTag6I2fUu7MH67MqyddiP2GcMoseDo=",
  6413
 ],
 "fonts.css": [
  "sha256-+IbBSdfov4/dfqIm1aSthU83dNGxm36Uw0E2rdGLkYo=",
  41
 ],
 "forms.js": [
  "sha256-MmGRA9GXvaO6+6Z4iw0zGPzUEjIBzmmwzgxbGDcsExs=",
  9393
 ],
 "greek.js": [
  "sha256-4fJ+ryjA0idU64KwvelNGdzhLHGG5JBZfAKwUgz48Wk=",
  3635
 ],
 "icon-180.png": [
  "sha256-HXkIz2OaCX62DOB3dHZtFY/xM4Sq/ugbm40gTLlCFsk=",
  697
 ],
 "icon-192.png": [
  "sha256-JsnKPgXWgAlTCS9hY2IP0sUVBvJPQ3EilIZ+ljX6IMw=",
  765
 ],
 "icon-512.png": [
  "sha256-ClF+XvDIyVuSCq66qwTRZUy4wycjC6Nvosk9gHafI/s=",
  3263
 ],
 "index.html": [
  "sha256-u/4z5Bzm8RlJ53fzGEIGeCeiQYOINWzcVHCaAnBKrP8=",
  1285
 ],
 "letters.js": [
  "sha256-mu8GEyqyqb/J85VTrJFJEIZDIZj2r6eztrJUAUKISl4=",
  3382
 ],
 "library.js": [
  "sha256-Ie7v+SghYsR72dEHgWpc3a7Kt3KElr0m8qykQ1bS/Z4=",
  17861
 ],
 "manifest.webmanifest": [
  "sha256-OeXrgwb51NNoFIH+5MM+iYEGY8TJxrSyNf4IqOP1WDs=",
  592
 ],
 "more.js": [
  "sha256-OhfgjLMBfULEBFTyW5OCzO0Od9VirhJl6bYdLNDPkgU=",
  5234
 ],
 "mount.js": [
  "sha256-B8IzAPS9B56DLWECzJqLBTajyrsjwK+UNE6VtP7lYxc=",
  3667
 ],
 "network.js": [
  "sha256-wtED0VHHVN9KBu7nzaC8SoLFAXoaJeMeiW4q2x7hSvc=",
  9101
 ],
 "own.js": [
  "sha256-7sIYubK4xEgBbKCNeRzZVfPUiWyEkcVoO1436NfkCEA=",
  4034
 ],
 "packs.js": [
  "sha256-3ZjyEqsZ/miYCNzps2rWrrR6GkHb/tOcePGhaKk3GJc=",
  5379
 ],
 "panel.js": [
  "sha256-oxnG/pimPGnw4FxRCYrdWu4IvW3w01iObw65AI/sAiA=",
  8670
 ],
 "parts.js": [
  "sha256-7Yl36WoPYNs95PzixQHSW0skpAS0UR1S5bJtb5+Kay8=",
  3638
 ],
 "practice.js": [
  "sha256-hDlssfQkiWjTIMeNERKdWVlAXmlf48Op0GMfdDkriHM=",
  4626
 ],
 "python.js": [
  "sha256-O69NigNGpA4ugj2etUMD4MsVRwBHILFCQpGrAreO6Ek=",
  2190
 ],
 "python/pyodide-lock.json": [
  "sha256-XcL8EZEIvBSMdFfchudnW1yH4cr9QgucNMHq73s2wBA=",
  119077
 ],
 "python/pyodide.asm.mjs": [
  "sha256-IlFLi+aYDiigLIsdY4fOjf5mb8Tt+NVHz/Xc4p/02XI=",
  1250259
 ],
 "python/pyodide.asm.wasm": [
  "sha256-4U1JzsqbSg4nTqkY86iY3i04gLblVzps/hoiZ+zHAyk=",
  9597892
 ],
 "python/pyodide.mjs": [
  "sha256-G7jMFPlAWqp81OAMEu3QqFOd6cwCZhjW7lqWY/Nn3HA=",
  17758
 ],
 "python/python_stdlib.zip": [
  "sha256-K9M5ShRb+75bvJ2darkTaru5hsb+9sFCs6KWIieqXCg=",
  2545550
 ],
 "reader.js": [
  "sha256-4mXPTuFsNsD0LTg+glj4X+cWBwAd8Gju7iC/URkMOuk=",
  21742
 ],
 "reminders.js": [
  "sha256-XhXmAsZUkZaqsg8A44GERdfN/99jBBhgYRo//mFLXMY=",
  8117
 ],
 "review.js": [
  "sha256-DFkBCkKcSvfWJ0KfQumUZXJylXqjx8qN7Dpj1mgohds=",
  9092
 ],
 "scan.js": [
  "sha256-nIkI/ly/5BLghowZZI6n+78/8nJQZ9Oi9IWwRi4vDJo=",
  9399
 ],
 "search.js": [
  "sha256-zm+xsD+WY7tCWvKjDYTW2mrwZoEznxtccIAsSWPrZ5A=",
  7234
 ],
 "sentences.js": [
  "sha256-RziOPVJgGQdczMSO3KWpNdUoAdsd+j8uy8LbRGHJ/OQ=",
  9694
 ],
 "shared.js": [
  "sha256-/a6O2tuRpPeTc+Woz1ZYgT0FOchdC1sIKFjvcXnbw2I=",
  4734
 ],
 "style.css": [
  "sha256-kjno904OhhfrlOszD76Zdho4GvfJqpih5AQGKXbFQN0=",
  30553
 ],
 "texts.js": [
  "sha256-SOrmq4VnfxwZ0/jZYc9LJ3KASqrnvojAE17+Eyx6ByE=",
  4397
 ],
 "theme.js": [
  "sha256-xnCvBVGoTNWUk+TYDvLbxOl1LSgLOkbZkcE3MiDoexk=",
  1019
 ],
 "together.js": [
  "sha256-XumwlimOEjRxI0LUV8v/QzIkcKB8dmlyQ2IdB7c7a8I=",
  17389
 ],
 "uses.js": [
  "sha256-eX9IN2lEjEdwIVVKW7fsANIxdTRPWwHgfTrNrzGG8HY=",
  4706
 ],
 "weeks.js": [
  "sha256-lSlqw0H/6ll6Ix6ItArJO+9R/3thzS4BrMWSkcncCro=",
  4911
 ],
 "words.js": [
  "sha256-nyHrU7Gi9oArEj6Sg8r+p71kWRcto8/c6u8uTGNIrf4=",
  11572
 ],
 "worker.js": [
  "sha256-Qdz0j0E9fkbSG3q8codMheVNEXD2rLHOYLwGSfHM0T0=",
  21906
 ],
 "write.js": [
  "sha256-oy2IGq6cIo4The3viBCDqToaUfmUUiowJSyiVUmWnbA=",
  4506
 ],
 "dictionaries/all.json": [
  "sha256-g4mHGwgJ2NRp0fY5gVFSSuiE2NZtC+c6wVsDQL9or+I=",
  15441
 ],
 "texts/all.json": [
  "sha256-kLT9kt9N76RVBAaixjYKfbeszEfIINizS+ZCsvMD3N4=",
  100896
 ]
};                                 // { name: [what it adds up to, bytes] }
const OURS = 'scriptorium-app-', NAME = OURS + BUILD, LIST = 'kept.json', AT_ONCE = 4;
const whole = name => new URL(name, registration.scope).href;

async function told(its) { for (const c of await clients.matchAll({ includeUncontrolled: true, type: 'window' })) c.postMessage(its); }

/** What an older build has, by what it adds up to. */
async function had() {
  const its = new Map();
  for (const name of await caches.keys()) {
    if (!name.startsWith(OURS) || name === NAME) continue;
    const cache = await caches.open(name), list = await (await cache.match(whole(LIST)))?.json() ?? {};
    for (const [file, [sum]] of Object.entries(list)) its.set(sum, [cache, whole(file)]);
  }
  return its;
}

async function keep() {
  const cache = await caches.open(NAME), old = await had(), left = Object.entries(KEEP), all = left.reduce((n, [, its]) => n + its[1], 0);
  let done = 0, last = 0;
  const came = n => { done += n; if (Date.now() - last > 200 || done === all) { last = Date.now(); told({ kept: Math.min(1, done / all) }); } };
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let next; (next = left.shift());) {
      const [name, [sum, bytes]] = next, url = whole(name), its = old.get(sum), same = await cache.match(url) ?? await its?.[0].match(its[1]);
      if (same) came(bytes);
      await cache.put(url, same ?? await fetched(url, sum, came));
    }
  }));
  await cache.put(whole(LIST), new Response(JSON.stringify(KEEP)));
}

/** A file, whole and right. `came` is told of the bytes as they come. */
async function fetched(url, sum, came) {
  for (let tries = 0; ; tries++) {
    let n = 0;
    try {
      const r = await fetch(url, { cache: tries ? 'reload' : 'no-cache' }), its = [], same = r.clone();
      if (!r.ok) throw new Error(`${url}: ${r.status}`);
      for (const from = r.body.getReader(); ;) {
        const { done, value } = await from.read();
        if (done) break;
        its.push(value);
        n += value.length;
        came(value.length);
      }
      const body = await new Blob(its).arrayBuffer(), is = new Uint8Array(await crypto.subtle.digest('SHA-256', body));
      if (`sha256-${btoa(String.fromCharCode(...is))}` !== sum) throw new Error(`${url} isn't what it should be`);
      return same;
    } catch (e) {
      came(-n);
      if (tries >= 4) throw e;
      await new Promise(done => setTimeout(done, 1000 * 2 ** tries));
    }
  }
}

addEventListener('install', e => e.waitUntil(keep()));
addEventListener('activate', e => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith(OURS) && name !== NAME) await caches.delete(name);
  await clients.claim();
})()));
addEventListener('message', e => { if (e.data === 'go on') skipWaiting(); });

const KEPT = new Set(Object.keys(KEEP).map(whole));
addEventListener('fetch', e => {
  const url = e.request.url.split(/[?#]/)[0], name = url === registration.scope ? whole('index.html') : url;
  if (e.request.method !== 'GET' || !KEPT.has(name)) return;
  e.respondWith(caches.open(NAME).then(c => c.match(name)).then(r => r ?? fetch(e.request)));
});
