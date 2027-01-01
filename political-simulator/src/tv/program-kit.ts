/** A műsorok közös segédei: munkatársak, idősorok adott napon, dátumok, krónika és hivatkozások. Tiszta függvények. */
import { Rng, seedState } from '../core/rng.ts';
import { dayOf, fmtDate, HU_MONTHS, ymd } from '../core/calendar.ts';
import { makeName, poolOf } from '../actors/names.ts';
import { num, onDay } from '../i18n/hungarian.ts';
import { ROW } from '../world/data.ts';
import type { Chron, ChronKind, Nation, World } from '../world/types.ts';
import { type Cast, type GSer, hosts, type Line } from './rundown.ts';

export const tidy = (l: Line[]): Line[] => l.map((x) => ({ ...x, text: x.text.replace(/\s{2,}/g, ' ').trim() })).filter((x) => x.text);
export const NM = (id: string): string => ROW.get(id)?.hu ?? id;
/** a csatorna további állandó, kitalált munkatársa: a neve a világ magjából következik, a többi munkatársétól különbözik */
export function staff(w: World, key: 'gazdasag' | 'kulpolitika', role: string, sex: 0 | 1, age: number): Cast {
  const r = new Rng(seedState(`${w.seed}/tv/staff/${key}`)), H = hosts(w), taken = new Set<string>([...Object.values(H).map((x) => x.name), ...Object.values(w.nation.actors).map((x) => x.name)]);
  return { name: makeName(r, poolOf(w.focus, ROW.get(w.focus)?.sub ?? ''), sex, taken), role, sex, age, look: Math.floor(r.f() * 9000) + 250, host: true };
}
const MON = 30.4375;
/** az idősor értéke egy adott napon (havi minták) */
export const at = (n: Nation, k: string, day: number): number | undefined => { const v = n.series.v[k]; if (!v?.length) return undefined; const i = Math.round((day - n.series.from) / MON); return i < 0 || i >= v.length ? undefined : v[i]; };
/** az idősor egy szakasza két nap között; `from`: az első minta napja */
export function slice(n: Nation, k: string, a: number, b: number): { v: number[]; from: number } { const v = n.series.v[k] ?? [], i0 = Math.max(0, Math.round((a - n.series.from) / MON)), i1 = Math.min(v.length - 1, Math.round((b - n.series.from) / MON)); return { v: i1 >= i0 ? v.slice(i0, i1 + 1) : [], from: n.series.from + Math.round(i0 * MON) }; }
/** több sor ugyanarra az időszakra; csak a teljes hosszúságúak maradnak */
export function seriesOf(n: Nation, list: [key: string, name: string, color: string][], a: number, b: number): { series: GSer[]; from: number } { const l = list.map(([k, name, color]) => ({ name, color, ...slice(n, k, a, b) })), m = Math.max(0, ...l.map((x) => x.v.length)), ok = l.filter((x) => x.v.length === m && m > 2); return { series: ok.map(({ name, color, v }) => ({ name, color, v })), from: ok[0]?.from ?? a }; }
export const pp = (x: number, d = 1): string => num(Math.abs(x) * 100, d);
/** »2030. április 7-én« és »május 3-án« */
export const onDate = (day: number): string => fmtDate(day).replace(/\d+\.$/, onDay(ymd(day).d));
export const onMonthDay = (day: number): string => { const t = ymd(day); return `${HU_MONTHS[t.m - 1]} ${onDay(t.d)}`; };
export const short = (day: number): string => fmtDate(day, 'hu', true);
/** a krónikabejegyzés hivatkozása: a sorszáma a krónikában */
export const cref = (n: Nation, x: Chron): string => `chron/${(n.chron ?? []).indexOf(x)}`;
export const pick = (l: Chron[], ...k: ChronKind[]): Chron[] => l.filter((x) => k.includes(x.kind));
export const spoken = (x: Chron): string => x.text.replace(/\s*\(Szimulált esemény\.\)\s*/g, ' ').replace(/ → /g, ' helyett ').trim().replace(/[.]$/, '');
export const yearRange = (y: number): [number, number] => [dayOf(y, 1, 1), dayOf(y + 1, 1, 1) - 1];
