/**
 * A játszott ország havi idősorainak naptára (`Nation.series`). A motor minden hónap első napján rögzít egy mintát, a kezdőnap hónapja után először
 * (game/tick.ts: monthly), ezért a v[i] minta napja a `series.from` hónapja utáni (i+1). hónap elseje, nem maga a kezdőnap. Minden diagram és műsor innen kérdezi.
 */
import { dayOf, ymd } from '../core/calendar.ts';
import type { Nation } from './types.ts';

type Dated = { series: Pick<Nation['series'], 'from' | 'v'> };
const monthNo = (d: number): number => { const t = ymd(d); return t.y * 12 + t.m - 1; };
/** az adott napon már meglévő utolsó minta sorszáma; −1: a kezdés hónapjában még nincs minta, −2 és kisebb: a nap a kezdés előtti hónapokba esik */
export const sampleIx = (n: Dated, day: number): number => monthNo(day) - monthNo(n.series.from) - 1;
/** az i. minta napja */
export const sampleDay = (n: Dated, i: number): number => { const m = monthNo(n.series.from) + 1 + i; return dayOf(Math.floor(m / 12), (m % 12) + 1, 1); };
/** Az idősor értéke egy adott napon: az utolsó minta, amely nem későbbi a napnál. `undefined`: a napra nincs adat (az első minta előtt, vagy a sor addigra véget ért). */
export const at = (n: Dated, k: string, day: number): number | undefined => { const i = sampleIx(n, day); return i < 0 ? undefined : n.series.v[k]?.[i]; };
/** Egy sor utolsó `k` mintája és az első megmaradt minta napja. Egy megszűnt párt sora a megszűnésekor véget ér, ezért a kezdet mindig a sor elejétől számít. */
export function tail(n: Dated, key: string, k = Infinity): { v: number[]; from: number } {
  const all = n.series.v[key] ?? [], cut = Math.max(0, all.length - k); return { v: cut ? all.slice(cut) : all, from: sampleDay(n, cut) };
}
