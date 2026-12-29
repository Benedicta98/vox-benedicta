/**
 * Adatfrissítés: a beépített adatok fölé telepíthető, verziózott, visszavonható csomagok.
 * Csak új játszmák kiinduló értékeit módosítják; az elindított világok a saját állapotukat hordozzák, így érintetlenek maradnak.
 */
import { COUNTRIES, ROW } from '../world/data.ts';
import { SCENARIOS } from '../institutions/modules/hungary.ts';
import { DATA_VERSION } from './version.ts';
import { GOV_SINCE, GOVERNING, KNOWN } from '../world/known.ts';
import { RULES, type Rule } from '../institutions/derive.ts';

export interface DataPatch { path: string; v: number; year?: number; date?: string }
export interface DataPackage { format: 1; id: string; version: string; title: string; created: string; source: { title: string; url: string }; patches: DataPatch[]; facts?: DataFact[] }
/** Intézményi vagy választási tény: országonként egy sor, saját forrással és dátummal. */
export interface DataFact {
  country: string; date: string; source?: { title: string; url: string };
  /** [teljes név, rövid név, mandátum, szavazatarány %] */ election?: [string, string, number, number?][];
  /** kormánypártok rövid neve és a kormány hivatalba lépése */ government?: { parties: string[]; since?: string };
  /** választási szabály: rendszer, küszöb, képlet, egyéni helyek */ rules?: { kind: string; threshold: number; formula: string; smcSeats?: number };
  /** parlament: létszám és ciklus években */ house?: { seats?: number; term?: number };
  /** nemzetközi szervezetek teljes listája */ orgs?: string[];
}
export interface Installed { pkg: DataPackage; active: boolean; at: number }
type YV = [number, number];
/** módosítható mezők és elfogadható tartományuk: hibás adat nem kerülhet a modellbe */
export const FIELDS: Record<string, { name: string; unit: string; min: number; max: number; list?: boolean; wb?: string; k?: number; dg: number }> = {
  pop: { name: 'Népesség', unit: 'fő', min: 500, max: 2e9, wb: 'SP.POP.TOTL', dg: 0 }, gdp: { name: 'GDP', unit: 'milliárd USD', min: 0.01, max: 60000, wb: 'NY.GDP.MKTP.CD', k: 1e-9, dg: 1 }, ppp: { name: 'GDP vásárlóerőn', unit: 'milliárd USD', min: 0.01, max: 80000, wb: 'NY.GDP.MKTP.PP.KD', k: 1e-9, dg: 1 },
  growth: { name: 'Növekedés', unit: '%', min: -60, max: 90, list: true, wb: 'NY.GDP.MKTP.KD.ZG', dg: 1 }, infl: { name: 'Infláció', unit: '%', min: -20, max: 2000, list: true, wb: 'FP.CPI.TOTL.ZG', dg: 1 }, unemp: { name: 'Munkanélküliség', unit: '%', min: 0, max: 60, list: true, wb: 'SL.UEM.TOTL.ZS', dg: 1 }, debt: { name: 'Államadósság', unit: '% GDP', min: 0, max: 400, list: true, dg: 1 /* a Világbank csak a központi kormányzat adósságát közli, ezért onnan nem veszi át */ },
  tfr: { name: 'Termékenység', unit: 'gyermek/nő', min: 0.4, max: 9, wb: 'SP.DYN.TFRT.IN', dg: 2 }, life: { name: 'Várható élettartam', unit: 'év', min: 35, max: 95, wb: 'SP.DYN.LE00.IN', dg: 1 },
};
const MACRO: Record<string, [string, number, number]> = { growth: ['Növekedés', -0.2, 0.2], infl: ['Infláció', -0.05, 1], rate: ['Alapkamat', -0.02, 1], unemp: ['Munkanélküliség', 0, 0.4], debt: ['Államadósság', 0, 3], deficit: ['Hiány', -0.2, 0.3], rev: ['Állami bevétel', 0.1, 0.7], gdpUsd: ['GDP', 10, 5000] };

const KINDS = ['fptp', 'tworound', 'irv', 'pr', 'pr_regional', 'mmp', 'parallel'], FORMULAS = ['dhondt', 'saintelague', 'hare', 'droop'], ORGS = new Set(COUNTRIES.flatMap((r) => r.orgs ?? []));
const day = (s: unknown): boolean => typeof s === 'string' && /^(19[5-9]\d|20\d\d)-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s), text = (s: unknown, n: number): boolean => typeof s === 'string' && s.trim().length > 0 && s.length <= n, whole = (v: unknown, a: number, b: number): boolean => Number.isInteger(v) && (v as number) >= a && (v as number) <= b;
/** egy tény ellenőrzése; üres válasz: elfogadva */
function checkFact(f: DataFact): string {
  if (!f || !ROW.has(f.country)) return 'ismeretlen ország'; if (f.country === 'HUN') return 'a magyar választási és intézményi adat a magyar országmodulban frissíthető'; if (!day(f.date)) return 'hiányzó vagy hibás dátum'; if (f.source && !/^https?:\/\//.test(f.source.url ?? '')) return 'hibás forrás';
  if (!f.election && !f.government && !f.rules && !f.house && !f.orgs) return 'nincs benne adat';
  if (f.election) { const l = f.election; if (!Array.isArray(l) || l.length < 1 || l.length > 24 || l.some((x) => !Array.isArray(x) || !text(x[0], 90) || !text(x[1], 28) || !whole(x[2], 0, 3000) || (x[3] !== undefined && !(x[3] >= 0 && x[3] <= 100)))) return 'hibás pártsor'; const s = l.reduce((a, x) => a + x[2], 0), v = l.reduce((a, x) => a + (x[3] ?? 0), 0); if (s < 9 || s > 3000) return `a mandátumok összege ${s}`; if (v > 100.6) return `a szavazatarányok összege ${v.toFixed(1)}%`; if (new Set(l.map((x) => x[1])).size !== l.length) return 'ismétlődő rövid név'; }
  if (f.government) { const g = f.government.parties, known = f.election?.map((x) => x[1]) ?? KNOWN[f.country]?.rows.map((x) => x[1]); if (!Array.isArray(g) || !g.length || g.some((x) => !text(x, 90))) return 'hibás kormánypártlista'; if (known && !g.some((x) => known.includes(x))) return 'a kormánypártok nem szerepelnek a parlamentben'; if (f.government.since && !day(f.government.since)) return 'hibás hivatalba lépési dátum'; }
  if (f.rules) { const r = f.rules; if (!KINDS.includes(r.kind) || !FORMULAS.includes(r.formula) || !(r.threshold >= 0 && r.threshold <= 0.2) || (r.smcSeats !== undefined && !whole(r.smcSeats, 0, 3000))) return 'hibás választási szabály'; }
  if (f.house && (!ROW.get(f.country)!.lower || (f.house.seats !== undefined && !whole(f.house.seats, 9, 3000)) || (f.house.term !== undefined && !(f.house.term >= 2 && f.house.term <= 6)))) return 'hibás parlamenti adat';
  if (f.orgs && (!Array.isArray(f.orgs) || f.orgs.some((x) => !ORGS.has(x)))) return 'ismeretlen nemzetközi szervezet'; return '';
}
/** ellenőrzés: ismeretlen útvonal, tartományon kívüli érték vagy hibás szerkezet elutasítva */
export function validate(x: unknown): { ok: DataPackage | null; errors: string[] } {
  const e: string[] = [], p = x as DataPackage; if (!p || p.format !== 1) return { ok: null, errors: ['Ismeretlen csomagformátum.'] }; for (const k of ['id', 'version', 'title', 'created'] as const) if (typeof p[k] !== 'string' || !p[k]) e.push(`Hiányzó mező: ${k}`); if (!p.source?.title || !/^https?:\/\//.test(p.source?.url ?? '')) e.push('Forrás nélkül nem telepíthető.'); if (!p.patches?.length && !p.facts?.length) e.push('A csomag üres.'); const facts = (p.facts ?? []).filter((f) => { const m = checkFact(f); if (m) e.push(`${f?.country ?? '?'}: ${m}`); return !m; });
  const good = (p.patches ?? []).filter((q) => { const [a, id, f] = q.path?.split('/') ?? []; if (!Number.isFinite(q.v)) { e.push(`Nem szám: ${q.path}`); return false; } if (a === 'country') { const F = FIELDS[f]; if (!F || !ROW.has(id)) { e.push(`Ismeretlen adat: ${q.path}`); return false; } if (q.v < F.min || q.v > F.max) { e.push(`Tartományon kívüli: ${q.path} = ${q.v}`); return false; } if (!q.year || q.year < 1990 || q.year > 2100) { e.push(`Hiányzó évszám: ${q.path}`); return false; } return true; } if (a === 'scenario') { const m = MACRO[f]; if (!m || !SCENARIOS.some((s) => s.id === id)) { e.push(`Ismeretlen adat: ${q.path}`); return false; } if (q.v < m[1] || q.v > m[2]) { e.push(`Tartományon kívüli: ${q.path}`); return false; } return true; } e.push(`Ismeretlen útvonal: ${q.path}`); return false; });
  return { ok: (good.length || facts.length) && !e.some((s) => /Hiányzó mező|Forrás nélkül/.test(s)) ? { ...p, patches: good, facts } : null, errors: e };
}
export interface Diff { path: string; label: string; from: string; to: string; when: string }
const read = (path: string): { v: number | null; y?: number } => { const [a, id, f] = path.split('/'); if (a === 'scenario') return { v: (SCENARIOS.find((s) => s.id === id)?.macro as unknown as Record<string, number>)?.[f] ?? null }; const x = (ROW.get(id) as unknown as Record<string, YV | YV[]>)?.[f], q = (FIELDS[f].list ? (x as YV[])?.[0] : x) as YV | undefined; return { v: q?.[1] ?? null, y: q?.[0] }; };
const fmt = (v: number | null, dg: number): string => (v === null ? '–' : v.toLocaleString('hu-HU', { maximumFractionDigits: dg }));
const top = (l: readonly (readonly [string, string, number, ...unknown[]])[]): string => [...l].sort((a, b) => b[2] - a[2]).slice(0, 4).map((x) => `${x[1] || x[0]} ${x[2]}`).join(', ');
const ruleText = (r?: Rule): string => (r ? `${r[0]}, ${fmt(r[1] * 100, 2)}%, ${r[2]}${r[3] ? `, ${r[3]} egyéni` : ''}` : 'levezetett'), govText = (id: string): string => (GOVERNING[id] ? GOVERNING[id].source.replace(/[\\^$()]/g, '').replace(/\|/g, ', ') : 'levezetett');
function factDiff(f: DataFact): Diff[] { const r = ROW.get(f.country)!, o: Diff[] = [], add = (what: string, from: string, to: string): void => { if (from !== to) o.push({ path: `fact/${f.country}/${what}`, label: `${r.hu}: ${what}`, from, to, when: f.date }); }; if (f.election) add('választási eredmény', `${top(KNOWN[r.id]?.rows ?? r.lower?.parties ?? [])}${KNOWN[r.id]?.date ? ` (${KNOWN[r.id].date})` : ''}`, `${top(f.election)} (${f.date})`); if (f.government) add('kormánypártok', govText(r.id), f.government.parties.join(', ')); if (f.rules) add('választási szabály', ruleText(RULES[r.id]), ruleText(ruleOf(f))); if (f.house?.seats) add('parlament létszáma', String(r.lower!.seats), String(f.house.seats)); if (f.house?.term) add('ciklus (év)', String(r.lower!.term), String(f.house.term)); if (f.orgs) add('szervezetek', [...r.orgs].sort().join(', '), [...f.orgs].sort().join(', ')); return o; }
const ruleOf = (f: DataFact): Rule => { const r = f.rules!, a = [r.kind, r.threshold, r.formula] as unknown as Rule; if (r.smcSeats !== undefined) a[3] = r.smcSeats; return a; };
export function diff(p: DataPackage): Diff[] { return [...numDiff(p), ...(p.facts ?? []).flatMap(factDiff)]; }
function numDiff(p: DataPackage): Diff[] { return p.patches.map((q) => { const [a, id, f] = q.path.split('/'), F = FIELDS[f], c = read(q.path), sc = a === 'scenario'; return { path: q.path, label: `${sc ? SCENARIOS.find((s) => s.id === id)!.label : ROW.get(id)!.hu}: ${sc ? MACRO[f][0] : F.name}`, from: sc ? fmt(c.v! * (f === 'gdpUsd' ? 1 : 100), 2) : `${fmt(c.v, F.dg)}${c.y ? ` (${c.y})` : ''}`, to: sc ? fmt(q.v * (f === 'gdpUsd' ? 1 : 100), 2) : `${fmt(q.v, F.dg)} (${q.year})`, when: q.date ?? String(q.year ?? '') }; }).filter((d) => d.from !== d.to); }
// ---------- telepítés és visszavonás ----------
const base = new Map<string, string>(); // az eredeti (beépített) értékek
const undo: (() => void)[] = []; // az intézményi tények visszavonása, fordított sorrendben
function put<T>(o: Record<string, T>, k: string, v: T): void { const had = k in o, old = o[k]; undo.push(() => { if (had) o[k] = old; else delete o[k]; }); o[k] = v; }
function writeFact(f: DataFact, p: DataPackage): void {
  const id = f.country, r = ROW.get(id)!, s = f.source ?? p.source, any = r as unknown as Record<string, unknown>;
  // régebbi választás nem írhat felül frissebbet
  if (f.election && !((KNOWN[id]?.date ?? '') > f.date)) { put(KNOWN, id, { doc: true, date: f.date, src: s.title, url: s.url, rows: f.election }); if (!f.government) { put(GOVERNING, id, /(?!)/); put(GOV_SINCE, id, f.date); } }
  if (f.government) { put(GOVERNING, id, new RegExp(`^(${f.government.parties.map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})$`)); put(GOV_SINCE, id, f.government.since ?? f.date); }
  if (f.rules) put(RULES, id, ruleOf(f)); if (f.house) put(any, 'lower', { ...r.lower!, ...(f.house.seats ? { seats: f.house.seats } : {}), ...(f.house.term ? { term: f.house.term } : {}) }); if (f.orgs) put(any, 'orgs', [...f.orgs]);
}
function write(q: DataPatch): void { const [a, id, f] = q.path.split('/'), key = `${a}/${id}/${f}`; if (a === 'scenario') { const m = SCENARIOS.find((s) => s.id === id)!.macro as unknown as Record<string, number>; if (!base.has(key)) base.set(key, JSON.stringify(m[f])); m[f] = q.v; return; } const r = ROW.get(id) as unknown as Record<string, YV | YV[] | undefined>; if (!base.has(key)) base.set(key, JSON.stringify(r[f] ?? null)); if (FIELDS[f].list) r[f] = [[q.year!, q.v] as YV, ...((r[f] as YV[]) ?? []).filter((x) => x[0] !== q.year)].sort((x, y) => y[0] - x[0]).slice(0, 3); else if (!r[f] || !(r[f] as YV)[0] || q.year! >= (r[f] as YV)[0]) r[f] = [q.year!, q.v]; }
/** minden újraszámolásnál a beépített alapból indul, ezért a visszavonás pontos */
export function applyAll(l: Installed[]): string { while (undo.length) undo.pop()!(); for (const [k, v] of base) { const [a, id, f] = k.split('/'); if (a === 'scenario') (SCENARIOS.find((s) => s.id === id)!.macro as unknown as Record<string, unknown>)[f] = JSON.parse(v); else (ROW.get(id) as unknown as Record<string, unknown>)[f] = JSON.parse(v); } base.clear(); const on = l.filter((x) => x.active); for (const x of on) { for (const q of x.pkg.patches) write(q); for (const f of x.pkg.facts ?? []) writeFact(f, x.pkg); } return versionOf(l); }
export const versionOf = (l: Installed[]): string => [DATA_VERSION, ...l.filter((x) => x.active).map((x) => x.pkg.id)].join('+');
// ---------- automatikus lekérés: Világbank, nyílt API ----------
export async function fetchWorldBank(onStep: (done: number, total: number, what: string) => void, get: (url: string) => Promise<unknown> = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }): Promise<DataPackage> {
  const F = Object.entries(FIELDS).filter(([, f]) => f.wb), out: DataPatch[] = []; let i = 0, last = '';
  for (const [k, f] of F) { onStep(i++, F.length, f.name); const j = (await get(`https://api.worldbank.org/v2/country/all/indicator/${f.wb}?format=json&mrnev=1&per_page=400`)) as [{ lastupdated?: string }, { countryiso3code: string; date: string; value: number | null }[]]; if (!Array.isArray(j?.[1])) throw new Error('Váratlan válasz a Világbanktól.'); if ((j[0]?.lastupdated ?? '') > last) last = j[0].lastupdated!; for (const x of j[1]) { const r = ROW.get(x.countryiso3code); if (!r || x.value === null) continue; const v = x.value * (f.k ?? 1), y = +x.date, cur = read(`country/${r.id}/${k}`); if (v < f.min || v > f.max || (cur.y !== undefined && y < cur.y)) continue; out.push({ path: `country/${r.id}/${k}`, v: +v.toPrecision(7), year: y }); } }
  onStep(F.length, F.length, ''); const d = new Date().toISOString().slice(0, 10); return { format: 1, id: `wb-${last || d}`, version: last || d, title: `Világbank-mutatók (${last || d})`, created: d, source: { title: 'World Bank Open Data', url: 'https://data.worldbank.org/' }, patches: out };
}
export { COUNTRIES };
