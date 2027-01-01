import { json, readJson, Refusal, sameOrigin, text, throttle } from './http.js';
import { I8 as partners, vp as topics } from '../src/lib/programme.js';
import { APPLICATION_CONSENT, experiences, instruments } from '../src/lib/application.js';

/** Contact messages and applications for mentorship: kept privately for at most a year. */
const YEAR = 365 * 86_400_000;
const EMAIL = /^[^\s@<>"',;:]+@[^\s@<>"',;:]+\.[^\s@<>"',;:]{2,}$/;

async function person(request, env, what) {
  sameOrigin(request);
  const b = await readJson(request);
  const m = {
    name: text(b.name, 100),
    email: text(b.email, 254),
    body: text(b.message, 6000, true),
    lang: b.lang === 'en' ? 'en' : 'hu',
    request: null,
  };
  if (m.name.length < 2 || !EMAIL.test(m.email) || m.body.length < 10) throw new Refusal(400, 'invalid');
  if (typeof b.requestId === 'string' && /^[0-9a-f-]{36}$/i.test(b.requestId)) m.request = b.requestId;
  // Only robots fill in the field that nobody sees. They are told it worked.
  const robot = !!b.website;
  if (!robot && !env.unconnected) await throttle(env, request, what, 4, 15);
  return { b, m, robot };
}

async function store(env, kind, m) {
  const reference = crypto.randomUUID().slice(0, 8).toUpperCase();
  // Nowhere to keep it yet: the visitor's own mail carries it.
  if (env.unconnected) return { reference, again: true };
  if (m.request) {
    const before = await env.DB.prepare('select reference, body, email from messages where request = ?').bind(m.request).first();
    if (before) {
      if (before.body !== m.body || before.email !== m.email) throw new Refusal(409, 'conflict');
      return { reference: before.reference, again: true };
    }
  }
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare('delete from messages where at < ?').bind(now - YEAR),
    env.DB.prepare(
      'insert into messages (id, request, kind, reference, at, lang, name, email, topic, partner, body, experience, organ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ).bind(
      crypto.randomUUID(),
      m.request,
      kind,
      reference,
      now,
      m.lang,
      m.name,
      m.email,
      m.topic ?? '',
      m.partner ?? '',
      m.body,
      m.experience ?? '',
      m.organ ?? '',
    ),
  ]);
  return { reference };
}

/** Tells the owner's phone that something arrived. Never what, and never from whom. */
const tell = (env, line) =>
  env.NOTIFY_URL
    ? fetch(env.NOTIFY_URL, { method: 'POST', body: line, signal: AbortSignal.timeout(8000) }).then(
        () => {},
        () => {},
      )
    : Promise.resolve();

export async function contact(request, env, later) {
  const { b, m, robot } = await person(request, env, 'contact');
  if (!Object.hasOwn(topics, b.topic)) throw new Refusal(400, 'invalid');
  m.topic = b.topic;
  m.partner = b.topic === 'collaboration' && Object.hasOwn(partners, b.partner ?? '') ? b.partner : '';
  if (robot) return json({ ok: true, reference: '00000000', delivery: 'accepted' });
  const { reference, again } = await store(env, 'contact', m);
  if (!again) later(tell(env, 'Új üzenet érkezett a honlapról.'));
  // The site itself sends no mail: it keeps the message and helps the visitor to send it.
  return json({ ok: true, reference, delivery: 'email_draft' });
}

export async function apply(request, env, later) {
  const { b, m, robot } = await person(request, env, 'apply');
  if (!Object.hasOwn(experiences, b.experience ?? '') || !Object.hasOwn(instruments, b.organ ?? '') || b.consent !== APPLICATION_CONSENT)
    throw new Refusal(400, 'invalid');
  Object.assign(m, { experience: b.experience, organ: b.organ });
  if (robot) return json({ ok: true, reference: '00000000', delivery: 'accepted' });
  const { reference, again } = await store(env, 'application', m);
  if (!again) later(tell(env, 'Új jelentkezés érkezett a személyes mentorprogramra.'));
  return json({ ok: true, reference, delivery: env.unconnected ? 'email_draft' : 'accepted' });
}

const label = ([hu, en] = ['', '']) => ({ hu, en });
const shown = (r) => ({
  id: r.id,
  kind: r.kind,
  reference: r.reference,
  at: r.at,
  lang: r.lang,
  name: r.name,
  email: r.email,
  status: r.status,
  message: r.body,
  ...(r.kind === 'contact'
    ? { topic: label(topics[r.topic]), partner: r.partner ? label(partners[r.partner]) : null }
    : { experience: label(experiences[r.experience]), organ: label(instruments[r.organ]) }),
});

export async function messages(request, env, id, kind) {
  if (!id) {
    if (request.method !== 'GET') throw new Refusal(405, 'invalid');
    const rows = await env.DB.prepare(`select * from messages where at > ?1 ${kind ? 'and kind = ?2' : ''} order by at desc limit 500`)
      .bind(Date.now() - YEAR, ...(kind ? [kind] : []))
      .all();
    return json(rows.results.map(shown));
  }
  if (request.method === 'DELETE') {
    await env.DB.prepare('delete from messages where id = ?').bind(id).run();
    return json({ ok: true });
  }
  if (request.method !== 'PATCH') throw new Refusal(405, 'invalid');
  const { status } = await readJson(request);
  if (!['new', 'invited', 'closed'].includes(status)) throw new Refusal(400, 'invalid');
  const row = await env.DB.prepare('update messages set status = ? where id = ? returning *').bind(status, id).first();
  if (!row) throw new Refusal(404, 'not_found');
  return json(shown(row));
}
