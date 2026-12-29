/**
 * A felület számára előkészített, megjelenítéstől független adatok: a pártok egységes listája (a játszott ország részletes
 * és a többi ország egyszerűsített pártjai egy alakban), a dokumentált és a szimulált idősorok külön, a rendszerváltások
 * országonként és világszinten. Itt nincs DOM: a függvények tesztből is hívhatók.
 */
import type { Actor, Ideo, Nation, Party, PolityEvent, World } from '../world/types.ts';
import { ROW } from '../world/data.ts';
import { ymd } from '../core/calendar.ts';
import { inGov, seatsOf } from '../game/context.ts';
import { INDS, REGIMES, scores } from './dims.ts';
import { vdemSeries } from './seed.ts';

export interface PView { id: string; name: string; short: string; color: string; support: number; seats: number; inGov: boolean; ideo: Ideo; /** a szimulációban jött létre (a kezdőnapon nem létezett) */ sim: boolean; /** a játszott ország pártja: van lapja, frakciói */ full: boolean }
const lumpName = (id: string, name: string): boolean => id === 'EGYEB' || id === 'NEMZ' || /^(Other|Independent|Egyéb|Független)/i.test(name);

/** Egy ország pártjai a profiljukkal, támogatottság szerint csökkenő sorban. A gyűjtőtételek („egyéb”, „függetlenek”) kimaradnak. */
export function partiesOf(w: World, cid: string): PView[] {
  const out: PView[] = [];
  if (cid === w.focus) { const n = w.nation; for (const p of n.parties) if (p.active && p.ideo && !lumpName(p.id, p.name)) out.push({ id: p.id, name: p.name, short: p.short, color: p.color, support: n.support[p.id] ?? 0, seats: seatsOf(n, p.id), inGov: inGov(n, p.id), ideo: p.ideo, sim: !!p.from || p.founded > ymd(w.start).y, full: true }); }
  else for (const p of w.countries[cid]?.parties ?? []) if (p.ideo && !lumpName(p.id, p.name)) out.push({ id: p.id, name: p.name, short: p.short, color: p.color, support: p.support, seats: p.seats, inGov: p.inGov, ideo: p.ideo, sim: !p.documented, full: false });
  return out.sort((a, b) => b.support - a.support || (a.id < b.id ? -1 : 1));
}

/** A profil egy dimenziójának évenkénti (a többi országban kétévenkénti) pillanatképei: [nap, érték 0…1], a végén a mostani állapottal. */
export function dimTrail(x: Ideo, k: number, today: number): [number, number][] {
  const o = x.hist.map((r): [number, number] => [r[0], r[k + 1] / 100]); if (!o.length || o[o.length - 1][0] < today) o.push([today, x.v[k]]); return o;
}

/** Egy mutató értéke egy tízelemű mutatótömbből: `key` a mutató sorszáma, vagy 'dem' az összesített demokrácia-index. */
const pick = (v: (number | null)[], key: number | 'dem'): number | null => {
  if (key !== 'dem') return v[key] ?? null; if (v.some((x) => x == null)) return null; return scores(v as number[]).dem;
};
export interface Track { /** dokumentált (V-Dem) évek a kezdőévig: [év, érték 0…1] */ doc: [number, number][]; /** a szimuláció évei: [év (törtrésszel), érték 0…1] */ sim: [number, number][]; /** a kiinduló adat éve */ y0?: number }
const yearOf = (day: number): number => { const d = ymd(day); return d.y + (d.m - 1) / 12 + (d.d - 1) / 365; };
/** Egy ország egy mutatójának (vagy a demokrácia-indexnek) teljes idősora: a dokumentált múlt és a szimulált szakasz külön tömbben. */
export function track(w: World, cid: string, key: number | 'dem'): Track {
  const P = w.countries[cid]?.pol; if (!P) return { doc: [], sim: [] };
  const y0 = ymd(w.start).y, doc: [number, number][] = [];
  if (P.src === 'vdem') for (const r of vdemSeries(cid, P.y ?? y0)) { const x = pick(r.v, key); if (x != null) doc.push([r.y, x]); }
  const sim: [number, number][] = [[yearOf(w.start), pick(P.i0, key)!]];
  for (const r of P.ser) if (r[0] > w.start) sim.push([yearOf(r[0]), pick(r.slice(1).map((x) => x / 100), key)!]);
  if (w.day > w.start && (!P.ser.length || P.ser[P.ser.length - 1][0] < w.day)) sim.push([yearOf(w.day), pick(P.i, key)!]);
  return { doc, sim, y0: P.y };
}

export interface Change { c: string; name: string; d: number; from: number; to: number; ev?: PolityEvent }
/** Egy ország rezsimváltásai időrendben, a hozzájuk tartozó naplóbejegyzéssel (okok, következmények). */
export function changesOf(w: World, cid: string): Change[] {
  const P = w.countries[cid]?.pol; if (!P) return []; const name = ROW.get(cid)?.hu ?? cid;
  return P.hist.map(([d, from, to]) => ({ c: cid, name, d, from, to, ev: P.log.find((e) => e.d === d && e.from === from && e.to === to) ?? P.log.find((e) => Math.abs(e.d - d) <= 31 && e.to === to) }));
}
/** A világ összes rezsimváltása, a legfrissebbel kezdve. */
export function worldChanges(w: World): Change[] {
  const out: Change[] = []; for (const c of Object.values(w.countries)) if (c.pol && ROW.get(c.id)?.sov) out.push(...changesOf(w, c.id));
  return out.sort((a, b) => b.d - a.d || (a.c < b.c ? -1 : 1));
}

/** Az országok száma rezsimtípusonként évente, a kezdőnaptól máig: a kezdő besorolásból és a váltások naplójából visszaszámolva. */
export function regimeYears(w: World): { years: number[]; n: number[][] } {
  const y0 = ymd(w.start).y, y1 = ymd(w.day).y, years: number[] = []; for (let y = y0; y <= y1; y++) years.push(y);
  const n = REGIMES.map(() => years.map(() => 0));
  for (const c of Object.values(w.countries)) { const P = c.pol; if (!P || !ROW.get(c.id)?.sov) continue; let r = P.r0, j = 0;
    years.forEach((y, i) => { while (j < P.hist.length && ymd(P.hist[j][0]).y <= y) r = P.hist[j++][2]; n[r][i]++; }); }
  return { years, n };
}

/** Az országok a mostani besorolásukkal és a demokrácia-index változásával, index szerint csökkenő sorban. */
export function countryRows(w: World): { c: string; name: string; regime: number; r0: number; dem: number; dem0: number; est: boolean }[] {
  const out = []; for (const c of Object.values(w.countries)) { const P = c.pol; if (!P || !ROW.get(c.id)?.sov) continue; out.push({ c: c.id, name: ROW.get(c.id)!.hu, regime: P.regime, r0: P.r0, dem: scores(P.i).dem, dem0: scores(P.i0).dem, est: P.src !== 'vdem' }); }
  return out.sort((a, b) => b.dem - a.dem || (a.name < b.name ? -1 : 1));
}
/** Akit a felület egy áramlat élén megnevezhet: kizárólag kitalált, a pártban ma is tevékeny szereplő. Valós személyhez a program nem rendel áramlatot (az áramlat iránya egyéni álláspontot sugallna). */
export function factionHead(n: Nation, P: Party, f: Party['factions'][number]): Actor | undefined {
  const a = n.actors[f.head]; return a && !a.q && a.active && a.party === P.id ? a : undefined;
}
export { INDS };
/** az alkotmányos réteg nézetei: alkotmánytörténet, folyamatban lévő eljárás, a korona elfogadottsága a mozgatóival (constitution.ts) */
export { constitutionOf, crownOf, pendingOf, worldConstitution, CON_KIND } from './constitution.ts';
