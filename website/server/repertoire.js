import { both, json, readJson, Refusal } from './http.js';
import { library } from './videos.js';

const STATUSES = ['concert', 'learned', 'studying', 'planned'];
const all = async (env) =>
  (await env.DB.prepare('select * from works order by position, id').all()).results.map((r) => ({ ...r, ...JSON.parse(r.doc) }));
const plain = (s) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

export async function publicRepertoire(env) {
  const [works, videos] = [await all(env), await library(env)];
  return json({
    entries: works
      .filter((w) => w.published)
      .map((w) => ({
        id: w.id,
        composer: w.composer,
        title: w.title,
        status: w.status,
        recordings: w.videoIds.flatMap((id) => videos.items.filter((v) => v.id === id && !v.hidden)).map((v) => ({ id: v.id, title: v.title })),
      })),
  });
}

/** A recording is suggested when its title names the composer and shares a telling word or number with the work. */
function suggested(work, videos) {
  const composer = plain(work.composer.en).split(' ').at(-1);
  const words = new Set(
    plain(`${work.title.hu} ${work.title.en}`)
      .split(' ')
      .filter((w) => /^\d{2,}$/.test(w) || w.length > 5),
  );
  return videos
    .filter((v) => {
      const t = plain(v.title).split(' ');
      return t.includes(composer) && t.some((w) => words.has(w));
    })
    .map((v) => v.id);
}

export async function adminRepertoire(env) {
  const [works, videos] = [await all(env), await library(env)];
  const known = new Set(videos.items.map((v) => v.id));
  return json({
    entries: works.map((w) => ({
      id: w.id,
      composer: w.composer,
      title: w.title,
      status: w.status,
      published: !!w.published,
      revision: w.revision,
      videoIds: w.videoIds.filter((id) => known.has(id)),
      suggestedIds: suggested(w, videos.items).filter((id) => !w.videoIds.includes(id)),
      unavailable: w.videoIds.filter((id) => !known.has(id)).length,
    })),
    videos: videos.items.map((v) => ({ id: v.id, title: v.title, publishedAt: v.publishedAt })),
    channelId: videos.channelId,
  });
}

export async function saveWork(request, env, id) {
  const b = await readJson(request);
  const doc = { composer: both(b.composer, 200), title: both(b.title, 300), status: b.status ?? null, videoIds: [] };
  if (!doc.composer.hu || !doc.composer.en || !doc.title.hu || !doc.title.en || (doc.status !== null && !STATUSES.includes(doc.status)))
    throw new Refusal(400, 'invalid');
  const old = id ? await env.DB.prepare('select * from works where id = ?').bind(id).first() : null;
  if (id && !old) throw new Refusal(404, 'not_found');
  const before = old ? JSON.parse(old.doc).videoIds : [];
  if (b.videoIds === undefined) doc.videoIds = before;
  else {
    const known = new Set((await library(env)).items.map((v) => v.id));
    if (!Array.isArray(b.videoIds) || b.videoIds.length > 50 || b.videoIds.some((v) => !known.has(v)))
      throw new Refusal(400, 'recording_unavailable');
    doc.videoIds = [...new Set(b.videoIds)];
  }
  if (old) {
    const row = await env.DB.prepare(
      'update works set doc = ?3, published = ?4, revision = revision + 1 where id = ?1 and revision = ?2 returning id',
    )
      .bind(id, Number(b.revision), JSON.stringify(doc), +(b.published === true))
      .first();
    if (!row) throw new Refusal(409, 'conflict');
    return json({ id });
  }
  const slug =
    plain(`${doc.composer.en.split(' ').at(-1)} ${doc.title.en}`)
      .replaceAll(' ', '-')
      .slice(0, 60)
      .replace(/-$/, '') || 'work';
  const fresh = (await env.DB.prepare('select 1 from works where id = ?').bind(slug).first()) ? `${slug}-${crypto.randomUUID().slice(0, 6)}` : slug;
  await env.DB.prepare('insert into works (id, position, published, doc) values (?1, (select coalesce(max(position), -10) + 10 from works), ?2, ?3)')
    .bind(fresh, +(b.published === true), JSON.stringify(doc))
    .run();
  return json({ id: fresh }, 201);
}

export async function deleteWork(request, env, id) {
  const { revision } = await readJson(request);
  if (!(await env.DB.prepare('delete from works where id = ? and revision = ? returning id').bind(id, Number(revision)).first()))
    throw new Refusal(409, 'conflict');
  return json({ id });
}
