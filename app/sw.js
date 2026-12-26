// Keeps the app on the phone, so that it needs no internet: the pages, the program and Python, each checked against what it must add up
// to. maintenance/build_phone.py writes in here what there is. A new build is fetched beside the one in use, taking over what hasn't
// changed, and is used from the next start on: never half of one and half of the other. The dictionaries aren't kept here: they're
// among the phone's files (worker.js).
const BUILD = "14048de36b";
const KEEP = {
 "app.js": [
  "sha256-lV4S9/RI7cKkxltrXYW9d91OttlkzdFKJ34Ddu/dz2Q=",
  10848
 ],
 "core.zip": [
  "sha256-VN/15GPbsnnFv6+dwYiJzhLQiDNWq91WDQ9DLsyDeXg=",
  2287536
 ],
 "files.js": [
  "sha256-YGLq3ktWI0J0DfgI3HjOmx4ERAebou74kNEJMPaEIBc=",
  18196
 ],
 "fonts.css": [
  "sha256-+IbBSdfov4/dfqIm1aSthU83dNGxm36Uw0E2rdGLkYo=",
  41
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
  "sha256-0moXUAxHHPPd3U4B1mmhONaQi1eQ+agf7tvxjpNNAOg=",
  1279
 ],
 "manifest.webmanifest": [
  "sha256-LjxnE7h25p9nMeSXa58zUQFq2Ic9jNQ2PREvzZVBAH4=",
  436
 ],
 "more.js": [
  "sha256-fvWKRDIbtzR58OC80WCc36XS6uaGEIJHou3LmmRowvM=",
  3302
 ],
 "mount.js": [
  "sha256-7e65TdUpxmoVOhEQbx5boujkmnVlJmSX+6I8OfJ7n7E=",
  3608
 ],
 "packs.js": [
  "sha256-WvrBO/xOnY1CDrHf2iNsOKBvFb1LfboiukCI30lz7CM=",
  4970
 ],
 "parts.js": [
  "sha256-qdoH80vI0qIDDpFtOzTIN1RgIkZ9vXV0b+dZADoUbc4=",
  2980
 ],
 "python.js": [
  "sha256-o7c+0dETjoM5uagurS6vcR8o1tZhjBoXEtpPoJOxXMo=",
  1834
 ],
 "style.css": [
  "sha256-zJ1LZ/euy2846TNjGcL6e03D8w6w86jrz1ntJKNr4qM=",
  7980
 ],
 "theme.js": [
  "sha256-z0w8/Sd76MqsCkwVqYouJTxn7cbLKK8RS7UbVzmi8jQ=",
  881
 ],
 "words.js": [
  "sha256-yazDNI0QqytzefLwuNFuQNqNbUKDfrXCtHhrBvyqP7c=",
  10496
 ],
 "worker.js": [
  "sha256-TUTVuhlPwjEG9+kxm4Xzg90gFJX0C+pZLN2dcNnyGSo=",
  9446
 ],
 "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/pyodide-lock.json": [
  "sha256-XcL8EZEIvBSMdFfchudnW1yH4cr9QgucNMHq73s2wBA=",
  119077
 ],
 "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/pyodide.asm.mjs": [
  "sha256-IlFLi+aYDiigLIsdY4fOjf5mb8Tt+NVHz/Xc4p/02XI=",
  1250259
 ],
 "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/pyodide.asm.wasm": [
  "sha256-4U1JzsqbSg4nTqkY86iY3i04gLblVzps/hoiZ+zHAyk=",
  9597892
 ],
 "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/pyodide.mjs": [
  "sha256-G7jMFPlAWqp81OAMEu3QqFOd6cwCZhjW7lqWY/Nn3HA=",
  17758
 ],
 "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/python_stdlib.zip": [
  "sha256-K9M5ShRb+75bvJ2darkTaru5hsb+9sFCs6KWIieqXCg=",
  2545550
 ],
 "dictionaries/all.json": [
  "sha256-faqnzNCnBz7rbqltD5jEXOUK7cRwXTLI5nPDKvPa5nw=",
  10424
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
