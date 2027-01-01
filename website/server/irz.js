import { json, Refusal, same, sameOrigin } from './http.js';
import { messages } from './messages.js';

/**
 * The learning platform inside the site: its pages are static files under /irz/, its server runs
 * elsewhere (IRZ_BACKEND) and only answers this gateway, because only the two of them know IRZ_LINK_KEY.
 */
const ROOT = '/irz';
export const APP_HEADERS = {
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'",
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy': 'microphone=(self), camera=(), geolocation=(), payment=(), usb=()',
  'X-Robots-Tag': 'noindex, nofollow',
  'Cache-Control': 'no-cache',
};

/** Any address inside the app is the same page; the app itself finds out what to show. */
export async function app(request, env) {
  const url = new URL(request.url);
  if (request.method !== 'GET' && request.method !== 'HEAD') throw new Refusal(405, 'invalid');
  if (url.pathname.split('/').pop().includes('.'))
    return new Response('Nem található · Not found', { status: 404, headers: { 'X-Robots-Tag': 'noindex' } });
  const page = await env.ASSETS.fetch(new URL(`${ROOT}/`, url));
  const headers = new Headers(page.headers);
  for (const [k, v] of Object.entries(APP_HEADERS)) headers.set(k, v);
  return new Response(page.body, { status: page.status, headers });
}

/** When this copy of the gateway last heard from the server; a free host falls asleep after a quarter of an hour. */
let heard = 0;
async function awake(env) {
  if (Date.now() - heard < 10 * 60_000) return true;
  try {
    const r = await fetch(`${env.IRZ_BACKEND}/api/health`, { signal: AbortSignal.timeout(6000) });
    await r.body?.cancel();
    if (r.ok) heard = Date.now();
    return r.ok;
  } catch {
    return false;
  }
}
const waking = () => json({ error: 'waking' }, 503, { 'Retry-After': '3' });

function headersFor(request, env) {
  const h = new Headers(request.headers);
  for (const k of [...h.keys()]) if (/^(cf-|x-forwarded-|x-real-ip|host$|true-client-ip|x-irz-(link|client)$)/i.test(k)) h.delete(k);
  h.set('X-IRZ-Link', env.IRZ_LINK_KEY);
  h.set('X-IRZ-Client', request.headers.get('CF-Connecting-IP') ?? 'local');
  return h;
}

export async function api(request, env) {
  if (!env.IRZ_BACKEND || !env.IRZ_LINK_KEY) throw new Refusal(503, 'not_configured');
  const url = new URL(request.url);
  const path = url.pathname.slice(ROOT.length);
  // Nothing is passed on until the server is known to listen, so whoever asked may safely ask again.
  if (!(await awake(env))) return waking();
  if (path.startsWith('/api/site/')) return site(request, env, path.slice('/api/site/'.length));
  // Reading may simply be tried again; whether something sent has arrived, nobody knows.
  const lost = () => (request.method === 'GET' ? waking() : json({ error: 'server_error' }, 502));
  let r;
  try {
    r = await fetch(env.IRZ_BACKEND + path + url.search, {
      method: request.method,
      headers: headersFor(request, env),
      body: request.body,
      redirect: 'manual',
    });
  } catch {
    heard = 0;
    return lost();
  }
  // The host's own page instead of ours: the server went to sleep or is being replaced.
  if (r.status >= 502 && !(r.headers.get('Content-Type') ?? '').includes('json')) {
    heard = 0;
    return lost();
  }
  heard = Date.now();
  return new Response(r.body, r);
}

/** Applications belong to the site, yet the teacher deals with them in the app: the server says who is asking. */
async function site(request, env, path) {
  const [what, id, more] = path.split('/');
  if (what !== 'applications' || more !== undefined) throw new Refusal(404, 'not_found');
  if (request.method !== 'GET') {
    sameOrigin(request);
    if (!request.headers.get('X-IRZ')) throw new Refusal(403, 'forbidden');
  }
  const who = await fetch(`${env.IRZ_BACKEND}/api/session`, { headers: headersFor(new Request(request.url, { headers: request.headers }), env) });
  const role = who.ok ? (await who.json()).user?.role : null;
  if (!role) throw new Refusal(401, 'signed_out');
  if (role !== 'TEACHER') throw new Refusal(403, 'forbidden');
  return messages(request, env, id, 'application');
}

/** For the platform's server alone: files and backups in the site's storage, in parts of at most 25 MB. */
export async function store(request, env, path) {
  if (!env.IRZ_LINK_KEY || !(await same(request.headers.get('X-IRZ-Link'), env.IRZ_LINK_KEY))) throw new Refusal(404, 'not_found');
  const found = /^(files|backup)\/(?:([\w.-]{1,80})(?:\/(\d{1,3}))?)?$/.exec(path);
  if (!found) throw new Refusal(404, 'not_found');
  const [, folder, name, part] = found;
  const under = async (prefix) => {
    const keys = [];
    let cursor;
    do {
      const page = await env.FILES.list({ prefix, cursor });
      keys.push(...page.keys);
      cursor = page.list_complete ? undefined : page.cursor;
    } while (cursor);
    return keys;
  };
  if (!name)
    return new Response(
      (await under(`irz/${folder}/`))
        .filter((k) => k.metadata?.last)
        .map((k) => k.name.split('/')[2])
        .join('\n'),
    );
  if (part === undefined) {
    if (request.method !== 'DELETE') throw new Refusal(405, 'invalid');
    for (const k of await under(`irz/${folder}/${name}/`)) await env.FILES.delete(k.name);
    return new Response(null, { status: 204 });
  }
  const key = `irz/${folder}/${name}/${part}`;
  if (request.method === 'PUT') {
    await env.FILES.put(key, request.body ?? '', { metadata: { last: request.headers.get('X-Last') === '1' } });
    return new Response(null, { status: 204 });
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') throw new Refusal(405, 'invalid');
  const { value, metadata } = await env.FILES.getWithMetadata(key, { type: 'stream' });
  if (!value) throw new Refusal(404, 'not_found');
  if (request.method === 'HEAD') await value.cancel();
  return new Response(request.method === 'HEAD' ? null : value, {
    headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Last': metadata?.last ? '1' : '0' },
  });
}
