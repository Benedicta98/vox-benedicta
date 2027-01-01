/**
 * Koalíciós számtan a végleges mandátumokból: mely pártok együtt érik el a többséget.
 * Csak összeadás; arról, hogy egy kormány megalakul-e, a modul nem állít semmit.
 */
import type { PartyId } from '../world/types.ts';

export interface Combo { parties: PartyId[]; seats: number; /** helyek a többség fölött */ spare: number }
/** Abszolút többség: a helyek több mint a fele. Ugyanez a szabály dönt a motor kormányalakításában is. */
export const majorityOf = (total: number): number => Math.floor(total / 2) + 1;
export const sumOf = (seats: Record<PartyId, number>, ids: Iterable<PartyId>): number => { let s = 0; for (const p of new Set(ids)) s += seats[p] ?? 0; return s; };

/**
 * Minden minimális nyerő kombináció: együtt megvan a többségük, de bármelyik tag kilépésével elveszne.
 * `skip`: nem szervezetek (gyűjtősorok), amelyek nem köthetnek megállapodást; `limit`: ennyi kombinációnál a felsorolás megáll.
 */
export function minimalWinning(seats: Record<PartyId, number>, need: number, o: { skip?: (p: PartyId) => boolean; limit?: number } = {}): { list: Combo[]; cut: boolean } {
  const ps = Object.entries(seats).filter(([p, k]) => k > 0 && !o.skip?.(p)).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)), limit = o.limit ?? 4000, list: Combo[] = []; let cut = false;
  const left: number[] = new Array(ps.length + 1).fill(0); for (let i = ps.length - 1; i >= 0; i--) left[i] = left[i + 1] + ps[i][1];
  // csökkenő sorrendben véve a legkisebb tag mindig az utolsó: a halmaz akkor minimális, ha az utolsó tag nélkül nincs meg a többség
  const walk = (i: number, sum: number, set: PartyId[]): void => {
    if (cut) return;
    for (let k = i; k < ps.length; k++) {
      if (sum + left[k] < need) return;
      const s = sum + ps[k][1];
      if (s >= need) { if (list.length >= limit) { cut = true; return; } list.push({ parties: [...set, ps[k][0]], seats: s, spare: s - need }); } else walk(k + 1, s, [...set, ps[k][0]]);
    }
  };
  if (need > 0) walk(0, 0, []);
  return { list: list.sort((a, b) => a.parties.length - b.parties.length || b.seats - a.seats || (a.parties.join() < b.parties.join() ? -1 : 1)), cut };
}
