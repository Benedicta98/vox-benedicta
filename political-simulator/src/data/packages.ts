/**
 * Adatfrissítés: a beépített adatok fölé telepíthető, verziózott, visszavonható csomagok.
 * Csak új játszmák kiinduló értékeit módosítják; az elindított világok a saját állapotukat hordozzák, így érintetlenek maradnak.
 */
import { COUNTRIES, ROW } from '../world/data.ts';
import { SCENARIOS } from '../institutions/modules/hungary.ts';
import { DATA_VERSION } from './version.ts';

export interface DataPatch { path: string; v: number; year?: number; date?: string }
export interface DataPackage { format: 1; id: string; version: string; title: string; created: string; source: { title: string; url: string }; patches: DataPatch[] }
export interface Installed { pkg: DataPackage; active: boolean; at: number }
type YV = [number, number];
/** módosítható mezők és elfogadható tartományuk: hibás adat nem kerülhet a modellbe */
export const FIELDS: Record<string, { name: string; unit: string; min: number; max: number; list?: boolean; wb?: string; k?: number; dg: number }> = {
  pop: { name: 'Népesség', unit: 'fő', min: 500, max: 2e9, wb: 'SP.POP.TOTL', dg: 0 }, gdp: { name: 'GDP', unit: 'milliárd USD', min: 0.01, max: 60000, wb: 'NY.GDP.MKTP.CD', k: 1e-9, dg: 1 }, ppp: { name: 'GDP vásárlóerőn', unit: 'milliárd USD', min: 0.01, max: 80000, wb: 'NY.GDP.MKTP.PP.KD', k: 1e-9, dg: 1 },
  growth: { name: 'Növekedés', unit: '%', min: -60, max: 90, list: true, wb: 'NY.GDP.MKTP.KD.ZG', dg: 1 }, infl: { name: 'Infláció', unit: '%', min: -20, max: 2000, list: true, wb: 'FP.CPI.TOTL.ZG', dg: 1 }, unemp: { name: 'Munkanélküliség', unit: '%', min: 0, max: 60, list: true, wb: 'SL.UEM.TOTL.ZS', dg: 1 }, debt: { name: 'Államadósság', unit: '% GDP', min: 0, max: 400, list: true, wb: 'GC.DOD.TOTL.GD.ZS', dg: 1 },
  tfr: { name: 'Termékenység', unit: 'gyermek/nő', min: 0.4, max: 9, wb: 'SP.DYN.TFRT.IN', dg: 2 }, life: { name: 'Várható élettartam', unit: 'év', min: 35, max: 95, wb: 'SP.DYN.LE00.IN', dg: 1 },
};
const MACRO: Record<string, [string, number, number]> = { growth: ['Növekedés', -0.2, 0.2], infl: ['Infláció', -0.05, 1], rate: ['Alapkamat', -0.02, 1], unemp: ['Munkanélküliség', 0, 0.4], debt: ['Államadósság', 0, 3], deficit: ['Hiány', -0.2, 0.3], rev: ['Állami bevétel', 0.1, 0.7], gdpUsd: ['GDP', 10, 5000] };

/** ellenőrzés: ismeretlen útvonal, tartományon kívüli érték vagy hibás szerkezet elutasítva */
export function validate(x: unknown): { ok: DataPackage | null; errors: string[] } {
  const e: string[] = [], p = x as DataPackage; if (!p || p.format !== 1) return { ok: null, errors: ['Ismeretlen csomagformátum.'] }; for (const k of ['id', 'version', 'title', 'created'] as const) if (typeof p[k] !== 'string' || !p[k]) e.push(`Hiányzó mező: ${k}`); if (!p.source?.title || !/^https?:\/\//.test(p.source?.url ?? '')) e.push('Forrás nélkül nem telepíthető.'); if (!Array.isArray(p.patches) || !p.patches.length) e.push('A csomag üres.');
  const good = (p.patches ?? []).filter((q) => { const [a, id, f] = q.path?.split('/') ?? []; if (!Number.isFinite(q.v)) { e.push(`Nem szám: ${q.path}`); return false; } if (a === 'country') { const F = FIELDS[f]; if (!F || !ROW.has(id)) { e.push(`Ismeretlen adat: ${q.path}`); return false; } if (q.v < F.min || q.v > F.max) { e.push(`Tartományon kívüli: ${q.path} = ${q.v}`); return false; } if (!q.year || q.year < 1990 || q.year > 2100) { e.push(`Hiányzó évszám: ${q.path}`); return false; } return true; } if (a === 'scenario') { const m = MACRO[f]; if (!m || !SCENARIOS.some((s) => s.id === id)) { e.push(`Ismeretlen adat: ${q.path}`); return false; } if (q.v < m[1] || q.v > m[2]) { e.push(`Tartományon kívüli: ${q.path}`); return false; } return true; } e.push(`Ismeretlen útvonal: ${q.path}`); return false; });
  return { ok: good.length && !e.some((s) => /Hiányzó mező|Forrás/.test(s)) ? { ...p, patches: good } : null, errors: e };
}
export interface Diff { path: string; label: string; from: string; to: string; when: string }
const read = (path: string): { v: number | null; y?: number } => { const [a, id, f] = path.split('/'); if (a === 'scenario') return { v: (SCENARIOS.find((s) => s.id === id)?.macro as unknown as Record<string, number>)?.[f] ?? null }; const x = (ROW.get(id) as unknown as Record<string, YV | YV[]>)?.[f], q = (FIELDS[f].list ? (x as YV[])?.[0] : x) as YV | undefined; return { v: q?.[1] ?? null, y: q?.[0] }; };
const fmt = (v: number | null, dg: number): string => (v === null ? '–' : v.toLocaleString('hu-HU', { maximumFractionDigits: dg }));
export function diff(p: DataPackage): Diff[] { return p.patches.map((q) => { const [a, id, f] = q.path.split('/'), F = FIELDS[f], c = read(q.path), sc = a === 'scenario'; return { path: q.path, label: `${sc ? SCENARIOS.find((s) => s.id === id)!.label : ROW.get(id)!.hu}: ${sc ? MACRO[f][0] : F.name}`, from: sc ? fmt(c.v! * (f === 'gdpUsd' ? 1 : 100), 2) : `${fmt(c.v, F.dg)}${c.y ? ` (${c.y})` : ''}`, to: sc ? fmt(q.v * (f === 'gdpUsd' ? 1 : 100), 2) : `${fmt(q.v, F.dg)} (${q.year})`, when: q.date ?? String(q.year ?? '') }; }).filter((d) => d.from !== d.to); }
// ---------- telepítés és visszavonás ----------
const base = new Map<string, string>(); // az eredeti (beépített) értékek
function write(q: DataPatch): void { const [a, id, f] = q.path.split('/'), key = `${a}/${id}/${f}`; if (a === 'scenario') { const m = SCENARIOS.find((s) => s.id === id)!.macro as unknown as Record<string, number>; if (!base.has(key)) base.set(key, JSON.stringify(m[f])); m[f] = q.v; return; } const r = ROW.get(id) as unknown as Record<string, YV | YV[] | undefined>; if (!base.has(key)) base.set(key, JSON.stringify(r[f] ?? null)); if (FIELDS[f].list) r[f] = [[q.year!, q.v] as YV, ...((r[f] as YV[]) ?? []).filter((x) => x[0] !== q.year)].sort((x, y) => y[0] - x[0]).slice(0, 3); else if (!r[f] || !(r[f] as YV)[0] || q.year! >= (r[f] as YV)[0]) r[f] = [q.year!, q.v]; }
/** minden újraszámolásnál a beépített alapból indul, ezért a visszavonás pontos */
export function applyAll(l: Installed[]): string { for (const [k, v] of base) { const [a, id, f] = k.split('/'); if (a === 'scenario') (SCENARIOS.find((s) => s.id === id)!.macro as unknown as Record<string, unknown>)[f] = JSON.parse(v); else (ROW.get(id) as unknown as Record<string, unknown>)[f] = JSON.parse(v); } base.clear(); const on = l.filter((x) => x.active); for (const x of on) for (const q of x.pkg.patches) write(q); return versionOf(l); }
export const versionOf = (l: Installed[]): string => [DATA_VERSION, ...l.filter((x) => x.active).map((x) => x.pkg.id)].join('+');
// ---------- automatikus lekérés: Világbank, nyílt API ----------
export async function fetchWorldBank(onStep: (done: number, total: number, what: string) => void, get: (url: string) => Promise<unknown> = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }): Promise<DataPackage> {
  const F = Object.entries(FIELDS).filter(([, f]) => f.wb), out: DataPatch[] = []; let i = 0, last = '';
  for (const [k, f] of F) { onStep(i++, F.length, f.name); const j = (await get(`https://api.worldbank.org/v2/country/all/indicator/${f.wb}?format=json&mrnev=1&per_page=400`)) as [{ lastupdated?: string }, { countryiso3code: string; date: string; value: number | null }[]]; if (!Array.isArray(j?.[1])) throw new Error('Váratlan válasz a Világbanktól.'); if ((j[0]?.lastupdated ?? '') > last) last = j[0].lastupdated!; for (const x of j[1]) { const r = ROW.get(x.countryiso3code); if (!r || x.value === null) continue; const v = x.value * (f.k ?? 1), y = +x.date, cur = read(`country/${r.id}/${k}`); if (v < f.min || v > f.max || (cur.y !== undefined && y < cur.y)) continue; out.push({ path: `country/${r.id}/${k}`, v: +v.toPrecision(7), year: y }); } }
  onStep(F.length, F.length, ''); const d = new Date().toISOString().slice(0, 10); return { format: 1, id: `wb-${last || d}`, version: last || d, title: `Világbank-mutatók (${last || d})`, created: d, source: { title: 'World Bank Open Data', url: 'https://data.worldbank.org/' }, patches: out };
}
export { COUNTRIES };
