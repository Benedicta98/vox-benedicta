/**
 * Választási okmérleg a játszott országban: mi mozgatta a pártok támogatottságát az előző parlamenti választás óta?
 *
 * A választói modell (model.ts) minden lépése és a lépések között történt minden változás után újraszámoljuk a pártok országos arányát, és a
 * változás logaritmusát annak a tagnak írjuk jóvá, amelyik éppen hatott. A heti lépésen belül a kötődést mozgató tagokat egymás után, rögzített
 * sorrendben adjuk hozzá a lépés eleji állapothoz, és mindegyik után mérünk; a körzeti alapot mozgató szabályok (területi átrendeződés, két tábor,
 * megszokás) után a tényleges állapotot mérjük. Két lépés között a kampány, a vezetők és a szervezet vonzereje, az események (a kötődés közvetlen
 * eltolásai) és a pártrendszer változása külön tag. Az arány mindig az összes párt együttes állásából jön, ezért ami minden pártot egyformán ér,
 * az egyik tagban sem jelenik meg; a tagok összege pontosan a tényleges logaritmikus változás (teleszkópos összeg), amelyet a kezdő és a záró
 * érték logaritmikus közepe vált százalékpontra.
 *
 * A kötődés a modellben szivárgó összegző: minden lökés hatása 0,62/év ütemben lecseng. Ha a lökéseket és a lecsengést külön könyvelnénk, a tartósan
 * ható tagok (kopás, saját ügy) és a „visszatérés” évek alatt egymást kioltó, a tényleges változás többszörösére rúgó tételekké nőnének. Ezért a
 * kötődést csoportonként és pártonként összetevőkre bontva követjük (`c`): minden tag a saját lökését és a saját korábbi hatásának lecsengését együtt
 * kapja, vagyis azt mutatja, amennyivel a tag hatása a két választás között ténylegesen változott (a változatlanul ható tag nullát ad). A „visszatérés
 * a megszokott szintre” az előző választás előtti átmeneti kilengések – véletlen hullámok, csoportonkénti ingadozás, események, a kezdőnapi eltérés –
 * lecsengése: ezeket a mérleg a választás napján egy összetevőbe vonja össze. A megszokás szabálya a kötődés egy részét a körzeti alapba írja át;
 * az így keletkező ellentétes előjelű összetevő lecsengése a megszokás tagja (ezen keresztül épül be a tartós előny vagy hátrány a megszokott szintbe).
 *
 * Ez könyvelés: a szimuláció állapotából csak olvas, véletlent nem használ, a kimenetelt nem befolyásolja. A mérleg az `n.ledger` mezőben él
 * (régi mentésben hiányzik: az első heti lépés elindítja, és a következő választás okbontása a követés kezdetétől számol).
 */
import { residualId } from '../world/residual.ts';
import type { ElectionRecord, Ledger, Nation, PartyCauses, PartyId, World } from '../world/types.ts';
import { clamp, dexp, dlog } from '../core/dmath.ts';
import { fmtDate } from '../core/calendar.ts';
import { num } from '../i18n/hungarian.ts';

/** A mérleg tagjai, a tárolás sorrendjében. Az első tíz a kötődést a heti lépésben együtt mozgató tag (put), a többi egy-egy külön mérés. */
export const LEDGER_TERMS = ['perf', 'wear', 'issue', 'pledge', 'ideo', 'comp', 'tilt', 'back', 'habit', 'wave', 'noise', 'turnout', 'region', 'camps', 'event', 'lead', 'camp', 'system'] as const;
export type LedgerTerm = typeof LEDGER_TERMS[number];
const T = Object.fromEntries(LEDGER_TERMS.map((k, i) => [k, i])) as Record<LedgerTerm, number>, NT = LEDGER_TERMS.length, NA = 10;
/** A kötődés összetevői csoportonként és pártonként: az első tizenegy a LEDGER_TERMS azonos sorszámú tagja (a `back` helyén a korábbi kilengések maradéka), a tizenkettedik a lépéseken kívüli eltolásoké (események). */
const NC = 12, C_OLD = 7, C_NOISE = 10, C_EXT = 11;
/** Az összetevők elrendezése a tesztekhez: csoportonként `n` szám, ebből a korábbi kilengések maradéka, az országos hullám, a csoportonkénti ingadozás és a külső eltolások helye. */
export const LEDGER_PARTS = { n: NC, old: C_OLD, wave: 9, noise: C_NOISE, ext: C_EXT } as const;
/** A tagok megnevezése. Ahol a modell több hatást egy tagban kezel, a név ezt kimondja; a véletlen tagok véletlenként szerepelnek. */
export const TERM_LABEL: Record<LedgerTerm, string> = {
  perf: 'a kormány teljesítményének megítélése', wear: 'a kormányzás kopása', issue: 'a pártok saját ügye és hitelessége', pledge: 'a programvállalások vonzereje',
  ideo: 'a pártok irányvonalának vonzereje a közhangulatban', comp: 'a pártverseny egyéb tagjai együtt (a széles tábor megtartása, koalíciós szerep, tiltakozó és taktikai átszavazás)',
  tilt: 'egyenlőtlen versenyfeltételek (a sajtó és az ellenzék mozgástere)', back: 'visszatérés a megszokott szintre (a korábbi kilengések lecsengése)', habit: 'megszokás (a tartós előny vagy hátrány beépülése a megszokott szintbe)',
  wave: 'országos hangulati hullámok (a modell véletlen tagja)', noise: 'csoportonkénti ingadozás (a modell véletlen tagja)', turnout: 'a társadalmi csoportok eltérő részvételi hajlandósága',
  region: 'a területi beágyazottság átrendeződése (nagyrészt véletlen tag)', camps: 'a két nagy tábor közeledése', event: 'események és ügyek együtt (botrányok, törvények, ígéretek, kormányalakítás, pártszakadás)',
  lead: 'a pártvezetők megítélése, a szervezettség és az egység', camp: 'kampány', system: 'a pártrendszer változása (új, megszűnt, egyesült pártok)',
};
/** A párt országos vonzereje (model.ts: partyPull); paraméterként érkezik, hogy a két modul ne hivatkozzon körbe egymásra. */
export type Pull = (n: Nation, id: PartyId) => number;

const zeros = (): number[] => new Array(NT).fill(0), r6 = (x: number): number => Math.round(x * 1e6) / 1e6;
const affOf = (n: Nation, ps: PartyId[]): Float64Array[] => n.groups.map((g) => Float64Array.from(ps, (p) => g.aff[p] ?? 0));
/** A pártok tartós társadalmi bázisa csoportonként (model.ts: setHome); a kötődés összetevői a bázistól mért eltérést bontják fel, mert a lecsengés oda visz vissza. */
const homeOf = (n: Nation, ps: PartyId[]): Float64Array[] => n.groups.map((g) => Float64Array.from(ps, (p) => g.home?.[p] ?? 0));
/**
 * A párt társadalmi bázisának rögzítésekor (régi mentés első lépése, játék közben alakult párt): a már könyvelt összetevők összege eddig a teljes kötődés volt,
 * mostantól a bázistól mért eltérés; a különbséget a korábbi kilengések maradékából vonjuk le, hogy ne eseményként jelenjen meg. Csak könyvelés.
 */
export function ledgerHome(n: Nation, id: PartyId, home: number[]): void {
  const c = n.ledger?.c?.[id]; if (!c || c.length !== n.groups.length * NC) return;
  for (let g = 0; g < n.groups.length; g++) c[g * NC + C_OLD] = r6(c[g * NC + C_OLD] - (home[g] ?? 0));
}
/** exp(körzeti alap + vonzerő + kampány [+ eltolás]) körzetenként, a legnagyobb értékhez igazítva. */
function expU(n: Nation, ps: PartyId[], L: ArrayLike<number>, boost?: Record<string, Record<PartyId, number>> | null, add?: ArrayLike<number>): Float64Array[] {
  const P = ps.length;
  return n.cons.map((c) => { const u = new Float64Array(P), b = boost?.[c.region]; let m = -Infinity; for (let i = 0; i < P; i++) { u[i] = (c.base[ps[i]] ?? -6) + L[i] + (b?.[ps[i]] ?? 0) + (add ? add[i] : 0); if (u[i] > m) m = u[i]; } for (let i = 0; i < P; i++) u[i] = dexp(u[i] - m); return u; });
}
/** A pártok országos listás arányának logaritmusa a megadott állapotból; ugyanaz a képlet, mint a tally() listás számítása (a tesztek összevetik a kettőt). */
function lnShares(n: Nation, EU: Float64Array[], A: Float64Array[], turnout: ArrayLike<number>): Float64Array {
  const P = A[0]?.length ?? 0, G = A.length, EA = A.map((r) => r.map((x) => dexp(x))), nat = new Float64Array(P); let votes = 0;
  for (let ci = 0; ci < n.cons.length; ci++) {
    const c = n.cons[ci], eu = EU[ci];
    for (let g = 0; g < G; g++) { const wg = c.groups[g]; if (!(wg > 0)) continue; const ea = EA[g]; let s = 0; for (let i = 0; i < P; i++) s += eu[i] * ea[i]; const t = wg * clamp(turnout[g], 0.15, 0.95) * c.electors, k = t / s; votes += t; for (let i = 0; i < P; i++) nat[i] += k * eu[i] * ea[i]; }
  }
  for (let i = 0; i < P; i++) nat[i] = dlog(Math.max(1e-12, nat[i] / votes));
  return nat;
}
interface Frame { ps: PartyId[]; ix: Map<PartyId, number>; A: Float64Array[]; L: Float64Array; T: Float64Array; EU: Float64Array[]; cur: Float64Array; camp: Float64Array }
const hasBoost = (n: Nation): boolean => !!n.campaign && Object.values(n.campaign.boost).some((b) => Object.keys(b).length > 0);
function snapshot(K: Ledger, f: Frame): void {
  const s: Record<PartyId, number> = {}, c: Record<PartyId, number> = {}, g: Record<PartyId, number[]> = {}, l: Record<PartyId, number> = {};
  f.ps.forEach((p, i) => { s[p] = f.cur[i]; if (f.camp[i]) c[p] = f.camp[i]; g[p] = f.A.map((r) => r[i]); l[p] = f.L[i]; });
  K.p = { s, c, g, l };
}
/** A kampány szinthatása: a mostani arány logaritmusa mínusz ugyanez kampány nélkül. */
function campLevel(n: Nation, f: Pick<Frame, 'ps' | 'A' | 'L' | 'T' | 'cur'>): Float64Array {
  const P = f.ps.length, out = new Float64Array(P); if (!hasBoost(n)) return out;
  const e = lnShares(n, expU(n, f.ps, f.L), f.A, f.T); for (let i = 0; i < P; i++) out[i] = f.cur[i] - e[i]; return out;
}
/**
 * A mérleg felzárkóztatása a pillanatnyi állapothoz: ami az előző mérés óta a választói modell lépésén kívül történt, az négy tagra bomlik –
 * a kampány szinthatásának változása, a vezetők és a szervezet vonzereje, az események (a csoportok kötődésének közvetlen eltolásai) és minden más
 * (a körzeti alapok és a pártok körének változása: szakadás, egyesülés, új és megszűnt párt). Ha még nincs mérleg, most indul.
 */
function sync(w: World, pull: Pull): Frame {
  const n = w.nation, ps = n.parties.filter((p) => p.active).map((p) => p.id), P = ps.length, ix = new Map(ps.map((p, i) => [p, i]));
  const A = affOf(n, ps), L = Float64Array.from(ps, (p) => pull(n, p)), Tn = Float64Array.from(n.groups, (g) => g.turnout);
  const EU = expU(n, ps, L, n.campaign?.boost), cur = lnShares(n, EU, A, Tn), f: Frame = { ps, ix, A, L, T: Tn, EU, cur, camp: new Float64Array(P) };
  f.camp = campLevel(n, f);
  let K = n.ledger;
  if (!K) { K = n.ledger = { d: w.day, s0: {}, a: {}, c: {}, p: { s: {}, c: {}, g: {}, l: {} } }; ps.forEach((p, i) => { K!.s0[p] = dexp(cur[i]); K!.a[p] = zeros(); }); }
  else {
    const q = K.p; let dl = false, da = false; if (!K.c) K.c = {};
    const L1 = Float64Array.from(ps, (p, i) => { const v = q.l[p] ?? L[i]; if (v !== L[i]) dl = true; return v; });
    const A1 = A.map((r, g) => Float64Array.from(ps, (p, i) => { const v = q.g[p]?.[g] ?? r[i]; if (v !== r[i]) da = true; return v; }));
    const e1 = cur.map((x, i) => x - f.camp[i]), EU1 = dl ? expU(n, ps, L1) : null, e2 = EU1 ? lnShares(n, EU1, A, Tn) : e1, e3 = da ? lnShares(n, EU1 ?? (hasBoost(n) ? expU(n, ps, L) : EU), A1, Tn) : e2;
    ps.forEach((p, i) => {
      const s = q.s[p], a = K!.a[p];
      if (s === undefined || !a) { K!.s0[p] = dexp(cur[i]); (K!.n0 ??= {})[p] = w.day; K!.a[p] = zeros(); delete K!.c[p]; return; } // a ciklus közben megjelent párt
      const c0 = q.c[p] ?? 0; a[T.camp] += f.camp[i] - c0; a[T.lead] += e1[i] - e2[i]; a[T.event] += e2[i] - e3[i]; a[T.system] += e3[i] - (s - c0);
    });
    for (const p of Object.keys(K.a)) if (!ix.has(p)) { delete K.a[p]; delete K.s0[p]; delete K.c[p]; if (K.n0) delete K.n0[p]; }
  }
  snapshot(K, f);
  return f;
}

export interface LedgerStep {
  /** egy csoport–párt pár kötődését ebben a lépésben mozgató lökések a LEDGER_TERMS első tagjainak sorrendjében (perf … tilt, a 9. helyen az országos hullám); `fade`: a lecsengés aránya, ha eltér a lépés közös értékétől */
  put(g: number, id: PartyId, v: number[], fade?: number): void;
  /** a csoportok kötődése és részvétele frissült: a tagok egymás utáni kimérése, a maradék a csoportonkénti véletlen tag */
  aff(): void;
  /** a körzeti alapot mozgató szabály lefutott */
  at(k: 'region' | 'camps' | 'habit'): void;
  /** a megszokás ennyit írt át a párt kötődéséből a körzeti alapjába */
  hab(id: PartyId, v: number): void;
  /** a lépés vége: pillanatkép a következő méréshez */
  end(): void;
}
/**
 * A választói modell egy heti lépésének könyvelése. `back`: a kötődés lecsengésének aránya ebben a lépésben (a modell állandója × dt). Minden tag a saját
 * lökését és a saját összetevőjének lecsengését együtt kapja; a lépések között kívülről eltolt kötődés (események) külön összetevő, a lecsengése az események tagja.
 */
export function ledgerStep(w: World, pull: Pull, back: number): LedgerStep {
  const n = w.nation, born = !n.ledger, f = sync(w, pull), K = n.ledger!, { ps, ix } = f, P = ps.length, G = n.groups.length, A0 = f.A, H = homeOf(n, ps), boost = n.campaign?.boost;
  const M = Array.from({ length: NA }, () => new Float64Array(G * P)), R = new Float64Array(G * P).fill(back), C = new Float64Array(G * P * NC); let cur = f.cur, EU = f.EU, A = A0, Tn = f.T;
  // az összetevők a lépés elején: ami az előző lépés óta kívülről változott, az eseményeké; új mérlegben minden a korábbi kilengések maradéka
  ps.forEach((p, i) => { const c = K.c[p], ok = !!c && c.length === G * NC; for (let g = 0; g < G; g++) { const o = (g * P + i) * NC; let s = 0; if (ok) for (let k = 0; k < NC; k++) { C[o + k] = c[g * NC + k]; s += c[g * NC + k]; } C[o + (born ? C_OLD : C_EXT)] += A0[g][i] - H[g][i] - s; } });
  const add = (k: number, e: Float64Array): void => { for (let i = 0; i < P; i++) K.a[ps[i]][k] += e[i] - cur[i]; cur = e; };
  return {
    put(g, id, v, fade) { const i = ix.get(id); if (i === undefined) return; for (let k = 0; k < v.length && k < NA; k++) M[k][g * P + i] = v[k]; if (fade !== undefined) R[g * P + i] = fade; },
    aff() {
      const E = new Float64Array(G * P), S = A0.map((r) => Float64Array.from(r)), step = (k: number, m: Float64Array): void => { let any = false; for (let j = 0; j < m.length; j++) if (m[j] !== 0) { any = true; S[(j / P) | 0][j % P] += m[j]; } if (any) add(k, lnShares(n, EU, S, Tn)); };
      for (let j = 0; j < G * P; j++) { const o = j * NC, r = R[j]; for (let k = 0; k < NA; k++) { M[k][j] -= r * C[o + k]; C[o + k] += M[k][j]; } E[j] = -r * C[o + C_EXT]; C[o + C_EXT] += E[j]; }
      for (let k = 0; k < NA; k++) step(k, M[k]); step(T.event, E);
      A = affOf(n, ps); add(T.noise, lnShares(n, EU, A, Tn)); // a maradék: a csoportonkénti véletlen tag (és a korábbi ingadozás lecsengése)
      for (let j = 0; j < G * P; j++) { const o = j * NC; let s = 0; for (let k = 0; k < NC; k++) if (k !== C_NOISE) s += C[o + k]; C[o + C_NOISE] = A[(j / P) | 0][j % P] - H[(j / P) | 0][j % P] - s; }
      Tn = Float64Array.from(n.groups, (g) => g.turnout); add(T.turnout, lnShares(n, EU, A, Tn));
    },
    at(k) { EU = expU(n, ps, f.L, boost); A = affOf(n, ps); add(T[k], lnShares(n, EU, A, Tn)); },
    hab(id, v) { const i = ix.get(id); if (i !== undefined) for (let g = 0; g < G; g++) C[(g * P + i) * NC + T.habit] -= v; },
    end() {
      const e: Frame = { ...f, A, T: Tn, EU, cur, camp: f.camp }; e.camp = campLevel(n, e); snapshot(K, e);
      ps.forEach((p, i) => { const c = new Array<number>(G * NC); for (let g = 0; g < G; g++) for (let k = 0; k < NC; k++) c[g * NC + k] = r6(C[(g * P + i) * NC + k]); K.c[p] = c; });
    },
  };
}

const logMean = (a: number, b: number): number => (Math.abs(b - a) < 1e-9 ? a : (b - a) / dlog(b / a));
const r3 = (x: number): number => Math.round(x * 1e3) / 1e3, r5 = (x: number): number => Math.round(x * 1e5) / 1e5;
/** Az előző választás előtti átmeneti kilengések (hullámok, csoportonkénti ingadozás, események) összevonása: a lecsengésük innentől a „visszatérés a megszokott szintre”. */
const fold = (c: number[]): number[] => { const o = c.slice(); for (let j = 0; j + NC <= o.length; j += NC) { o[j + C_OLD] = r6(o[j + C_OLD] + o[j + T.wave] + o[j + C_NOISE] + o[j + C_EXT]); o[j + T.wave] = o[j + C_NOISE] = o[j + C_EXT] = 0; } return o; };
/**
 * A parlamenti választás napján, a kampány lezárása előtt: a mérleg lezárása és a választás okbontása minden induló pártra (rec.causes), majd új
 * mérleg indítása. `national`: a leadott szavazatok országos listás aránya a választási modellből (castVotes); `so`: a félidős eltolás, ha volt.
 * A választás napi tagok: a félidős kiegyensúlyozó szavazás, a választásnapi ingadozás és részvétel (véletlen tag), végül a levélszavazatok és a kerekítés.
 */
export function ledgerElection(w: World, rec: ElectionRecord, national: Record<PartyId, number>, pull: Pull, so?: { party: PartyId; shift: number } | null): void {
  const n = w.nation, f = sync(w, pull), K = n.ledger!, { ps, ix } = f, P = ps.length, g = n.government, out: Record<PartyId, PartyCauses> = {};
  let mid: Float64Array | null = null; if (so && ix.has(so.party)) { const add = new Float64Array(P); add[ix.get(so.party)!] = so.shift; mid = lnShares(n, expU(n, ps, f.L, n.campaign?.boost, add), f.A, f.T); }
  ps.forEach((p, i) => {
    const r = rec.list[p], acc = K.a[p]; if (!(r > 0) || !acc || !(national[p] > 0)) return;
    const a = K.s0[p], b = dexp(f.cur[i]), lm = logMean(a, b), lr = logMean(b, r), m = mid ? mid[i] - f.cur[i] : 0, v = dlog(national[p]) - f.cur[i] - m, x = dlog(r) - dlog(national[p]);
    out[p] = { a: r5(a), b: r5(b), r, t: acc.map((q) => r3(100 * lm * q)), e: [r3(100 * lr * m), r3(100 * lr * v), r3(100 * lr * x)] }; if (K.n0?.[p]) out[p].n0 = K.n0[p];
  });
  const lead = g?.parties[0];
  rec.causes = { from: K.d, sat: Math.round(n.satisfaction), yrs: g ? Math.round(((w.day - (n.effect.leadSince ?? g.since)) / 365) * 10) / 10 : 0, p: out }; if (K.el) rec.causes.el = 1; if (lead && out[lead]) rec.causes.lead = lead;
  n.ledger = { d: w.day, el: 1, s0: Object.fromEntries(ps.map((p, i) => [p, dexp(f.cur[i])])), a: Object.fromEntries(ps.map((p) => [p, zeros()])), c: Object.fromEntries(ps.filter((p) => K.c[p]).map((p) => [p, fold(K.c[p])])), p: K.p };
}

export interface CauseLine { key: LedgerTerm | 'midterm' | 'day' | 'postal' | 'rest'; label: string; pts: number }
export interface ElectionCauses {
  party: PartyId; short: string; /** a kormányt vezető párt-e */ lead: boolean; /** a mérleg kezdőnapja; `el`: az előző parlamenti választás napja-e */ from: number; el: boolean; /** a ciklus közben alakult párt első mérésének napja */ since?: number;
  /** támogatottság a mérleg kezdetén és a választás előtt, a listás eredmény */ a: number; b: number; r: number;
  /** a modell tagjai százalékpontban, nagyság szerint; összegük b − a */ terms: CauseLine[]; /** a választás napi tagok; összegük r − b */ day: CauseLine[];
}
/**
 * Egy parlamenti választás okbontása egy pártra (alapesetben a legutóbbi választás és a kormányt vezető párt): a választási éjszaka képernyői
 * és a krónika is ebből dolgozik. Null, ha a választáshoz nem készült okbontás (régi mentés, dokumentált választás) vagy a párt nem indult.
 */
export function electionCauses(w: World, e: ElectionRecord | undefined = w.nation.elections.filter((x) => x.kind === 'parliament' && x.causes).at(-1), party?: PartyId): ElectionCauses | null {
  const C = e?.causes, id = party ?? C?.lead, x = C && id ? C.p[id] : undefined; if (!e || !C || !id || !x) return null;
  const lead = id === C.lead, lab = (k: LedgerTerm): string => (k === 'perf' ? `${TERM_LABEL.perf} (elégedettség: ${C.sat}/100)` : k === 'wear' && C.yrs >= 1 ? `${TERM_LABEL.wear} (a kormányt vezető párt ${Math.round(C.yrs)} éve van hatalmon${C.el && C.yrs <= (e.day - C.from) / 365 + 0.5 ? '; a tagban az előző kormánypárt kopásának lecsengése is benne van' : ''})` : k === 'camp' && C.el ? 'kampány (az előző választás kampányához mérve)' : TERM_LABEL[k]);
  const terms = LEDGER_TERMS.map((k, i) => ({ key: k, label: lab(k), pts: x.t[i] ?? 0 })).filter((q) => q.pts !== 0).sort((p, q) => Math.abs(q.pts) - Math.abs(p.pts));
  const day: CauseLine[] = [{ key: 'midterm' as const, label: e.second?.why ?? 'félidős kiegyensúlyozó szavazás', pts: x.e[0] }, { key: 'day' as const, label: 'választásnapi ingadozás és részvétel (a modell véletlen tagja)', pts: x.e[1] }, { key: 'postal' as const, label: w.nation.id === 'HUN' ? 'levélszavazatok és kerekítés' : 'kerekítés', pts: x.e[2] }].filter((q) => q.pts !== 0);
  const out: ElectionCauses = { party: id, short: e.names[id]?.[0] ?? w.nation.parties.find((p) => p.id === id)?.short ?? id, lead, from: C.from, el: !!C.el, a: x.a, b: x.b, r: x.r, terms, day }; if (x.n0) out.since = x.n0;
  return out;
}
/** tizedre kerekítés előjelhelyesen (a negatív és a pozitív érték ugyanúgy kerekedik): a megjelenített szám és az összegzéshez használt szám mindig ugyanaz */
const t1 = (x: number): number => Math.sign(x) * Math.round(Math.abs(x) * 10 + 1e-9) / 10;
const pc = (x: number): string => num(100 * x, 1), pts = (x: number): string => { const v = t1(x); return `${v === 0 ? '±' : v > 0 ? '+' : '−'}${num(Math.abs(v), 1)} pont`; };
/** Tizedre kerekített sorok, amelyek összege a kerekített végösszeget adja: a legalább `min` pontos tagok külön sorok (nagyság szerint, legfeljebb `max`), a többi és a kerekítés egy közös sorba kerül. */
function lines(l: CauseLine[], total: number, min = 0.5, max = 12): string[] {
  const big = l.filter((q) => Math.abs(q.pts) >= min).slice(0, max), rest = t1(t1(total) - big.reduce((s, q) => s + t1(q.pts), 0));
  return [...big.map((q) => `${q.label}: ${pts(q.pts)}`), ...(rest !== 0 ? [`kisebb tagok és kerekítés együtt: ${pts(rest)}`] : [])];
}
/**
 * A parlamenti választás okai szövegesen, a krónika sorához: az első elem a kormányt vezető párt támogatottsága az előző választás előtt és e választás
 * előtt, utána a modell tagjai nagyság szerint (összegük a tényleges változás), a választás napi tagok és a listás eredmény; ha a legtöbb szavazatot más
 * párt kapta, annak a legnagyobb tényezői is. A külföldi megfelelője: electionWhy (src/world/diplomacy.ts).
 */
export function electionWhyHome(w: World, e: ElectionRecord): string[] {
  const C = e.causes; if (!C) return [];
  const top = Object.entries(e.list).filter(([p]) => !residualId(w.nation.parties, p) && C.p[p]).sort((a, b) => b[1] - a[1])[0]?.[0], x = electionCauses(w, e, C.lead ?? top); if (!x) return [];
  const start = x.since ? `az első mérésekor (${fmtDate(x.since, 'hu', true)}; a párt a ciklus közben alakult)` : x.el ? `az előző választás előtt (${fmtDate(x.from, 'hu', true)})` : x.from === e.day ? 'a mérleg indulásakor (a választás napján)' : x.from - w.start <= 14 ? 'a szimuláció kezdetén' : `a követés kezdetén (${fmtDate(x.from, 'hu', true)})`;
  const out = [`${x.short} (${x.lead ? 'a kormányt vezető párt' : 'a legtöbb szavazatot szerző párt'}) támogatottsága ${start} ${pc(x.a)}%, e választás előtt ${pc(x.b)}%: ${pts(100 * (x.b - x.a))}`];
  const l = lines(x.terms, 100 * (x.b - x.a)); out.push(...(l.length ? l : ['a ciklus alatt érdemi elmozdulás nem volt']));
  const d = lines(x.day, 100 * (x.r - x.b), 0.05); out.push(`a választás napján: ${d.length ? d.join('; ') + '; ' : ''}listás eredmény ${pc(x.r)}%`);
  if (top && top !== x.party) { const y = electionCauses(w, e, top); if (y) out.push(`a legtöbb szavazatot szerző ${y.short} támogatottsága ${pc(y.a)}% → ${pc(y.b)}% (${pts(100 * (y.b - y.a))}); a legnagyobb tényezők: ${y.terms.slice(0, 3).map((q) => `${q.label} ${pts(q.pts)}`).join(', ') || 'nincs érdemi elmozdulás'}`); }
  return out;
}
/** Ellenőrzéshez: a mérleg szerinti pillanatnyi arányok (a tesztek az `n.support` értékeivel vetik össze). */
export function ledgerShares(w: World, pull: Pull): Record<PartyId, number> {
  const nn = w.nation, ps = nn.parties.filter((p) => p.active).map((p) => p.id), L = Float64Array.from(ps, (p) => pull(nn, p)), e = lnShares(nn, expU(nn, ps, L, nn.campaign?.boost), affOf(nn, ps), Float64Array.from(nn.groups, (g) => g.turnout));
  return Object.fromEntries(ps.map((p, i) => [p, dexp(e[i])]));
}
