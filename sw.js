// Keeps the page and Python for use without the internet. The large files aren't kept here: they're in the phone's own storage already.
const NAME = 'scriptorium-test-2', OURS = ['./', 'index.html', 'page.js', 'worker.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'py/core.zip', 'py/work.py', 'py/net.py', 'data/files.json', 'data/right.json'];
addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(OURS)).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(all => Promise.all(all.filter(n => n.startsWith('scriptorium-test-') && n !== NAME).map(n => caches.delete(n)))).then(() => clients.claim())));
addEventListener('fetch', e => {
  const u = new URL(e.request.url), python = u.host === 'cdn.jsdelivr.net' && u.pathname.startsWith('/pyodide/');
  if (e.request.method !== 'GET' || !python && u.origin !== location.origin || /\.gz\.\d+$/.test(u.pathname)) return;
  e.respondWith((async () => {
    const c = await caches.open(NAME), had = await c.match(e.request, { ignoreSearch: true });
    const fresh = () => fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (python) return had || fresh();                          // (a fixed version: it never changes)
    return fresh().catch(() => had || Response.error());        // ours: the newest there is, or what's kept
  })());
});
