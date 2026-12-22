import { hmac, json, keep, readJson, Refusal, secretFor, setting, throttle } from './http.js';
import { videoCategories } from '../src/lib/videoCategories.js';

/**
 * The video library mirrors the public recordings of one YouTube channel. What YouTube says is kept
 * under 'videos', what the studio decides about them under 'overrides'; the two are joined on the way out.
 */
const HANDLE = 'benedekkis2273';
const CHANNEL = `https://www.youtube.com/@${HANDLE}`;
const PAGE = 24;
const MOST = 500;
const HOURS = 12;
const categoryIds = videoCategories.map((c) => c.id);

const empty = { items: [], playlists: [], channelId: null, channelTitle: null, updatedAt: null };
const source = async (env) => (await setting(env, 'videos'))?.value ?? empty;
const overridesOf = async (env) => (await setting(env, 'overrides'))?.value ?? {};

/** Every known recording with the studio's decisions applied. */
export async function library(env) {
  const [s, o] = [await source(env), await overridesOf(env)];
  return {
    ...s,
    items: s.items.map((v) => {
      const c = o[v.id] ?? {};
      const short = c.short ?? v.format === 'short';
      return {
        ...v,
        category: c.category ?? v.category ?? 'other',
        format: short ? 'short' : 'video',
        needsReview: (!v.category && !c.category) || (v.format === 'unknown' && c.short === undefined),
        featured: !!c.featured,
        hidden: !!c.hidden,
        order: c.order ?? null,
      };
    }),
  };
}

const tile = (v) => ({
  id: v.id,
  title: v.title,
  publishedAt: v.publishedAt,
  duration: v.duration,
  viewCount: v.viewCount,
  category: v.category,
  format: v.format,
  isReplay: v.isReplay,
});
const newest = (a, b) => (a.publishedAt < b.publishedAt ? 1 : -1);
const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const listUrl = (id) => `https://www.youtube.com/playlist?list=${encodeURIComponent(id)}`;

function overview(lib) {
  const seen = lib.items.filter((v) => !v.hidden).sort(newest);
  const chosen = seen.filter((v) => v.featured).sort((a, b) => (a.order ?? 1e9) - (b.order ?? 1e9) || newest(a, b));
  const long = seen.filter((v) => v.format !== 'short');
  const categories = categoryIds.filter((c) => seen.some((v) => v.category === c));
  return {
    count: seen.length,
    channelTitle: lib.channelTitle,
    channelUrl: CHANNEL,
    updatedAt: lib.updatedAt,
    featured: (chosen.length ? chosen : long.length ? long.slice(0, 1) : seen.slice(0, 1)).slice(0, 8).map(tile),
    hasFeatured: chosen.length > 0,
    categories,
    themes: categories
      .map((category) => ({
        category,
        items: long
          .filter((v) => v.category === category && !v.isReplay)
          .slice(0, 12)
          .map(tile),
      }))
      .filter((t) => t.items.length),
    playlists: lib.playlists
      .map((p) => ({
        id: p.id,
        title: p.title,
        description: p.description,
        url: listUrl(p.id),
        count: seen.filter((v) => p.videoIds.includes(v.id)).length,
      }))
      .filter((p) => p.count),
    shorts: seen
      .filter((v) => v.format === 'short')
      .slice(0, 12)
      .map(tile),
    replays: seen
      .filter((v) => v.isReplay)
      .slice(0, 12)
      .map(tile),
    initial: { items: seen.slice(0, PAGE).map(tile), count: seen.length, nextOffset: seen.length > PAGE ? PAGE : null },
  };
}

function detail(lib, id) {
  const v = lib.items.find((x) => x.id === id && !x.hidden);
  if (!v) throw new Refusal(404, 'not_found');
  const lists = lib.playlists.filter((p) => p.videoIds.includes(id));
  const near = (x) => 2 * lists.filter((p) => p.videoIds.includes(x.id)).length + (x.category === v.category);
  const related = lib.items
    .filter((x) => x.id !== id && !x.hidden && near(x) > 0)
    .sort((a, b) => near(b) - near(a) || newest(a, b))
    .slice(0, 6);
  return {
    ...tile(v),
    description: v.description,
    embeddable: v.embeddable,
    needsReview: v.needsReview,
    url: `https://www.youtube.com/watch?v=${id}`,
    playlists: lists.map((p) => ({ id: p.id, title: p.title, url: listUrl(p.id) })),
    related: related.map(tile),
  };
}

function search(lib, q) {
  const words = plain((q.get('search') ?? '').slice(0, 200))
    .split(/\s+/)
    .filter(Boolean);
  const list = lib.playlists.find((p) => p.id === q.get('playlist'));
  const view = q.get('view') ?? 'all';
  const found = lib.items.filter(
    (v) =>
      !v.hidden &&
      (!q.get('category') || v.category === q.get('category')) &&
      (!q.get('playlist') || list?.videoIds.includes(v.id)) &&
      (view === 'all' || (view === 'shorts' && v.format === 'short') || (view === 'replays' && v.isReplay) || (view === 'featured' && v.featured)) &&
      words.every((w) => plain(`${v.title} ${v.description} ${(v.tags ?? []).join(' ')}`).includes(w)),
  );
  const sort = q.get('sort');
  found.sort(sort === 'oldest' ? (a, b) => newest(b, a) : sort === 'popular' ? (a, b) => (b.viewCount ?? 0) - (a.viewCount ?? 0) : newest);
  const from = Math.max(0, Math.min(Number(q.get('offset')) || 0, found.length));
  return { items: found.slice(from, from + PAGE).map(tile), count: found.length, nextOffset: from + PAGE < found.length ? from + PAGE : null };
}

export async function publicVideos(url, env, later) {
  const lib = await library(env);
  if (Date.now() - (lib.updatedAt ?? 0) > HOURS * 3_600_000 && (await keyOf(env)).key)
    later(sync(env).catch((e) => console.error('youtube', e.message)));
  const q = url.searchParams;
  return json(q.has('id') ? detail(lib, q.get('id')) : q.has('overview') ? overview(lib) : search(lib, q));
}

/** Previews come through our own address, so looking at the library tells YouTube nothing about the visitor. */
export async function thumbnail(env, id) {
  if (!(await source(env)).items.some((v) => v.id === id)) throw new Refusal(404, 'not_found');
  for (const name of ['maxresdefault', 'hqdefault']) {
    const r = await fetch(`https://i.ytimg.com/vi/${id}/${name}.jpg`, { cf: { cacheTtl: 86_400, cacheEverything: true } });
    if (r.ok)
      return new Response(r.body, {
        headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff' },
      });
  }
  throw new Refusal(404, 'not_found');
}

// ---------------------------------------------------------------- the studio's side

export async function adminVideos(env) {
  const [s, overrides] = [await source(env), await overridesOf(env)];
  return json({
    videos: [...s.items].sort(newest),
    playlists: s.playlists.map((p) => ({ id: p.id, title: p.title })),
    overrides,
    updatedAt: s.updatedAt,
  });
}

export async function changeVideo(request, env, id) {
  const b = await readJson(request);
  if (!(await source(env)).items.some((v) => v.id === id)) throw new Refusal(404, 'not_found');
  if (
    (b.category !== null && !categoryIds.includes(b.category)) ||
    (b.short !== null && typeof b.short !== 'boolean') ||
    (b.order !== null && !(Number.isInteger(b.order) && b.order >= 0 && b.order <= 9999))
  )
    throw new Refusal(400, 'invalid');
  const all = await overridesOf(env);
  const own = {};
  if (b.category) own.category = b.category;
  if (typeof b.short === 'boolean') own.short = b.short;
  if (b.featured === true) own.featured = true;
  if (b.hidden === true) own.hidden = true;
  if (b.order !== null) own.order = b.order;
  if (Object.keys(own).length) all[id] = own;
  else delete all[id];
  await keep(env, 'overrides', all);
  return json({ id, override: own });
}

export async function syncNow(env) {
  if (!(await keyOf(env)).key) return json({ status: 'unconfigured' });
  const at = (await source(env)).updatedAt;
  if (at && Date.now() - at < 60_000) return json({ status: 'fresh' });
  return json({ status: await sync(env) });
}

export async function connection(request, env) {
  const { from, key } = await keyOf(env);
  if (request.method === 'GET') return json({ source: from });
  if (from === 'environment') throw new Refusal(409, 'environment_managed');
  await throttle(env, request, 'youtube', 10, 15);
  const { apiKey } = await readJson(request, 4096);
  if (typeof apiKey !== 'string' || !/^[\w-]{20,100}$/.test(apiKey)) throw new Refusal(400, 'invalid_key');
  await channel(apiKey);
  await keep(env, 'youtube-key', await seal(env, apiKey));
  try {
    if ((await sync(env, apiKey)) !== 'updated') return json({ saved: true, sync: 'pending' });
    const s = await source(env);
    return json({ saved: true, sync: 'updated', videoCount: s.items.length, playlistCount: s.playlists.length });
  } catch {
    return json({ saved: true, sync: 'pending' });
  }
}

/** The key is kept sealed with the site's own secret; a copy of the database alone does not reveal it. */
const sealer = async (env) =>
  crypto.subtle.importKey(
    'raw',
    Uint8Array.from((await secretFor(env, 'youtube')).match(/../g), (h) => parseInt(h, 16)),
    'AES-GCM',
    false,
    ['encrypt', 'decrypt'],
  );
const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b)));
const un64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function seal(env, key) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return { iv: b64(iv), body: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await sealer(env), new TextEncoder().encode(key))) };
}
async function keyOf(env) {
  if (env.YOUTUBE_API_KEY) return { from: 'environment', key: env.YOUTUBE_API_KEY };
  const kept = (await setting(env, 'youtube-key'))?.value;
  if (!kept) return { from: 'none', key: null };
  try {
    return {
      from: 'saved',
      key: new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(kept.iv) }, await sealer(env), un64(kept.body))),
    };
  } catch {
    // The studio's password was changed since: the key has to be given again.
    return { from: 'none', key: null };
  }
}

async function ask(key, what, params) {
  let r;
  try {
    r = await fetch(`https://www.googleapis.com/youtube/v3/${what}?${new URLSearchParams({ maxResults: '50', ...params })}`, {
      headers: { 'X-Goog-Api-Key': key },
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new Refusal(502, 'youtube_unavailable');
  }
  if (r.ok) return r.json();
  const reason = (await r.json().catch(() => null))?.error?.errors?.[0]?.reason ?? '';
  throw new Refusal(
    502,
    /quota|rateLimit/i.test(reason) ? 'youtube_quota' : r.status === 400 || r.status === 403 ? 'youtube_key_rejected' : 'youtube_unavailable',
  );
}
async function pages(key, what, params, most) {
  const out = [];
  let pageToken = '';
  do {
    const page = await ask(key, what, { ...params, ...(pageToken ? { pageToken } : {}) });
    out.push(...page.items);
    pageToken = page.nextPageToken;
  } while (pageToken && out.length < most);
  return out.slice(0, most);
}
async function channel(key) {
  const c = (await ask(key, 'channels', { part: 'snippet,contentDetails', forHandle: HANDLE })).items?.[0];
  if (!c) throw new Refusal(502, 'youtube_channel_mismatch');
  return { id: c.id, title: c.snippet.title, uploads: c.contentDetails.relatedPlaylists.uploads };
}

const seconds = (iso) => {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso ?? '');
  return m ? (+m[1] || 0) * 86_400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0) : 0;
};

/** A first guess from the words of the title; the studio has the last one. */
const HINTS = [
  ['improvisation', /improviz|improvis/],
  ['film', /filmzene|film music|soundtrack|filmzenei/],
  ['chamber', /kamara|chamber|duo|trio|kvartett|quartet/],
  ['baroque', /bach|buxtehude|barokk|baroque|handel|pachelbel|bohm/],
  ['romantic-modern', /franck|gigout|widor|vierne|messiaen|liszt|reger|mendelssohn|borodin|kodaly|dupre|durufle|fletcher|romantik|romantic/],
  ['organ', /orgona|organ\b/],
];
const guess = (title) => HINTS.find(([, r]) => r.test(plain(title)))?.[0] ?? null;

/** Fits into the 50 outgoing requests a free Function may make at once. */
async function sync(env, given) {
  const { key } = given ? { key: given } : await keyOf(env);
  const now = Date.now();
  const lock = await env.DB.prepare(
    "insert into settings (name, value, at) values ('sync-lock', 'true', ?1) on conflict (name) do update set at = ?1 where at < ?2 returning name",
  )
    .bind(now, now - 120_000)
    .first();
  if (!lock) return 'busy';
  try {
    const c = await channel(key);
    const ids = (await pages(key, 'playlistItems', { part: 'contentDetails', playlistId: c.uploads }, MOST)).map((i) => i.contentDetails.videoId);
    const items = [];
    for (let i = 0; i < ids.length; i += 50)
      items.push(
        ...(await ask(key, 'videos', { part: 'snippet,contentDetails,statistics,status,liveStreamingDetails', id: ids.slice(i, i + 50).join(',') }))
          .items,
      );
    const lists = (await pages(key, 'playlists', { part: 'snippet,status', channelId: c.id }, 20)).filter((p) => p.status.privacyStatus === 'public');
    const playlists = [];
    for (const p of lists)
      playlists.push({
        id: p.id,
        title: p.snippet.title,
        description: p.snippet.description,
        videoIds: (await ask(key, 'playlistItems', { part: 'contentDetails', playlistId: p.id })).items.map((i) => i.contentDetails.videoId),
      });
    await keep(env, 'videos', {
      channelId: c.id,
      channelTitle: c.title,
      updatedAt: Date.now(),
      playlists,
      items: items
        .filter((v) => v.status.privacyStatus === 'public' && v.snippet.liveBroadcastContent === 'none')
        .map((v) => {
          const duration = seconds(v.contentDetails.duration);
          return {
            id: v.id,
            title: v.snippet.title,
            description: v.snippet.description.slice(0, 5000),
            tags: (v.snippet.tags ?? []).slice(0, 30),
            publishedAt: v.snippet.publishedAt,
            duration,
            viewCount: v.statistics.viewCount === undefined ? null : Number(v.statistics.viewCount),
            embeddable: !!v.status.embeddable,
            isReplay: !!v.liveStreamingDetails?.actualEndTime,
            category: guess(v.snippet.title),
            // YouTube does not say which ones are Shorts; up to a minute it surely can be, up to three it may be.
            format: /#shorts?\b/i.test(v.snippet.title) || duration <= 60 ? 'short' : duration <= 180 ? 'unknown' : 'video',
          };
        }),
    });
    return 'updated';
  } finally {
    await env.DB.prepare("delete from settings where name = 'sync-lock'").run();
  }
}
