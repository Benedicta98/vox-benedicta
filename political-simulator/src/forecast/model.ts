/**
 * Az elemző üzemmód magja. Bemenet: egy kiinduló választás hivatalos adata és országos listás arányok (feltevés vagy
 * kutatási átlag); kimenet: körzeti eredmény az ingamodellel, mandátumok a valódi szabály szerint, és Monte Carlo az
 * országos és a körzeti bizonytalansággal. Tiszta függvények: ugyanaz a mag ugyanazt az eredményt adja.
 * A modell és minden feltevés leírása: docs/ELEMZO_UZEMMOD.md. Ez statisztikai modell, nem előrejelzés.
 */
import { hungarian } from '../institutions/electoral.ts';
import { Rng } from '../core/rng.ts';
import { electionOf, hasConList, homeParty, partyLists, regionOf } from './data.ts';
import type { Election, Scenario, Uncertainty } from './types.ts';

export const SEATS = 199, MAJORITY = 100, TWO_THIRDS = 133;
/** flat: új párt, minden körzetben az országos arány; uniform: egyenletes inga; proportional: arányos inga */
export type Kind = 'flat' | 'uniform' | 'proportional';
/** Az egyéni körzetben jelöltet állító egység: egy párt vagy közös jelöltet állító pártok. */
export interface Entity { id: string; name: string; members: number[]; transfer: number }
export interface Prep {
  scn: Scenario; base: Election; K: number; C: number; ids: string[];
  /** országos arányok, az utolsó elem a fel nem sorolt listák együtt („egyéb”) */
  T: number[];
  /** a minta forráslistáinak országos aránya a kiinduló választáson */
  B: number[]; kind: Kind[];
  /** körzeti minta: a források aránya a körzetben (C×K) */
  b: Float64Array;
  /** a minta forrása: körzeti listás szavazat, vagy ennek híján az egyéni jelöltek szavazata */
  pattern: 'list' | 'smc';
  /** egyéni minta esetén: hány körzetben nem volt a párt forrásának jelöltje (ott a minta 0) */
  missing: number[];
  reg: Int16Array; regs: string[];
  /** érvényes egyéni szavazatok körzetenként, és a belföldi pártlistás szavazatok száma */
  V: Float64Array; H: number; mail: number[]; mailOther: number; minority: { id: string; votes: number }[]; ent: Entity[];
}

/** A forgatókönyv előkészítése: minta, inga típusa, szavazatszámok. Hibát dob, ha a bemenet ellentmondásos. */
export function prepare(scn: Scenario): Prep {
  const base = electionOf(scn.base), K = scn.parties.length, C = base.cons.length, lists = partyLists(base), hp = homeParty(base), byList = hasConList(base), turn = scn.turnout ?? 1, ms = scn.mailScale ?? 1;
  if (!K) throw new Error('Legalább egy pártot meg kell adni.');
  const ids = scn.parties.map((p) => p.id); if (new Set(ids).size !== K) throw new Error('Két párt azonosítója megegyezik.');
  const nat = new Map(lists.map((l) => [l.id, l.home / hp])), used = new Map<string, number[]>();
  scn.parties.forEach((p, i) => { if (!(p.share >= 0 && p.share <= 1)) throw new Error(`${p.name}: az országos arány 0 és 100 százalék közötti szám legyen.`); for (const q of p.from) { if (!nat.has(q)) throw new Error(`${p.name}: a kiinduló választáson nincs „${q}” azonosítójú lista.`); used.set(q, [...(used.get(q) ?? []), i]); } });
  const sum = scn.parties.reduce((a, p) => a + p.share, 0); if (sum > 1 + 1e-9) throw new Error('A megadott országos arányok összege meghaladja a 100 százalékot.');
  if (!(turn > 0) || !(ms >= 0)) throw new Error('A részvételi és a levélszavazati szorzó pozitív szám legyen.');
  const T = [...scn.parties.map((p) => p.share), Math.max(0, 1 - sum)], B = scn.parties.map((p) => p.from.reduce((a, q) => a + nat.get(q)!, 0));
  const kind: Kind[] = scn.parties.map((p, i) => { if (!p.from.length || B[i] <= 0) return 'flat'; if (p.swing === 'uniform' || p.swing === 'proportional') return p.swing; const k = p.share / B[i]; return p.from.some((q) => used.get(q)!.length > 1) || B[i] < 0.1 || k < 0.5 || k > 2 ? 'proportional' : 'uniform'; });
  const b = new Float64Array(C * K), missing = new Array<number>(K).fill(0), regs: string[] = [], reg = new Int16Array(C), V = new Float64Array(C);
  base.cons.forEach((c, ci) => {
    const den = byList ? Object.values(c.list!).reduce((a, x) => a + x, 0) : c.valid, r = regionOf(c.id); let ri = regs.indexOf(r); if (ri < 0) ri = regs.push(r) - 1; reg[ci] = ri; V[ci] = c.valid * turn;
    scn.parties.forEach((p, pi) => { let s = 0; for (const q of p.from) s += ((byList ? c.list![q] : c.smc[q]) ?? 0) / den; if (!byList && p.from.length && s === 0) missing[pi]++; b[ci * K + pi] = s; });
  });
  const mailOf = (q: string): number => lists.find((l) => l.id === q)!.mail, mail = scn.parties.map((p) => p.mail ?? ms * p.from.reduce((a, q) => { const u = used.get(q)!, t = u.reduce((x, j) => x + scn.parties[j].share, 0); return a + mailOf(q) * (u.length > 1 ? (t > 0 ? p.share / t : 1 / u.length) : 1); }, 0));
  const mailOther = scn.otherMail ?? ms * lists.reduce((a, l) => a + (used.has(l.id) ? 0 : l.mail), 0);
  const minority = scn.minority ? Object.entries(scn.minority).map(([id, votes]) => ({ id, votes })) : base.lists.filter((l) => l.minority).map((l) => ({ id: l.id, votes: l.votes }));
  // egyéni egységek: a szövetség tagjai egy közös jelöltet állítanak
  const ent: Entity[] = [], inAl = new Map<number, number>();
  (scn.alliances ?? []).forEach((a, ai) => { if (a.members.length < 2 || !(a.transfer >= 0 && a.transfer <= 1)) throw new Error('A közös jelöltállításhoz legalább két párt és 0–100 százalék közötti átszavazási arány kell.'); for (const m of a.members) { const i = ids.indexOf(m); if (i < 0) throw new Error(`A közös jelöltállításban ismeretlen párt szerepel: ${m}.`); if (inAl.has(i)) throw new Error(`${scn.parties[i].name} két közös jelöltállításban is szerepel.`); inAl.set(i, ai); } });
  const made = new Map<number, Entity>(); scn.parties.forEach((p, i) => { const ai = inAl.get(i); if (ai === undefined) { ent.push({ id: p.id, name: p.name, members: [i], transfer: 1 }); return; } let e = made.get(ai); if (!e) { e = { id: '', name: '', members: [], transfer: scn.alliances![ai].transfer }; made.set(ai, e); ent.push(e); } e.members.push(i); e.id = e.members.map((j) => ids[j]).join('+'); e.name = e.members.map((j) => scn.parties[j].name).join(' + '); });
  return { scn, base, K, C, ids, T, B, kind, b, pattern: byList ? 'list' : 'smc', missing, reg, regs, V, H: scn.homeVotes ?? hp * turn, mail, mailOther, minority, ent };
}

/** Egy futás munkaterülete (a Monte Carlo újrahasznosítja). */
export interface Work { smc: Int16Array; list: Int16Array; total: Int16Array; nat: number; win: Int16Array; margin: Float64Array; frag: Float64Array; qual: Uint8Array; s: Float64Array; x: Float64Array; ev: Float64Array; sh: Float64Array | null; ps: Float64Array | null }
export const work = (P: Prep, shares = false): Work => ({ smc: new Int16Array(P.ent.length), list: new Int16Array(P.K), total: new Int16Array(P.ent.length), nat: 0, win: new Int16Array(P.C), margin: new Float64Array(P.C), frag: new Float64Array(P.K), qual: new Uint8Array(P.K), s: new Float64Array(P.K), x: new Float64Array(P.ent.length), ev: new Float64Array(P.ent.length), sh: shares ? new Float64Array(P.C * P.ent.length) : null, ps: shares ? new Float64Array(P.C * P.K) : null });
/** A körzeti eltérés szabványosítása: egy egységnyi eltérés egy 50 százalékos jelöltnél egy teljes arány (1,0), kisebb jelöltnél arányosan kevesebb. */
export const spread = (x: number): number => { const q = x < 0.02 ? 0.02 : x > 0.98 ? 0.98 : x; return 2 * Math.sqrt(q * (1 - q)); };

/**
 * Egy választás kiszámítása: `T` az országos arányok (K+1 elem), `z` a körzeti eltérések szabványosított egységben (C×E, vagy null).
 * Körzetenként: minta + inga → a párt aránya; a jelölt aránya a jelöltet állító pártok arányának összege (szorozva az
 * átszavazási aránnyal), erre rakódik a körzeti eltérés; a fel nem sorolt jelöltek („egyéb”) nem nyerhetnek.
 * Töredékszavazat: a vesztes szavazatai, a győztesnél a második helyezett + 1 fölötti rész. Listás mandátum: `hungarian`.
 */
export function evaluate(P: Prep, T: ArrayLike<number>, z: Float64Array | null, W: Work): void {
  const { K, C, b, B, kind, ent, V, ids } = P, E = ent.length, s = W.s, x = W.x, ev = W.ev; W.smc.fill(0); W.frag.fill(0);
  for (let c = 0; c < C; c++) {
    let sum = 0;
    for (let p = 0; p < K; p++) { const k = kind[p], bb = b[c * K + p]; let v = k === 'flat' ? T[p] : k === 'uniform' ? bb + T[p] - B[p] : (bb * T[p]) / B[p]; if (v < 0) v = 0; s[p] = v; sum += v; }
    if (sum > 1) for (let p = 0; p < K; p++) s[p] /= sum; if (W.ps) for (let p = 0; p < K; p++) W.ps[c * K + p] = s[p];
    sum = 0; for (let e = 0; e < E; e++) { const m = ent[e].members; let v = 0; for (let i = 0; i < m.length; i++) v += s[m[i]]; v *= ent[e].transfer; if (z) { v += spread(v) * z[c * E + e]; if (v < 0) v = 0; } x[e] = v; sum += v; }
    if (sum > 1) for (let e = 0; e < E; e++) x[e] /= sum; if (W.sh) for (let e = 0; e < E; e++) W.sh[c * E + e] = x[e];
    let w = 0, v1 = -1, v2 = 0;
    for (let e = 0; e < E; e++) { const v = Math.round(x[e] * V[c]); ev[e] = v; if (v > v1) { v2 = v1 < 0 ? 0 : v1; v1 = v; w = e; } else if (v > v2) v2 = v; }
    W.win[c] = w; W.smc[w]++; W.margin[c] = (v1 - v2) / V[c];
    for (let e = 0; e < E; e++) { const f = e === w ? Math.max(0, v1 - v2 - 1) : ev[e], m = ent[e].members; if (m.length === 1) W.frag[m[0]] += f; else { let t = 0; for (let i = 0; i < m.length; i++) t += T[m[i]]; for (let i = 0; i < m.length; i++) W.frag[m[i]] += t > 0 ? (f * T[m[i]]) / t : f / m.length; } }
  }
  const lists: { id: string; votes: number; parties?: number; threshold?: number; minority?: boolean }[] = [], fr: Record<string, number> = {};
  for (let p = 0; p < K; p++) { lists.push({ id: ids[p], votes: Math.round(T[p] * P.H + P.mail[p]), parties: P.scn.parties[p].parties }); fr[ids[p]] = Math.round(W.frag[p]); }
  lists.push({ id: '~egyeb', votes: Math.round(T[K] * P.H + P.mailOther), threshold: 2 }); P.minority.forEach((m, i) => lists.push({ id: '~n' + i, votes: m.votes, minority: true }));
  const h = hungarian({ lists, constituencies: [], fragments: fr }); let nat = 0; for (let i = 0; i < P.minority.length; i++) nat += h.list['~n' + i] ?? 0; W.nat = nat;
  for (let p = 0; p < K; p++) { W.list[p] = h.list[ids[p]] ?? 0; W.qual[p] = 0; } for (const q of h.qualified) { const i = ids.indexOf(q); if (i >= 0) W.qual[i] = 1; }
  for (let e = 0; e < E; e++) { let t = W.smc[e]; for (const i of ent[e].members) t += W.list[i]; W.total[e] = t; }
}

export interface Central { smc: number[]; list: number[]; total: number[]; nat: number; win: number[]; margin: number[]; qualified: boolean[]; /** a jelöltek körzeti aránya (C×E) */ shares: Float64Array; /** a pártok körzeti aránya az ingamodell szerint (C×K) */ partyShares: Float64Array }
/** A modell középértéke: zaj nélküli futás a megadott országos arányokkal. */
export function central(P: Prep): Central { const W = work(P, true); evaluate(P, P.T, null, W); return { smc: [...W.smc], list: [...W.list], total: [...W.total], nat: W.nat, win: [...W.win], margin: [...W.margin], qualified: [...W.qual].map((x) => !!x), shares: W.sh!, partyShares: W.ps! }; }

export interface Dist { mean: number; median: number; lo: number; hi: number; /** hány futásban lett pontosan ennyi (az index a darabszám) */ hist: number[] }
export interface EntityResult { id: string; name: string; members: string[]; seats: Dist; smc: Dist; list: Dist; pMajority: number; pTwoThirds: number; pLargest: number }
export interface PartyResult { id: string; name: string; /** az országos arány 5–95 százalékos tartománya a futásokban */ share: { lo: number; hi: number }; pQualified: number; list: Dist }
export interface ConResult { id: string; name: string; seat: string; /** győzelmi valószínűség egyéni egységenként */ win: number[]; lead: number; pLead: number; /** a középérték győztese és előnye (az érvényes szavazatok arányában) */ central: number; margin: number }
export interface McResult { sims: number; seed: string; central: Central; entities: EntityResult[]; parties: PartyResult[]; nat: Dist; cons: ConResult[]; /** a legszorosabb körzetek sorszáma, a legbizonytalanabbal kezdve */ close: number[] }

/** Egész értékű minta eloszlása: átlag, medián, 5. és 95. percentilis, gyakoriságok. */
export function dist(a: Int16Array): Dist { const s = Int16Array.from(a).sort(), n = s.length, hist: number[] = []; let sum = 0; for (const x of s) { sum += x; hist[x] = (hist[x] ?? 0) + 1; } for (let i = 0; i < hist.length; i++) hist[i] ??= 0; return { mean: sum / n, median: s[Math.floor(0.5 * (n - 1))], lo: s[Math.floor(0.05 * (n - 1))], hi: s[Math.ceil(0.95 * (n - 1))], hist }; }

/**
 * Monte Carlo. Futásonként: (a) országos hiba pártonként, szórása pollSd·2·√(T(1−T)) és a kutatási átlag mintavételi hibája,
 * majd újraosztás 100 százalékra (ettől a pártok hibái negatívan korrelálnak); (b) a jelöltek arányának körzeti eltérése három
 * összetevővel: egységenként országos (g), egység×megye (r), egység×körzet (l), szabványosított egységben (lásd `spread`).
 */
export function simulate(P: Prep, u: Uncertainty): McResult {
  const { K, C, T } = P, E = P.ent.length, n = Math.max(1, Math.floor(u.sims)), rng = new Rng('elemzo:' + u.seed), W = work(P), cen = central(P), R = P.regs.length;
  const sd = T.map((t) => Math.sqrt(u.pollSd * u.pollSd * 4 * t * (1 - t) + (u.nEff > 0 ? (t * (1 - t)) / u.nEff : 0)));
  const mk = (k: number): Int16Array[] => Array.from({ length: k }, () => new Int16Array(n)), seats = mk(E), smc = mk(E), listE = mk(E), listP = mk(K), natS = new Int16Array(n), shr = Array.from({ length: K }, () => new Float64Array(n));
  const wins = new Float64Array(C * E), maj = new Float64Array(E), two = new Float64Array(E), big = new Float64Array(E), qual = new Float64Array(K), t = new Float64Array(K + 1), z = new Float64Array(C * E), G = new Float64Array(E), Rg = new Float64Array(R * E);
  for (let i = 0; i < n; i++) {
    let sum = 0; for (let p = 0; p <= K; p++) { const x = Math.max(0, T[p] + (sd[p] > 0 ? rng.n(0, sd[p]) : 0)); t[p] = x; sum += x; } for (let p = 0; p <= K; p++) t[p] /= sum;
    for (let e = 0; e < E; e++) G[e] = u.g > 0 ? rng.n(0, u.g) : 0; for (let j = 0; j < R * E; j++) Rg[j] = u.r > 0 ? rng.n(0, u.r) : 0;
    for (let c = 0; c < C; c++) for (let e = 0; e < E; e++) z[c * E + e] = G[e] + Rg[P.reg[c] * E + e] + (u.l > 0 ? rng.n(0, u.l) : 0);
    evaluate(P, t, z, W); natS[i] = W.nat; let top = -1, ties = 0;
    for (let e = 0; e < E; e++) { const v = W.total[e]; seats[e][i] = v; smc[e][i] = W.smc[e]; listE[e][i] = v - W.smc[e]; if (v >= MAJORITY) maj[e]++; if (v >= TWO_THIRDS) two[e]++; if (v > top) { top = v; ties = 1; } else if (v === top) ties++; }
    for (let e = 0; e < E; e++) if (W.total[e] === top) big[e] += 1 / ties;
    for (let p = 0; p < K; p++) { listP[p][i] = W.list[p]; qual[p] += W.qual[p]; shr[p][i] = t[p]; } for (let c = 0; c < C; c++) wins[c * E + W.win[c]]++;
  }
  const q = (a: Float64Array, k: number): number => Float64Array.from(a).sort()[Math.round(k * (n - 1))];
  const cons: ConResult[] = P.base.cons.map((c, ci) => { const w = Array.from({ length: E }, (_, e) => wins[ci * E + e] / n); let lead = 0; for (let e = 1; e < E; e++) if (w[e] > w[lead]) lead = e; return { id: c.id, name: c.name, seat: c.seat, win: w, lead, pLead: w[lead], central: cen.win[ci], margin: cen.margin[ci] }; });
  return { sims: n, seed: u.seed, central: cen,
    entities: P.ent.map((e, i) => ({ id: e.id, name: e.name, members: e.members.map((j) => P.ids[j]), seats: dist(seats[i]), smc: dist(smc[i]), list: dist(listE[i]), pMajority: maj[i] / n, pTwoThirds: two[i] / n, pLargest: big[i] / n })),
    parties: P.scn.parties.map((p, i) => ({ id: p.id, name: p.name, share: { lo: q(shr[i], 0.05), hi: q(shr[i], 0.95) }, pQualified: qual[i] / n, list: dist(listP[i]) })),
    nat: dist(natS), cons, close: cons.map((_, i) => i).sort((a, b) => cons[a].pLead - cons[b].pLead || Math.abs(cons[a].margin) - Math.abs(cons[b].margin)) };
}
