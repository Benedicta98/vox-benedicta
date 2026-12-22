/* Keeps the app itself on the device, so that it opens without a connection. Learners' data is
   never put here: the app keeps that in its own store and removes it on signing out. The one
   exception are the files a teacher marked as keepable; signing out removes those too. */
const VERSION = '__VERSION__';
const FILES = ['__FILES__'];
const SHELL = 'irz-shell-' + VERSION;
const KEPT = 'irz-files';
/** The app's own folder; the website around it is none of this worker's business. */
const BASE = new URL(self.registration.scope).pathname;

self.addEventListener('install', e => e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('irz-shell-') && k !== SHELL) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('message', e => { if (e.data === 'now') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const { request } = e, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith(BASE)) return;
  const path = url.pathname.slice(BASE.length);
  if (/^api\/materials\/\d+\/(file|xml|play)$/.test(path)) { if (!request.headers.has('range')) e.respondWith(material(request)); return; }
  if (path.startsWith('api/')) return;
  e.respondWith((async () => {
    const shell = await caches.open(SHELL);
    if (request.mode === 'navigate') return (await shell.match(BASE)) ?? fetch(request);
    const kept = await shell.match(request, { ignoreSearch: true });
    if (kept) return kept;
    const r = await fetch(request);
    if (r.ok && path.startsWith('pdf/')) await shell.put(request, r.clone()).catch(() => {});
    return r;
  })());
});

/** The server decides every time; only without a connection does the kept copy speak. */
async function material(request) {
  try {
    const r = await fetch(request);
    const c = await caches.open(KEPT);
    if (r.ok && r.headers.get('X-Keepable') === '1') await c.put(request, r.clone()).catch(() => {});
    else await c.delete(request);
    return r;
  } catch (err) {
    const kept = await (await caches.open(KEPT)).match(request);
    if (kept) return kept;
    throw err;
  }
}
