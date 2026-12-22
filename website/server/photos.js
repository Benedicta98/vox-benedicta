import { both, json, readJson, Refusal, text } from './http.js';

const CATEGORIES = ['portrait', 'concert', 'studio', 'instrument', 'architecture', 'backstage', 'press', 'other'];
const PLACEMENTS = ['home', 'about', 'music', 'timeline', 'press', 'gallery'];
const SIZES = { small: 480, medium: 960, large: 1600, press: Infinity };
const LIMIT = 24 * 1024 * 1024;

const fileKey = (id, size) => `photo/${id}/${size}`;
const all = async (env) => (await env.DB.prepare('select * from photos order by position, id').all()).results;

function shown(row, privately) {
  const d = JSON.parse(row.doc);
  const url = (size) => `/api/${privately ? 'admin/photos' : 'media/photos'}/${row.id}/${size}`;
  const wide = (size) => Math.min(d.width, SIZES[size]);
  return {
    id: row.id,
    width: d.width,
    height: d.height,
    order: row.position,
    src: url('large'),
    thumb: url('small'),
    srcSet: ['small', 'medium', 'large'].map((s) => `${url(s)} ${wide(s)}w`).join(', '),
    pressUrl: d.placements.includes('press') ? url('press') : null,
    alt: d.alt,
    caption: d.caption,
    credit: d.credit,
    category: d.category,
    placements: d.placements,
    gallery: d.gallery,
    ...(privately ? { approved: !!row.approved, rightsConfirmed: !!d.rightsConfirmed, peopleConsent: !!d.peopleConsent } : {}),
  };
}

export async function publicPhotos(url, env) {
  const place = url.searchParams.get('placement');
  if (place && !PLACEMENTS.includes(place)) throw new Refusal(400, 'invalid');
  const rows = (await all(env)).filter((r) => r.approved && (!place || JSON.parse(r.doc).placements.includes(place)));
  return json({ photos: rows.map((r) => shown(r, false)) });
}

/** The picture itself. Only approved ones for the public; the large press version only from the press kit. */
export async function photoFile(env, id, size, privately) {
  if (!(size in SIZES)) throw new Refusal(404, 'not_found');
  const row = await env.DB.prepare('select * from photos where id = ?').bind(id).first();
  if (!row || (!privately && (!row.approved || (size === 'press' && !JSON.parse(row.doc).placements.includes('press')))))
    throw new Refusal(404, 'not_found');
  const body = await env.FILES.get(fileKey(id, size), { type: 'stream', cacheTtl: 86_400 });
  if (!body) throw new Refusal(404, 'not_found');
  return new Response(body, {
    headers: {
      'Content-Type': 'image/webp',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': privately ? 'private, no-store' : 'public, max-age=3600, stale-while-revalidate=86400',
    },
  });
}

export const adminPhotos = async (env) => json({ photos: (await all(env)).map((r) => shown(r, true)) });

/** Width and height as the file itself says; anything that is not WebP is refused. */
export function webpSize(b) {
  const s = (at, n) => String.fromCharCode(...b.slice(at, at + n));
  if (b.length < 30 || s(0, 4) !== 'RIFF' || s(8, 4) !== 'WEBP') return null;
  const kind = s(12, 4);
  if (kind === 'VP8X') return { width: 1 + (b[24] | (b[25] << 8) | (b[26] << 16)), height: 1 + (b[27] | (b[28] << 8) | (b[29] << 16)) };
  if (kind === 'VP8L' && b[20] === 0x2f)
    return { width: 1 + (b[21] | ((b[22] & 0x3f) << 8)), height: 1 + ((b[22] >> 6) | (b[23] << 2) | ((b[24] & 0x0f) << 10)) };
  if (kind === 'VP8 ' && b[23] === 0x9d && b[24] === 0x01 && b[25] === 0x2a)
    return { width: (b[26] | (b[27] << 8)) & 0x3fff, height: (b[28] | (b[29] << 8)) & 0x3fff };
  return null;
}

export async function addPhoto(request, env) {
  if (Number(request.headers.get('Content-Length') ?? 0) > 60 * 1024 * 1024) throw new Refusal(413, 'too_large');
  const form = await request.formData();
  const files = {};
  let whole = null;
  for (const [size, most] of Object.entries(SIZES)) {
    const file = form.get(size);
    if (!file || typeof file === 'string') throw new Refusal(400, 'invalid_image');
    if (file.size > LIMIT) throw new Refusal(413, 'too_large');
    const measured = webpSize(new Uint8Array(await file.slice(0, 32).arrayBuffer()));
    if (!measured || measured.width > most || measured.width * measured.height > 40_000_000) throw new Refusal(400, 'invalid_image');
    files[size] = file;
    whole = measured;
  }
  const id = crypto.randomUUID();
  await Promise.all(Object.entries(files).map(([size, file]) => env.FILES.put(fileKey(id, size), file.stream(), { metadata: { size: file.size } })));
  const empty = { hu: '', en: '' };
  const doc = {
    ...whole,
    alt: empty,
    caption: empty,
    credit: '',
    category: 'other',
    placements: [],
    gallery: '',
    rightsConfirmed: false,
    peopleConsent: false,
  };
  const row = await env.DB.prepare(
    'insert into photos (id, position, approved, doc) values (?1, (select coalesce(max(position), -10) + 10 from photos), 0, ?2) returning *',
  )
    .bind(id, JSON.stringify(doc))
    .first();
  return json({ photo: shown(row, true) }, 201);
}

export async function changePhoto(request, env, id) {
  const b = await readJson(request);
  const row = await env.DB.prepare('select * from photos where id = ?').bind(id).first();
  if (!row) throw new Refusal(404, 'not_found');
  const doc = JSON.parse(row.doc);
  // {approved: false} alone takes a picture back without touching what was written about it.
  if (Object.keys(b).some((k) => k !== 'approved')) {
    if (!CATEGORIES.includes(b.category) || !Array.isArray(b.placements) || b.placements.some((p) => !PLACEMENTS.includes(p)))
      throw new Refusal(400, 'invalid');
    Object.assign(doc, {
      caption: both(b.caption, 500),
      alt: both(b.alt, 500),
      category: b.category,
      gallery: text(b.gallery, 100),
      credit: text(b.credit, 200),
      placements: PLACEMENTS.filter((p) => b.placements.includes(p)),
      rightsConfirmed: b.rightsConfirmed === true,
      peopleConsent: b.peopleConsent === true,
    });
  }
  const approved = b.approved === true;
  if (approved && !(doc.alt.hu && doc.alt.en && doc.rightsConfirmed && doc.peopleConsent)) throw new Refusal(400, 'approval_required');
  return json({
    photo: shown(
      await env.DB.prepare('update photos set approved = ?2, doc = ?3 where id = ?1 returning *').bind(id, +approved, JSON.stringify(doc)).first(),
      true,
    ),
  });
}

export async function orderPhotos(request, env) {
  const { ids } = await readJson(request);
  const known = (await all(env)).map((r) => r.id);
  if (!Array.isArray(ids) || new Set(ids).size !== ids.length) throw new Refusal(400, 'invalid');
  if (ids.length !== known.length || ids.some((id) => !known.includes(id))) throw new Refusal(409, 'stale_order');
  await env.DB.batch(ids.map((id, i) => env.DB.prepare('update photos set position = ? where id = ?').bind(i * 10, id)));
  return adminPhotos(env);
}
