/**
 * A szakmai profil a világban: a kezdőérték kiosztása (valós személynél a kutatási réteg modellbecslése, generált szereplőnél a jellemből
 * és az álláspontból képzett érték), a tanszéki átlag, az évi elmozdulás, és a nézet lekérdezése a döntésekhez.
 */
import { profileOf, type RProfile } from '../data/research.ts';
import { AD, ADIMS, DRIFT_REAL, NAD, apOf, driftAp, genAp, repDefault, studentAp, tasteWith, topicView, type AP, type Topic } from './adims.ts';
import { TR } from './dims.ts';
import { liveDepts, prefOf, teachersOf, yearOf } from './core.ts';
import type { Inst, MWorld, P } from './types.ts';

/**
 * A dokumentált modellbecslés tömbként (ADIMS sorrendje), ahogyan a játék használja: a hiányzó dimenzió null, és null az is, amelyet csak egyetlen,
 * nem saját szavú megnyilvánulás támaszt alá (az adatlap megmutatja, de döntésben nem számít: egyetlen adatból a játék nem következtet álláspontra).
 */
export function docAp(pr: RProfile): AP { return ADIMS.map((d) => (pr.dims[d]?.solid ? pr.dims[d].v : null)); }
export const docApOf = (p: P | undefined | null): AP | null => { const x = profileOf(p?.q); return x ? docAp(x.p) : null; };
/** A profil kezdőértéke egy oktatónak (ha még nincs). Valós személynél a repertoár is a dokumentált profil szerint tolódik el. */
export function initAp(p: P): void {
  if (p.ap || p.kind !== 'teacher') return;
  if (p.q) { const d = docApOf(p); if (d) { p.ap = d; const g = profileOf(p.q)?.p.dims.genres?.only, dt = g && !g.includes('jazz') ? d.map((x, k) => (k === AD.genres ? null : x)) : d; p.taste = tasteWith(p.taste, dt); } }
  else if (p.pos) p.ap = genAp(p, p.pos);
}
export function ensureProfiles(m: MWorld): void { for (const p of Object.values(m.people)) if (p.kind === 'teacher' && !p.ap) initAp(p); }
/** Egy szereplő nézete egy műfaji kérdésben: oktatónál a profiljából, generált hallgatónál az elvárásaiból; null, ha nincs ismert álláspontja. */
export function viewOf(p: P, t: Topic): number | null { return topicView(p.kind === 'student' ? studentAp(p, prefOf(p)) : scoped(p, t), t); }
/**
 * Valós személy profilja egy adott műfaji kérdéshez: az a dimenzió, amelynek a megnyilvánulásai a kutatás szerint csak más kérdésről szólnak (`only`),
 * ebben a kérdésben ismeretlennek számít. Aki például csak a populáris zenéről nyilatkozott, annak a szavaiból a játék nem következtet a jazzről vallott nézetére.
 */
export function scoped(p: P, t: Topic): AP | null {
  const a = apOf(p); if (!a || !p.q) return a; const pr = profileOf(p.q)?.p; if (!pr) return a; let b: AP | null = null;
  for (const d of ADIMS) { const o = pr.dims[d]?.only; if (o && !o.includes(t) && a[AD[d]] != null) { b ??= a.slice(); b[AD[d]] = null; } }
  return b ?? a;
}
/** Egy oktatói kör ismert értékeinek átlaga dimenziónként (null, ahol senkié sem ismert). */
export function meanAp(T: readonly P[]): (number | null)[] {
  const s = new Array(NAD).fill(0), n = new Array(NAD).fill(0); for (const t of T) { const a = apOf(t); if (!a) continue; for (let k = 0; k < NAD; k++) if (a[k] != null) { s[k] += a[k]!; n[k]++; } }
  return s.map((x, k) => (n[k] ? x / n[k] : null));
}
/** Az intézmény oktatóinak átlagos nézete egy műfaji kérdésben (csak az ismert álláspontúak); null, ha senkié sem ismert. */
export function instView(m: MWorld, i: Inst, t: Topic): number | null { let s = 0, n = 0; for (const p of teachersOf(m, i)) { const v = viewOf(p, t); if (v != null) { s += v; n++; } } return n ? s / n : null; }
/** Évi lépés: a profilok lassú elmozdulása a tanszéki társak felé. Valós személy ismeretlen dimenziója ismeretlen marad, az ismert pedig a dokumentált érték közelében. */
export function profilesYear(m: MWorld, i: Inst): void {
  const y = yearOf(m);
  for (const d of liveDepts(i)) { const T = teachersOf(m, i).filter((t) => t.dept === d.id); for (const t of T) if (!t.ap) initAp(t); const mean = meanAp(T);
    for (const t of T) { const a = apOf(t); if (!a) continue; driftAp(a, mean, t.q ? DRIFT_REAL : 0.03 + 0.06 * t.tr[TR.coop] * (1 - 0.5 * t.tr[TR.trad]), t.id, y, t.q ? docApOf(t) ?? undefined : undefined); } }
}
/** Mennyit mozdult a szimulációban egy valós személy értéke a dokumentált becsléshez képest (dimenziónként; null, ahol nincs dokumentált érték). */
export function simShift(p: P): (number | null)[] | null { const d = docApOf(p), a = apOf(p); return d && a ? d.map((x, k) => (x == null || a[k] == null ? null : Math.round((a[k]! - x) * 1000) / 1000)) : null; }
/** Régebbi mentés felzárkóztatása: a műsorpolitika és a szakmai profilok pótlása (a betöltéskor fut). */
export function migrateProfiles(m: MWorld): void { const y = yearOf(m); for (const i of Object.values(m.insts)) i.pol.rep ??= repDefault(y); ensureProfiles(m); }
export { AD };
