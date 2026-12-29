/**
 * A felület számára előkészített, megjelenítéstől független adatok: a pártok egységes listája (a játszott ország részletes
 * és a többi ország egyszerűsített pártjai egy alakban), a dokumentált és a szimulált idősorok külön, a rendszerváltások
 * országonként és világszinten. Itt nincs DOM: a függvények tesztből is hívhatók.
 */
import type { Actor, EliteEvent, Ideo, Nation, Party, PolityEvent, World } from '../world/types.ts';
import { ROW } from '../world/data.ts';
import { ymd } from '../core/calendar.ts';
import { inGov, seatsOf } from '../game/context.ts';
import { D, INDS, REGIMES, scores } from './dims.ts';
import { CAREER, ROLES, TRAITS, TRAITS_HU } from './elite.ts';
import { DRIVERS } from './regime.ts';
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

// ---- szereplők a játszott országon kívül (elite.ts) ----
/** Egy szereplő a felületnek. Valós személynél (`real`) nincs jellemző, álláspont, stílus és elkötelezettség: a program ilyet nem rendel hozzá. */
export interface EliteRow { id: string; name: string; real: boolean; q?: string; /** életkor; valós személynél csak akkor, ha a születési éve dokumentált */ age: number | null; party: string | null; partyShort: string; role: string; roleName: string; hog: boolean; hos: boolean; leader: boolean; /** az általa vezetett áramlat */ faction: string; fame: number; since: number; traits: { k: string; name: string; v: number }[]; pos?: number[]; style?: number[]; commit?: number[]; note: string }
/** Egy ország szereplői: elöl a kormányfő és az államfő, utánuk a pártelnökök (a pártjuk támogatottsága szerint), a vezető politikusok, végül a visszavonultak. */
export function elitesOf(w: World, cid: string): EliteRow[] {
  const c = w.countries[cid], E = c?.elite; if (!c || !E) return []; const y = ymd(w.day).y, sup = new Map(c.parties.map((p) => [p.id, p])), out: (EliteRow & { o: number })[] = [];
  for (const a of Object.values(E.p)) { const P = a.party ? sup.get(a.party) : undefined, hog = E.hog === a.id, hos = E.hos === a.id, leader = !!P && P.leader === a.id && a.role === 'L', fac = P?.fac?.find((f) => f.head === a.id)?.name ?? '';
    const roleName = [hog && hos ? 'állam- és kormányfő' : hog ? 'kormányfő' : hos ? c.inst.head.title : '', leader ? 'pártelnök' : !hog && !hos || a.role === 'F' ? ROLES[a.role] ?? '' : ''].filter(Boolean).join(', ');
    out.push({ id: a.id, name: a.name, real: !!a.q, ...(a.q ? { q: a.q } : {}), age: a.born ? y - a.born : null, party: a.party, partyShort: P?.short ?? '', role: a.role, roleName, hog, hos, leader, faction: fac, fame: a.fame, since: a.since,
      traits: a.q || !a.t ? [] : TRAITS.map((k, i) => ({ k, name: TRAITS_HU[i], v: a.t![i] })), ...(a.q ? {} : { pos: a.pos, style: a.st, commit: a.cm }),
      note: a.q ? (a.role === 'X' ? 'valós személy; a szimulációban távozott hivatalából' : 'valós személy: a kezdőnapon dokumentált tisztségviselő; jellemvonást, saját álláspontot és pártállást a program nem rendel hozzá') : 'kitalált szereplő',
      o: (hog ? 0 : hos ? 1 : a.role === 'X' ? 9 : leader ? 2 : 3) - (leader ? (P?.support ?? 0) : a.fame * 0.5) }); }
  return out.sort((a, b) => a.o - b.o || (a.id < b.id ? -1 : 1)).map(({ o: _o, ...r }) => r);
}
/** Egy külföldi párt áramlatai: súly, hűség, irány a párt vonalához képest, és a vezetőjük (kitalált szereplő). */
export function lightFactions(w: World, cid: string, pid: string): { name: string; share: number; loyalty: number; lean: number[]; head: { id: string; name: string } | null; /** a szimulációban, egy politikus körül alakult */ by: string | null; since?: number }[] {
  const c = w.countries[cid], E = c?.elite, P = c?.parties.find((p) => p.id === pid); if (!E || !P?.fac) return [];
  return P.fac.map((f) => { const h = E.p[f.head], b = f.by ? E.p[f.by] : undefined; return { name: f.name, share: f.share, loyalty: f.loyalty, lean: f.lean ?? [0, 0, 0, 0], head: h && !h.q ? { id: h.id, name: h.name } : null, by: b ? b.name : null, ...(f.since !== undefined ? { since: f.since } : {}) }; });
}
/** Egy szereplő pályája: az állomások időrendben (nap, szöveg, érintett párt). Valós személynél csak a szimulációban történt, semleges állomások szerepelnek. */
export function careerOf(w: World, cid: string, id: string): { d: number; code: string; text: string; party: string }[] {
  const c = w.countries[cid], a = c?.elite?.p[id]; if (!c || !a) return [];
  return (a.car ?? []).map(([d, code, pid]) => ({ d, code, text: CAREER[code] ?? code, party: pid ? c.parties.find((p) => p.id === pid)?.short ?? '' : '' }));
}
/** Az ország szereplőinek krónikája, a legújabb elöl; minden bejegyzés szimulált esemény, okokkal. */
export function eliteLog(w: World, cid: string): EliteEvent[] { return [...(w.countries[cid]?.elite?.log ?? [])].reverse(); }
export interface EliteStats {
  countries: number; persons: number; real: number; fictional: number; parties: number; factions: number;
  /** elnökváltás, elnökválasztás (ebből kihívás, amelyet az elnök megvédett), személy vezette szakadás, átlépés, új áramlat, visszavonulás, új vezető politikus, alapítás, beolvadás, kormányfőváltás, valós személy távozása */
  leaders: number; contests: number; defended: number; splits: number; defections: number; newFactions: number; retirements: number; rises: number; founded: number; merges: number; hogs: number; exits: number;
  events: number; withWhy: number; whyShare: number;
  /** a lezárult pártelnöki megbízatások: szám, átlag (év), megoszlás [<2 év, 2–5, 5–10, 10+] */ tenure: { n: number; mean: number; dist: number[] };
  /** az elnökváltás iránya: mérsékeltebb, élesebb, folytonos */ turn: { mod: number; rad: number; same: number };
  /** pártok, amelyek radikalizmusa a kiinduló értékhez képest legalább 8 ponttal nőtt, illetve csökkent, a fő ok szerint */ rad: { up: number; down: number; upBy: Record<string, number>; downBy: Record<string, number> };
}
/** Összesítés a mérésekhez: a szereplők és a pártokon belüli események száma minden (nem játszott) országban. */
export function eliteStats(w: World): EliteStats {
  const s: Record<string, number> = {}, upBy: Record<string, number> = {}, downBy: Record<string, number> = {}; let countries = 0, persons = 0, real = 0, parties = 0, factions = 0, up = 0, down = 0;
  for (const c of Object.values(w.countries)) { const E = c.elite; if (!E) continue; countries++; for (const k in E.s) s[k] = (s[k] ?? 0) + E.s[k];
    for (const a of Object.values(E.p)) { if (a.role === 'X') continue; persons++; if (a.q) real++; }
    for (const p of c.parties) { const x = p.ideo; if (!x) continue; if (p.leader) parties++; factions += p.fac?.length ?? 0; const d = x.v[D.rad] - x.v0[D.rad]; if (Math.abs(d) < 0.08) continue;
      // a naplózott elmozdulások a fő okuk szerint (Ideo.dr), hozzá a még nem naplózott rész okonként
      const by: Record<string, number> = {}; for (const [k, a] of Object.entries(x.dr ?? {})) by[k] = (by[k] ?? 0) + a[0]; for (const [k, a] of Object.entries(x.cum ?? {})) { const n = DRIVERS[k] ?? k; by[n] = (by[n] ?? 0) + a[D.rad]; }
      const top = Object.entries(by).filter(([, v]) => v * d > 0).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0], name = top ? top[0] : 'nem azonosítható';
      if (d > 0) { up++; upBy[name] = (upBy[name] ?? 0) + 1; } else { down++; downBy[name] = (downBy[name] ?? 0) + 1; } } }
  const g = (k: string): number => s[k] ?? 0, tn = g('tn');
  return { countries, persons, real, fictional: persons - real, parties, factions, leaders: g('leader'), contests: g('contest'), defended: g('challenge'), splits: g('split'), defections: g('defect'), newFactions: g('faction'), retirements: g('retire'), rises: g('rise'), founded: g('founded'), merges: g('merge'), hogs: g('hog'), exits: g('exit'),
    events: g('ev'), withWhy: g('evw'), whyShare: g('ev') ? g('evw') / g('ev') : 1, tenure: { n: tn, mean: tn ? g('tm') / tn / 12 : 0, dist: [g('t0'), g('t1'), g('t2'), g('t3')] }, turn: { mod: g('mod'), rad: g('rad'), same: g('same') }, rad: { up, down, upBy, downBy } };
}
export { INDS };
/** az alkotmányos réteg nézetei: alkotmánytörténet, folyamatban lévő eljárás, a korona elfogadottsága a mozgatóival (constitution.ts) */
export { constitutionOf, crownOf, pendingOf, worldConstitution, CON_KIND } from './constitution.ts';

// ---- a hatalmi kör (court.ts) a felületnek: tömbök súllyal, hűséggel és iránnyal, a vezetés szorítása és összetevői, a társadalmi változás, a folyamatban lévő utódlási válság, krónika ----
export { courtOf as courtView, courtStats, blocName, GRIP as GRIP_LABELS } from './court.ts';
export type { CourtView } from './court.ts';
