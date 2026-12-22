/** Small tools shared by everything the website answers dynamically. */

export class Refusal extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
  }
}

export const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers },
  });

/** Only our own pages may change anything. Browsers always say where such a request comes from. */
export function sameOrigin(request) {
  if (request.headers.get('Origin') !== new URL(request.url).origin) throw new Refusal(403, 'forbidden');
}

export async function readJson(request, limit = 64 * 1024) {
  if (Number(request.headers.get('Content-Length') ?? 0) > limit) throw new Refusal(413, 'too_large');
  const text = await request.text();
  if (text.length > limit) throw new Refusal(413, 'too_large');
  try {
    const body = JSON.parse(text);
    if (body && typeof body === 'object' && !Array.isArray(body)) return body;
  } catch {}
  throw new Refusal(400, 'invalid');
}

const bytes = (s) => new TextEncoder().encode(s);
export const hex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');

export async function hmac(secret, text) {
  const key = await crypto.subtle.importKey('raw', bytes(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, bytes(text)));
}

/** Compares two secrets without telling, by its speed, how much of them agrees. */
export async function same(a, b) {
  const key = crypto.randomUUID();
  const [x, y] = await Promise.all([hmac(key, a ?? ''), hmac(key, b ?? '')]);
  let off = 0;
  for (let i = 0; i < x.length; i++) off |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return off === 0;
}

/** A secret of its own for each purpose, all from the single one that is set for the site. */
export const secretFor = (env, purpose) => hmac(env.STUDIO_PASSWORD || env.IRZ_LINK_KEY || 'local', 'vox-benedicta:' + purpose);

/** At most [limit] knocks in [minutes] from one place; more is refused until the time is over. */
export async function throttle(env, request, what, limit, minutes) {
  const now = Date.now();
  const who = (await hmac(await secretFor(env, 'throttle'), `${what}:${request.headers.get('CF-Connecting-IP') ?? 'local'}`)).slice(0, 32);
  const row = await env.DB.prepare(
    `insert into throttle (who, since, count) values (?1, ?2, 1)
     on conflict (who) do update set count = case when since < ?3 then 1 else count + 1 end, since = case when since < ?3 then ?2 else since end
     returning count`,
  )
    .bind(who, now, now - minutes * 60_000)
    .first();
  if (row.count > limit) throw new Refusal(429, 'rate_limit');
  if (row.count === 1)
    await env.DB.prepare('delete from throttle where since < ?')
      .bind(now - 86_400_000)
      .run();
}

export const setting = async (env, name) => {
  const row = await env.DB.prepare('select value, at from settings where name = ?').bind(name).first();
  return row ? { value: JSON.parse(row.value), at: row.at } : null;
};
export const keep = (env, name, value) =>
  env.DB.prepare('insert into settings (name, value, at) values (?1, ?2, ?3) on conflict (name) do update set value = ?2, at = ?3')
    .bind(name, JSON.stringify(value), Date.now())
    .run();

/** Text of a form field, cut to its longest allowed length; line breaks only where they belong. */
export function text(value, max, lines = false) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') throw new Refusal(400, 'invalid');
  const clean = (
    lines ? value.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ') : value.replace(/[\u0000-\u001f\u007f]+/g, ' ')
  ).trim();
  if (clean.length > max) throw new Refusal(400, 'invalid');
  return clean;
}
export const both = (value, max) => ({ hu: text(value?.hu, max), en: text(value?.en, max) });
