#!/usr/bin/env node
/**
 * A kutatási fájlok ellenőrzése: séma, források, érvényességi idők, és a szó szerinti idézetek visszakeresése a források pillanatképében.
 *
 *   node tools/research/check.mjs <intézmény-azonosító> [...]     egy vagy több fájl (data/research/<id>.json)
 *   node tools/research/check.mjs --all                           minden fájl
 *   kapcsolók: --quiet (csak összesítés), --json (gépi kimenet)
 *
 * Egy adat állapota:
 *   ok           – az idézet (és ha van, a személynév) megtalálható legalább egy hivatkozott forrás eltárolt szövegében
 *   nincs-kép    – a hivatkozott források egyikéről sincs pillanatkép (a fetch.mjs nem töltötte le): az adat nem ellenőrzött
 *   eltérés      – van pillanatkép, de az idézet vagy a név nincs benne: HIBA, az adatot javítani vagy törölni kell
 * Sémahiba esetén és eltérésnél a kilépési kód 1.
 */
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { ROOT, metaOf, textOf } from './fetch.mjs';

export const DIR = path.join(ROOT, 'data/research');
export const SOURCE_KINDS = ['official', 'official-doc', 'register', 'government', 'press', 'journal', 'scholarly', 'encyclopedia', 'archive', 'biography', 'other'];
/** Hivatalosnak számító forrásfajták: az intézmény saját lapja vagy dokumentuma, állami nyilvántartás, kormányzati közlés. */
export const OFFICIAL = new Set(['official', 'official-doc', 'register', 'government']);
const DATE = /^\d{4}(-\d\d(-\d\d)?)?$/;
const SECTIONS = {
  names: { req: ['name'], period: 'span' },
  leaders: { req: ['name', 'title'], period: 'span', person: true },
  officers: { req: ['name', 'title', 'role'], period: 'any', person: true, enums: { role: ['vice', 'dean', 'head', 'chancellor', 'provost', 'registrar', 'finance', 'library', 'senate', 'other'] } },
  units: { req: ['name', 'kind'], period: 'any', enums: { kind: ['faculty', 'department', 'institute', 'division', 'school', 'centre', 'other'] } },
  figures: { req: ['what', 'value', 'year'], period: 'none', enums: { what: ['students', 'teaching_staff', 'staff_total', 'intl_students', 'intl_share_pct', 'applicants', 'admitted', 'budget', 'tuition'], scope: ['institution', 'music'], derived: ['sum'] } },
  teachers: { req: ['name', 'fieldEn'], period: 'any', person: true, quoteOptional: true },
  alumni: { req: ['name'], period: 'opt', person: true, quoteOptional: true },
  programs: { req: ['name', 'level'], period: 'any', enums: { level: ['pre-college', 'bachelor', 'master', 'doctoral', 'diploma', 'postgraduate', 'other'] } },
  methods: { req: ['what', 'kind'], period: 'any', enums: { kind: ['method', 'reform', 'curriculum', 'requirement'] } },
  history: { req: ['year', 'what', 'kind'], period: 'none', enums: { kind: ['founding', 'rename', 'merger', 'status', 'building', 'reform', 'leadership', 'closure', 'other'] } },
  partners: { req: ['name', 'kind'], period: 'any', enums: { kind: ['network', 'exchange', 'bilateral', 'joint-program', 'other'] } },
};
export const SECTION_NAMES = Object.keys(SECTIONS);

/** Összehasonlításhoz egységesített szöveg: kisbetű, egységes idézőjelek és kötőjelek, szóközök összevonva, cellaelválasztó nélkül. */
export const norm = (s) => String(s).normalize('NFKC').toLowerCase().replace(/[\u00ad\u200b\ufeff]/g, '').replace(/[„“”«»‟″]/g, '"').replace(/[‘’‚′`´]/g, "'").replace(/[‐‑‒–—―]/g, '-').replace(/\|/g, ' ').replace(/\s+/g, ' ').trim();
const TITLE = /^(dr|prof|univ|mag|ao|o|em|hon|dla|phd|habil|ing|dipl|msc|ma|ba|mgr|doc|sir|dame|prof\.dr|mr|mrs|ms|art|md)\.?$/i;
const nameTokens = (n) => norm(n).split(/[\s,.()]+/).filter((t) => t.length >= 2 && !TITLE.test(t));

export function checkFile(id) {
  const file = path.join(DIR, id + '.json'), err = [], warn = [], facts = [];
  let d; try { d = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return { id, err: [`a fájl nem olvasható: ${e.message}`], warn, facts, sources: [] }; }
  if (d.inst !== id.split('-')[0]) err.push(`inst mező: „${d.inst}”, a fájlnév szerint „${id.split('-')[0]}” (a kötőjel utáni rész csak a részfájlt jelöli)`);
  if (!DATE.test(d.researched ?? '')) err.push('researched: hiányzik vagy nem dátum');
  const S = new Map(), srcInfo = [];
  for (const s of d.sources ?? []) {
    const w = `forrás ${s.id}`;
    if (!s.id || S.has(s.id)) err.push(`${w}: hiányzó vagy ismétlődő azonosító`);
    if (!/^https?:\/\/\S+$/.test(s.url ?? '')) err.push(`${w}: url`);
    for (const k of ['title', 'publisher', 'lang']) if (!s[k] || typeof s[k] !== 'string') err.push(`${w}: ${k} hiányzik`);
    if (!SOURCE_KINDS.includes(s.kind)) err.push(`${w}: kind „${s.kind}” (lehet: ${SOURCE_KINDS.join(', ')})`);
    if (!/^\d{4}-\d\d-\d\d$/.test(s.accessed ?? '')) err.push(`${w}: accessed (éééé-hh-nn)`);
    if (s.published != null && !DATE.test(s.published)) err.push(`${w}: published`);
    if (s.kind === 'archive' && !s.archiveOf) warn.push(`${w}: archivált lapnál add meg az eredeti címet (archiveOf)`);
    const m = s.url ? metaOf(s.url) : null, t = m?.ok ? textOf(s.url) : null;
    S.set(s.id, { s, text: t ? norm(t) : null }); srcInfo.push({ id: s.id, url: s.url, kind: s.kind, snapshot: !!t, sha256: m?.sha256 ?? null, fetchedAt: m?.fetchedAt ?? null, status: m?.status ?? null });
    if (!t) warn.push(`${w}: nincs pillanatkép (${m ? m.error || 'HTTP ' + m.status : 'nem volt letöltve'})`);
  }
  const used = new Set();
  for (const [sec, def] of Object.entries(SECTIONS)) {
    const L = d[sec] ?? []; if (!Array.isArray(L)) { err.push(`${sec}: nem lista`); continue; }
    L.forEach((f, i) => {
      const w = `${sec}[${i}]${f.name ? ' ' + f.name : f.what ? ' ' + String(f.what).slice(0, 40) : ''}`; let bad = false; const E = (x) => { err.push(`${w}: ${x}`); bad = true; };
      for (const k of def.req) if (f[k] === undefined || f[k] === null || f[k] === '') E(`${k} hiányzik`);
      for (const [k, vals] of Object.entries(def.enums ?? {})) if (f[k] !== undefined && !vals.includes(f[k])) E(`${k} „${f[k]}” (lehet: ${vals.join(', ')})`);
      for (const k of ['from', 'to', 'asOf']) if (f[k] != null && !DATE.test(String(f[k]))) E(`${k} „${f[k]}” nem dátum (éééé, éééé-hh vagy éééé-hh-nn)`);
      if (f.from && f.to && String(f.from).slice(0, 4) > String(f.to).slice(0, 4)) E('a kezdet későbbi a végnél');
      if (def.period === 'span' && !('from' in f && 'to' in f)) E('from és to kell (ismeretlen vagy nyitott végnél null)');
      if (def.period === 'any' && f.from == null && f.to == null && f.asOf == null) E('érvényesség hiányzik: from/to vagy asOf kell');
      if (sec === 'figures' && typeof f.value !== 'number') E('value nem szám');
      if ((sec === 'figures' || sec === 'history') && !Number.isInteger(f.year)) E('year nem egész szám');
      if (!Array.isArray(f.src) || !f.src.length) E('src hiányzik'); else for (const x of f.src) if (!S.has(x)) E(`ismeretlen forrás: ${x}`); else used.add(x);
      if (!def.quoteOptional && (typeof f.quote !== 'string' || f.quote.trim().length < 8)) E('quote hiányzik (szó szerinti idézet a forrásból)');
      if (typeof f.quote === 'string' && f.quote.length > 400) E('quote túl hosszú (legfeljebb 400 karakter)');
      // visszakeresés a pillanatképekben
      let state = 'nincs-kép', official = false, pubs = new Set();
      const texts = (f.src ?? []).map((x) => S.get(x)).filter(Boolean); for (const x of texts) { if (OFFICIAL.has(x.s.kind)) official = true; pubs.add(norm(x.s.publisher ?? '')); }
      const snaps = texts.filter((x) => x.text);
      if (snaps.length && !bad) {
        const q = typeof f.quote === 'string' && f.quote.trim() ? norm(f.quote) : null, toks = def.person ? nameTokens(f.name ?? '') : [];
        const hitQ = !q || snaps.some((x) => x.text.includes(q));
        const hitN = !toks.length || snaps.some((x) => toks.every((t) => x.text.includes(t))) || (q && toks.every((t) => q.includes(t)));
        state = hitQ && hitN ? 'ok' : 'eltérés';
        if (!hitQ) err.push(`${w}: az idézet nincs benne a hivatkozott forrás(ok) eltárolt szövegében: „${f.quote.slice(0, 90)}…”`);
        else if (!hitN) err.push(`${w}: a név nincs benne a hivatkozott forrás(ok) eltárolt szövegében`);
      }
      facts.push({ sec, i, state: bad ? 'sémahiba' : state, official, publishers: pubs.size });
    });
  }
  for (const id2 of S.keys()) if (!used.has(id2)) warn.push(`forrás ${id2}: egyetlen adat sem hivatkozik rá`);
  for (const k of ['gaps']) if (!Array.isArray(d[k])) warn.push(`${k}: hiányzik (sorold fel, mit kerestél és nem találtál)`);
  return { id, err, warn, facts, sources: srcInfo, data: d };
}
export const allIds = () => (fs.existsSync(DIR) ? fs.readdirSync(DIR).filter((f) => /^[a-z0-9]+(-[a-z0-9]+)?\.json$/.test(f)).map((f) => f.slice(0, -5)).sort() : []);

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2), ids = a.includes('--all') ? allIds() : a.filter((x) => !x.startsWith('--')), quiet = a.includes('--quiet'); let fail = 0;
  if (!ids.length) { console.error('használat: node tools/research/check.mjs <azonosító> [...] | --all [--quiet] [--json]'); process.exit(64); }
  const R = ids.map(checkFile);
  if (a.includes('--json')) console.log(JSON.stringify(R.map(({ data, ...r }) => r), null, 1));
  else for (const r of R) {
    const by = (st) => r.facts.filter((f) => f.state === st).length, per = {}; for (const f of r.facts) per[f.sec] = (per[f.sec] ?? 0) + 1;
    console.log(`\n== ${r.id}: ${r.facts.length} adat, ${r.sources.length} forrás (${r.sources.filter((s) => s.snapshot).length} pillanatképpel) | ok ${by('ok')}, nincs-kép ${by('nincs-kép')}, eltérés ${by('eltérés')}, sémahiba ${by('sémahiba')}`);
    console.log('   ' + Object.entries(per).map(([k, v]) => `${k} ${v}`).join(', '));
    if (!quiet) { for (const e of r.err) console.log('   HIBA  ' + e); for (const w of r.warn) console.log('   figy. ' + w); } else if (r.err.length) console.log(`   ${r.err.length} hiba, ${r.warn.length} figyelmeztetés`);
    if (r.err.length) fail++;
  }
  process.exit(fail ? 1 : 0);
}
