/** A hivatalos szavazatokból a valódi szabály szerinti mandátumszámítás: a meglévő, tiszta `hungarian` függvényt használja. */
import { countPlurality, hungarian } from '../institutions/electoral.ts';
import type { Election } from './types.ts';

export interface SeatCount { smc: Record<string, number>; list: Record<string, number>; total: Record<string, number>; fragments: Record<string, number>; prefQuota: number; qualified: string[] }
/** a független jelöltek körzetenként sorszámozott kulcsa (FGTLN#2) egy azonosítóra */
const plain = (k: string): string => k.replace(/#\d+$/, '');
const fold = (o: Record<string, number>): Record<string, number> => { const r: Record<string, number> = {}; for (const [k, v] of Object.entries(o)) r[plain(k)] = (r[plain(k)] ?? 0) + v; return r; };
/** Egy betöltött választás mandátumai a körzeti és a listás szavazatokból (győzteskompenzáció, küszöbök, nemzetiségi kedvezmény). */
export function seatsOfElection(e: Election): SeatCount {
  const r = hungarian({ lists: e.lists.map((l) => ({ id: l.id, votes: l.votes, parties: l.parties, minority: l.minority })), constituencies: e.cons.map((c) => countPlurality(c.id, '', c.smc)) });
  return { smc: fold(r.smc), list: r.list, total: fold(r.total), fragments: Object.fromEntries(r.qualified.map((q) => [q, r.fragments[q]])), prefQuota: r.preferentialQuota, qualified: r.qualified };
}
/** Az egyéni győztes jelölő szervezete körzetenként. */
export const winnersOf = (e: Election): string[] => e.cons.map((c) => plain(Object.entries(c.smc).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0][0]));
/** A hivatalos és a számolt mandátumok egyezése: üres lista, ha minden egyezik. */
export function checkElection(e: Election): string[] {
  const s = seatsOfElection(e), o = e.official, bad: string[] = [], same = (a: Record<string, number>, b: Record<string, number>): boolean => { const k = new Set([...Object.keys(a), ...Object.keys(b)]); for (const x of k) if ((a[x] ?? 0) !== (b[x] ?? 0)) return false; return true; };
  if (!same(s.smc, o.smc)) bad.push('egyéni mandátumok'); if (!same(s.list, o.list)) bad.push('listás mandátumok'); if (!same(s.total, o.total)) bad.push('összes mandátum'); if (s.prefQuota !== o.prefQuota) bad.push('kedvezményes kvóta');
  if (o.fragments) for (const q of s.qualified) if (s.fragments[q] !== o.fragments[q]) bad.push(`töredékszavazat: ${q}`);
  return bad;
}
