// Keeps the app on the phone, so that it needs no internet: the pages, the program and Python, each checked against what it must add up
// to. maintenance/build_phone.py writes in here what there is. A new build is fetched beside the one in use, taking over what hasn't
// changed, and is used from the next start on: never half of one and half of the other. The dictionaries aren't kept here: they're
// among the phone's files (worker.js).
const BUILD = "ff814a9742";
const KEEP = {
 "app.js": [
  "sha256-kX8YSJOmyS8wxU+GTAyaCdtipKk0IXNSR4gmIhp7Qz8=",
  13733
 ],
 "cards.js": [
  "sha256-37nUADQkCOq0MBRDegyZL95Ikotbo3qPPp8POfZRe4s=",
  18912
 ],
 "copies.js": [
  "sha256-a0sqDuAcLJrev2z68IK5NRQRQSVUIMmAqxI+wg/zaHU=",
  4110
 ],
 "core.zip": [
  "sha256-PFxIREzVG9Q0rLJj9ICurVwOHbAZwDfSdjBV3RsVJbY=",
  2543045
 ],
 "files.js": [
  "sha256-YGLq3ktWI0J0DfgI3HjOmx4ERAebou74kNEJMPaEIBc=",
  18196
 ],
 "fonts.css": [
  "sha256-+IbBSdfov4/dfqIm1aSthU83dNGxm36Uw0E2rdGLkYo=",
  41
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
 "manifest.webmanifest": [
  "sha256-LjxnE7h25p9nMeSXa58zUQFq2Ic9jNQ2PREvzZVBAH4=",
  436
 ],
 "more.js": [
  "sha256-nJ8KbTMIw18Mo+NAtKskoqxfwN1mi2ATTqQ6AWQ2VwM=",
  4727
 ],
 "mount.js": [
  "sha256-7e65TdUpxmoVOhEQbx5boujkmnVlJmSX+6I8OfJ7n7E=",
  3608
 ],
 "packs.js": [
  "sha256-yAx59iF1VjCqKhB2SLbbkOBnyWIeFtUD/ebadRIyzyE=",
  5025
 ],
 "parts.js": [
  "sha256-nDil2q9kF0vi4OLXCZJ/eq3Iqn/jo7OvjPZPYZ28Cz4=",
  3204
 ],
 "python.js": [
  "sha256-o7c+0dETjoM5uagurS6vcR8o1tZhjBoXEtpPoJOxXMo=",
  1834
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
  "sha256-cZKHQFM9WYWUz7A6iQhAwq26kioUeZLA8nlPotdOCUc=",
  28807
 ],
 "review.js": [
  "sha256-IV6uFx7O7NMuVtSIprESKFCVyNK+n7eCJ3c6pIXnbBc=",
  8342
 ],
 "style.css": [
  "sha256-Zjcf8lpRGiQ48E2I8LbEQF0Ak0J6pRCvY7kD1iYOEWg=",
  22842
 ],
 "texts.js": [
  "sha256-KwUxKqs52ijGUrLS44AbtG1CKsvmeAVbSrjT0OvTyno=",
  6098
 ],
 "theme.js": [
  "sha256-xnCvBVGoTNWUk+TYDvLbxOl1LSgLOkbZkcE3MiDoexk=",
  1019
 ],
 "words.js": [
  "sha256-rQoL81og8nM5TnZCI7sVxzLqgHcNJQHdajB/xMJfjco=",
  11276
 ],
 "worker.js": [
  "sha256-1Ggmj/dQZ6sALSZwAoRzrgMOJqGlI5spyL0dElYesVg=",
  12561
 ],
 "dictionaries/all.json": [
  "sha256-wKukLBSU/5JMng6+vOQM87Et3gP0JFegLrQmhvB9/qk=",
  10424
 ],
 "texts/all.json": [
  "sha256-mD4QRPYqTGJe/7cBgkneG4JDv2CTsA3SOcNaFjQDSRg=",
  12715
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
