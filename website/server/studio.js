import { json, readJson, Refusal, hmac, same, sameOrigin, secretFor, throttle } from './http.js';

/** The private studio has one password (the secret STUDIO_PASSWORD); changing it signs everybody out. */
const COOKIE = '__Host-studio';
const DAYS = 14;
const ready = (env) => (env.STUDIO_PASSWORD ?? '').length >= 12 && !env.unconnected;
const cookie = (value, age) => `${COOKIE}=${value}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict`;

export async function signedIn(request, env) {
  if (!ready(env)) return false;
  const found = (request.headers.get('Cookie') ?? '').match(/(?:^|;\s*)__Host-studio=(\d{10,16})\.([0-9a-f]{64})/);
  if (!found || Number(found[1]) < Date.now()) return false;
  return same(found[2], await hmac(await secretFor(env, 'studio'), found[1]));
}

export async function guard(request, env) {
  if (!ready(env)) throw new Refusal(503, 'not_configured');
  if (!(await signedIn(request, env))) throw new Refusal(401, 'unauthorized');
}

export async function session(request, env) {
  if (request.method === 'GET') return json({ configured: ready(env), authenticated: await signedIn(request, env) });
  sameOrigin(request);
  if (request.method === 'DELETE') return json({ ok: true }, 200, { 'Set-Cookie': cookie('', 0) });
  if (request.method !== 'POST') throw new Refusal(405, 'invalid');
  if (!ready(env)) throw new Refusal(503, 'not_configured');
  await throttle(env, request, 'studio', 8, 15);
  const { password } = await readJson(request, 4096);
  if (typeof password !== 'string' || !(await same(password, env.STUDIO_PASSWORD))) throw new Refusal(401, 'unauthorized');
  const until = String(Date.now() + DAYS * 86_400_000);
  return json({ ok: true }, 200, { 'Set-Cookie': cookie(`${until}.${await hmac(await secretFor(env, 'studio'), until)}`, DAYS * 86_400) });
}
