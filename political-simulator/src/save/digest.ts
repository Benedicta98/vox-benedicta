/**
 * Egy világ kicsi, összehasonlítható kivonata: a teljes mentés (száz évnél közel 20 MB) helyett ennyi marad a memóriában, amikor két idővonalat egymás mellé teszünk.
 * Tiszta függvények. A kivonat csak tárolt értékekből készül (world/chronicle.ts); ahol nincs adat, ott az év hiányzik a sorból.
 */
import type { World } from '../world/types.ts';
import { ymd } from '../core/calendar.ts';
import { ROW } from '../world/data.ts';
import { regimeYears } from '../polity/view.ts';
import { type EcoKey, type GovYear, govList, homeLine, yearLine } from '../world/chronicle.ts';
import { isNation } from '../usa/util.ts';
import type { SaveHead } from './store.ts';

export type Line = [number, number][];
export interface Digest {
  id: string; parent: string | null; name: string; seed: string; focus: string; start: number; day: number;
  govs: GovYear[]; /** pártok: [rövid név, szín, alakulás napja (null: a kezdőnapon létezett), megszűnés napja] */ parties: [string, string, number | null, number | null][];
  /** választások: [nap, fajta, a mandátumok vagy arányok szöveges lenyomata] */ elections: [number, string, string][];
  /** a krónika: [nap, szöveg] */ chron: [number, string][];
  /** rezsimváltások az összes országban: [nap, ország, hová], nap szerint */ regimes: [number, string, number][]; /** országok száma rezsimtípusonként évente */ counts: { years: number[]; n: number[][] };
  /** évzáró idősorok a játszott országból */ lines: Partial<Record<EcoKey | 'dem' | 'approval', Line>>;
  /** a havi reál-GDP sora: az első eltérő hónap kereséséhez; `end`: az utolsó elem hónapja (év × 12 + hónap) */ month: { v: number[]; end: number };
}
export const LINES: (EcoKey | 'dem' | 'approval')[] = ['growth', 'infl', 'unemp', 'debt', 'sat', 'dem', 'approval'];
export function digestOf(w: World, name = ''): Digest {
  const n = w.nation, N = isNation(w, w.focus), lines: Digest['lines'] = {}, t = ymd(w.day), hl: Record<string, string> = { sat: 'sat' };
  for (const k of LINES) { const l = k === 'approval' ? homeLine(w, 'approval') : k === 'dem' ? yearLine(w, w.focus, 'dem').sim : N ? homeLine(w, hl[k] ?? k) : yearLine(w, w.focus, k).sim; if (l.length) lines[k] = l; }
  const regimes: Digest['regimes'] = []; for (const c of Object.values(w.countries)) if (ROW.get(c.id)?.sov) for (const [d, , to] of c.pol?.hist ?? []) regimes.push([d, c.id, to]); regimes.sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : 1));
  return {
    id: w.id, parent: w.parent, name, seed: w.seed, focus: w.focus, start: w.start, day: w.day, govs: govList(w),
    parties: N ? n.parties.filter((p) => !p.rest).map((p) => [p.short, p.color, (n.chron ?? []).find((c) => c.party === p.id && (c.kind === 'founded' || c.kind === 'split'))?.day ?? null, p.active ? null : p.ended ?? null]) : [],
    elections: N ? n.elections.map((e) => [e.day, e.kind, Object.entries(Object.keys(e.seats).length ? e.seats : e.list).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([p, v]) => `${e.names[p]?.[0] ?? p} ${v < 1 ? Math.round(v * 1000) / 10 + '%' : v}`).join(', ')] as [number, string, string]) : (w.us?.el.hist ?? []).map((h) => [h.d, h.k, Object.entries(h.h ?? {}).map(([p, v]) => `${p} ${v}`).join(', ')] as [number, string, string]),
    chron: N ? (n.chron ?? []).map((c) => [c.day, c.text] as [number, string]) : [], regimes, counts: regimeYears(w), lines, month: { v: N ? n.series.v.real ?? [] : [], end: t.y * 12 + t.m - 1 },
  };
}
export type DiffKind = 'eco' | 'chron' | 'regime' | 'elect' | 'end';
/** `exact`: a nap a tárolt esemény napja; különben csak a hónap ismert */
export interface Divergence { day: number; kind: DiffKind; /** az eltérő bejegyzés a két ágon (ország vagy szöveg); null: az adott ágon ekkor nincs bejegyzés */ a: string | null; b: string | null }
const firstDiff = <T extends [number, ...unknown[]]>(a: T[], b: T[], until: number): { day: number; a: T | null; b: T | null } | null => {
  for (let i = 0; ; i++) {
    const x = a[i] && a[i][0] <= until ? a[i] : null, y = b[i] && b[i][0] <= until ? b[i] : null; if (!x && !y) return null;
    if (!x || !y || JSON.stringify(x) !== JSON.stringify(y)) { const d = Math.min(x?.[0] ?? Infinity, y?.[0] ?? Infinity); return { day: d, a: x && x[0] === d ? x : null, b: y && y[0] === d ? y : null }; }
  }
};
/**
 * Az első eltérés a két idővonal közös szakaszán; null, ha a közös szakasz minden tárolt adata azonos. A havi gazdasági sor a legérzékenyebb:
 * a megváltozott véletlen vagy döntés hatása ott látszik először, a krónikában általában csak később.
 */
export function divergence(a: Digest, b: Digest): Divergence | null {
  const until = Math.min(a.day, b.day), o: Divergence[] = [], e = firstDiff(a.elections, b.elections, until), c = firstDiff(a.chron, b.chron, until), r = firstDiff(a.regimes, b.regimes, until), T = (x: [number, string, number] | null): string | null => (x ? `${x[1]}:${x[2]}` : null);
  if (c) o.push({ day: c.day, kind: 'chron', a: c.a?.[1] ?? null, b: c.b?.[1] ?? null }); if (e) o.push({ day: e.day, kind: 'elect', a: e.a?.[2] ?? null, b: e.b?.[2] ?? null }); if (r) o.push({ day: r.day, kind: 'regime', a: T(r.a), b: T(r.b) });
  const A = a.month, B = b.month, sa = A.end - A.v.length + 1, sb = B.end - B.v.length + 1; for (let m = Math.max(sa, sb); m <= Math.min(A.end, B.end); m++) if (A.v[m - sa] !== B.v[m - sb]) { o.push({ day: Date.UTC(Math.floor(m / 12), m % 12, 1) / 864e5, kind: 'eco', a: String(A.v[m - sa]), b: String(B.v[m - sb]) }); break; }
  return o.sort((x, y) => x.day - y.day || (x.kind === 'eco' ? 1 : -1))[0] ?? null;
}
/** Van-e közös eredetük: ugyanaz a játszma elágazásai (a szülők lánca találkozik). */
export function related(heads: Pick<SaveHead, 'branch' | 'parent'>[], a: string, b: string, parentOfA: string | null = null): boolean {
  const up = new Map(heads.map((h) => [h.branch, h.parent])); if (parentOfA && !up.get(a)) up.set(a, parentOfA); const chain = (x: string): Set<string> => { const s = new Set<string>(); for (let k: string | null | undefined = x; k && !s.has(k); k = up.get(k)) s.add(k); return s; }, B = chain(b); return [...chain(a)].some((x) => B.has(x));
}
