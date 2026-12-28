/**
 * Visszamérés: egy korábbi választás körzeti mintájából és a vizsgált választás tényleges országos listás eredményéből
 * számolt körzeti eredmény és mandátumszám összevetése a hivatalos végeredménnyel; ebből becsüljük a körzeti eltérés szórását.
 * Csak azonos választókerületi beosztású választások vethetők össze (2014 → 2018, 2018 → 2022); a 2026-os beosztás eltér.
 */
import { central, prepare, simulate, spread, type Central, type Kind, type McResult, type Prep } from './model.ts';
import { electionOf, homeParty, partyLists, regionOf } from './data.ts';
import { winnersOf } from './seats.ts';
import { labelOf } from './names.ts';
import type { Alliance, Scenario, Swing, Uncertainty } from './types.ts';

export interface BacktestSpec { id: string; label: string; base: number; target: number; /** a célválasztás listája → a kiinduló választás listái, amelyek körzeti mintáját örökli */ map: Record<string, string[]>; alliances?: Alliance[]; /** részt vesz-e a körzeti eltérés becslésében */ calib: boolean; notes: string[] }
const M18: Record<string, string[]> = { FIDESZ: ['FIDESZ'], JOBBIK: ['JOBBIK'], MSZP: ['KOZOS14'], LMP: ['LMP'], DK: ['KOZOS14'], MOMENTUM: [], MKKP: [], EGYUTT: ['KOZOS14'] };
const M22: Record<string, string[]> = { FIDESZ: ['FIDESZ'], EGYSEG: ['JOBBIK', 'MSZP', 'DK', 'LMP', 'MOMENTUM'], MH: [], MKKP: ['MKKP'], MEMO: [] };
const N18 = ['A 2014-es közös lista (MSZP–Együtt–DK–PM–MLP) 2018-ra három listára vált szét (MSZP–Párbeszéd, DK, Együtt): mindhárom a közös lista körzeti mintáját örökli, arányos ingával.', 'A Momentum és az MKKP 2014-ben nem állított listát: körzeti mintájuk nincs, minden körzetben az országos arányukkal számolunk.'];
export const BACKTESTS: BacktestSpec[] = [
  { id: '2018a', label: '2014 → 2018, a jelöltállítási megállapodások ismerete nélkül', base: 2014, target: 2018, map: M18, calib: false, notes: [...N18, 'Minden lista minden körzetben saját jelölttel indul. Ez 2018-ban nem így történt, ezért ez a változat azt mutatja, mennyit ront, ha a jelöltállítás szerkezete nem ismert.'] },
  { id: '2018b', label: '2014 → 2018, az MSZP–Párbeszéd és a DK közös jelöltjeivel', base: 2014, target: 2018, map: M18, alliances: [{ members: ['MSZP', 'DK'], transfer: 1 }], calib: true, notes: [...N18, 'A hivatalos adat szerint 2018-ban az MSZP–Párbeszéd és a DK jelöltje egyetlen körzetben sem indult egymás ellen: a két listát közös jelöltet állító egységként kezeljük. Feltevés: a két lista szavazói teljes arányban a közös jelöltre szavaznak (átszavazás: 100 százalék).'] },
  { id: '2022', label: '2018 → 2022', base: 2018, target: 2022, map: M22, calib: true, notes: ['A 2022-es közös lista (DK–Jobbik–Momentum–MSZP–LMP–Párbeszéd) hat pártja 2018-ban öt listán indult (Jobbik, MSZP–Párbeszéd, DK, LMP, Momentum): a közös lista ezek együttes körzeti mintáját örökli.', 'Az Együtt 2018-as listáját nem soroltuk a közös lista forrásai közé: a párt a 2022-es lista hivatalos nevében nem szerepel.', 'A Mi Hazánk és a MEMO 2018-ban nem állított listát: körzeti mintájuk nincs, minden körzetben az országos arányukkal számolunk.'] },
];
/** Amiért a 2026-os választás nem mérhető vissza. */
export const NO_BACKTEST_2026 = 'A 2026-os választás más választókerületi beosztással zajlott, mint a 2022-es (a hivatalos adat szerint Budapesten 18 helyett 16, Pest vármegyében 12 helyett 14 körzet volt), ezért a 2022-es körzeti eredmények nem feleltethetők meg a 2026-os körzeteknek. Ehhez szavazóköri szintű átszámítás kellene, amely ebben a változatban nincs meg: a 2022 → 2026 visszamérés hiányzik.';

/** A célválasztás tényleges országos eredményéből felépített forgatókönyv (arányok, levélszavazatok, nemzetiségi listák, szavazatszám). */
export function actualScenario(sp: BacktestSpec, swing: Record<string, Swing> = {}): Scenario {
  const b = electionOf(sp.base), t = electionOf(sp.target), hp = homeParty(t), lists = partyLists(t), inc = new Set(Object.keys(sp.map)), sum = (a: number[]): number => a.reduce((x, y) => x + y, 0);
  return { name: sp.label, base: sp.base, alliances: sp.alliances, turnout: sum(t.cons.map((c) => c.valid)) / sum(b.cons.map((c) => c.valid)), homeVotes: hp, otherMail: sum(lists.filter((l) => !inc.has(l.id)).map((l) => l.mail)), minority: Object.fromEntries(t.lists.filter((l) => l.minority).map((l) => [l.id, l.votes])),
    parties: Object.entries(sp.map).map(([id, from]) => { const l = lists.find((x) => x.id === id); if (!l) throw new Error(`A(z) ${sp.target}. évi adatban nincs „${id}” lista.`); return { id, name: labelOf(id, l.name, sp.target), share: l.home / hp, from, parties: l.parties ?? 1, mail: l.mail, swing: swing[id] }; }) };
}

export interface BacktestRow { id: string; name: string; members: string[]; smc: number; list: number; total: number; oSmc: number; oList: number; oTotal: number; /** hány körzetben volt ténylegesen jelöltje */ n: number; /** a jelölt arányának hibája ezekben a körzetekben, százalékpontban */ rmse: number; bias: number }
export interface BacktestMiss { con: string; name: string; predicted: string; actual: string; /** a számolt és a tényleges előny (az érvényes szavazatok arányában) */ margin: number; actualMargin: number }
export interface SwingRow { id: string; name: string; kind: Kind; /** a körzeti listás arány hibája (százalékpont) az alkalmazott, az egyenletes és az arányos ingával */ used: number; uniform: number | null; proportional: number | null }
export interface Resid { con: number; reg: string; z: number }
export interface BacktestResult { spec: BacktestSpec; prep: Prep; central: Central; rows: BacktestRow[]; /** nemzetiségi kedvezményes mandátum: számolt és hivatalos */ nat: number; oNat: number; /** a modellben nem szereplő egyéni győztesek (például független jelölt) hivatalos mandátumai */ outside: number; hits: number; cons: number; misses: BacktestMiss[]; seatError: number; swing: SwingRow[]; resid: Resid[]; skipped: number }

const rms = (a: number[]): number => (a.length ? Math.sqrt(a.reduce((x, y) => x + y * y, 0) / a.length) : 0);
/** A párt körzeti listás arányának hibája (százalékpont) a célválasztás körzeti listás eredményéhez képest. */
function listError(sp: BacktestSpec, id: string, swing?: Swing): number {
  const P = prepare(actualScenario(sp, swing ? { [id]: swing } : {})), c = central(P), t = electionOf(sp.target), i = P.ids.indexOf(id);
  return rms(t.cons.map((k, ci) => 100 * ((k.list![id] ?? 0) / Object.values(k.list!).reduce((a, b) => a + b, 0) - c.partyShares[ci * P.K + i])));
}
/** Egy visszamérés lefuttatása. */
export function backtest(sp: BacktestSpec): BacktestResult {
  const P = prepare(actualScenario(sp)), cen = central(P), t = electionOf(sp.target), E = P.ent.length, win = winnersOf(t), entOf = (org: string): number => P.ent.findIndex((e) => e.members.some((i) => P.ids[i] === org));
  const act = (ci: number, e: number): number => P.ent[e].members.reduce((a, i) => a + (t.cons[ci].smc[P.ids[i]] ?? 0), 0) / t.cons[ci].valid, o = t.official, sumOf = (r: Record<string, number>, e: number): number => P.ent[e].members.reduce((a, i) => a + (r[P.ids[i]] ?? 0), 0);
  const rows: BacktestRow[] = P.ent.map((e, ei) => { const d: number[] = []; t.cons.forEach((_, ci) => { const a = act(ci, ei); if (a > 0) d.push(100 * (a - cen.shares[ci * E + ei])); }); return { id: e.id, name: e.name, members: e.members.map((i) => P.ids[i]), smc: cen.smc[ei], list: cen.total[ei] - cen.smc[ei], total: cen.total[ei], oSmc: sumOf(o.smc, ei), oList: sumOf(o.list, ei), oTotal: sumOf(o.total, ei), n: d.length, rmse: rms(d), bias: d.length ? d.reduce((a, b) => a + b, 0) / d.length : 0 }; });
  const misses: BacktestMiss[] = [], resid: Resid[] = []; let hits = 0, skipped = 0;
  t.cons.forEach((k, ci) => {
    const a = entOf(win[ci]), p = cen.win[ci], v = Object.values(k.smc).sort((x, y) => y - x), am = (v[0] - (v[1] ?? 0)) / k.valid;
    if (a === p) hits++; else misses.push({ con: k.id, name: k.name, predicted: P.ent[p].name, actual: a >= 0 ? P.ent[a].name : labelOf(win[ci], t.orgs[win[ci]], sp.target), margin: cen.margin[ci], actualMargin: am });
    // a két legerősebb számolt jelölt közötti különbség hibája, szabványosítva
    let A = 0, B = -1; for (let e = 1; e < E; e++) if (cen.shares[ci * E + e] > cen.shares[ci * E + A]) A = e; for (let e = 0; e < E; e++) if (e !== A && (B < 0 || cen.shares[ci * E + e] > cen.shares[ci * E + B])) B = e;
    if (B < 0) return; const pa = cen.shares[ci * E + A], pb = cen.shares[ci * E + B], aa = act(ci, A), ab = act(ci, B); if (!(aa > 0 && ab > 0)) { skipped++; return; }
    resid.push({ con: ci, reg: regionOf(k.id), z: (aa - ab - (pa - pb)) / Math.sqrt(spread(pa) ** 2 + spread(pb) ** 2) });
  });
  const inside = rows.reduce((a, r) => a + r.oTotal, 0), swing: SwingRow[] = P.scn.parties.map((p, i) => ({ id: p.id, name: p.name, kind: P.kind[i], used: listError(sp, p.id), uniform: P.kind[i] === 'flat' ? null : listError(sp, p.id, 'uniform'), proportional: P.kind[i] === 'flat' ? null : listError(sp, p.id, 'proportional') }));
  const oNat = Object.entries(o.list).reduce((a, [k, v]) => a + (k.startsWith('N:') ? v : 0), 0);
  return { spec: sp, prep: P, central: cen, rows, nat: cen.nat, oNat, outside: 199 - inside - oNat, hits, cons: t.cons.length, misses, seatError: rows.reduce((a, r) => a + Math.abs(r.total - r.oTotal), 0), swing, resid, skipped };
}

export interface Calibration { g: number; r: number; l: number; /** a becsléshez használt körzetek száma és a visszamérések */ n: number; tests: { id: string; label: string; n: number; mean: number; r: number; l: number }[] }
/**
 * A körzeti eltérés három összetevőjének becslése a visszamérések szabványosított maradékaiból: az átlag (országos összetevő),
 * a megyék közötti és a megyén belüli szórás (egyszempontos véletlenhatás-modell, momentumbecslés). Kevés választásból készül,
 * ezért maga is bizonytalan: az országos összetevő visszamérésenként egyetlen számon alapul.
 */
export function calibrate(results: BacktestResult[]): Calibration {
  const tests = results.map((b) => { const N = b.resid.length, mean = b.resid.reduce((a, x) => a + x.z, 0) / N, by = new Map<string, number[]>(); for (const x of b.resid) by.set(x.reg, [...(by.get(x.reg) ?? []), x.z - mean]);
    let ssw = 0, ssb = 0, n2 = 0; for (const a of by.values()) { const m = a.reduce((x, y) => x + y, 0) / a.length; ssb += a.length * m * m; n2 += a.length * a.length; for (const x of a) ssw += (x - m) ** 2; }
    const k = by.size, msw = ssw / (N - k), msb = ssb / (k - 1), n0 = (N - n2 / N) / (k - 1); return { id: b.spec.id, label: b.spec.label, n: N, mean, r: Math.sqrt(Math.max(0, (msb - msw) / n0)), l: Math.sqrt(msw) }; });
  const q = (f: (t: (typeof tests)[number]) => number): number => Math.sqrt(tests.reduce((a, t) => a + f(t) ** 2, 0) / tests.length);
  return { g: q((t) => t.mean), r: q((t) => t.r), l: q((t) => t.l), n: tests.reduce((a, t) => a + t.n, 0), tests };
}
let memo: { results: BacktestResult[]; cal: Calibration } | null = null;
/** Az összes visszamérés és a belőlük becsült körzeti eltérés (egyszer számolja ki). */
export function backtests(): { results: BacktestResult[]; cal: Calibration } { if (!memo) { const results = BACKTESTS.map(backtest); memo = { results, cal: calibrate(results.filter((r) => r.spec.calib)) }; } return memo; }

export interface Coverage { id: string; label: string; /** a kalibrációhoz használt visszamérések */ from: string[]; rows: { name: string; official: number; lo: number; median: number; hi: number; inside: boolean }[]; /** a győzelmi valószínűségek megbízhatósága sávonként: hány körzet, mekkora átlagos valószínűség, hányban nyert valóban az esélyes */ bins: { lo: number; hi: number; n: number; mean: number; won: number }[]; brier: number }
/**
 * A bizonytalansági sáv ellenőrzése: a visszamérés tényleges országos arányaival (országos hiba nélkül) futtatott Monte Carlo
 * 5–95 százalékos sávjába esik-e a hivatalos mandátumszám, és a körzeti győzelmi valószínűségek megfelelnek-e a tényleges gyakoriságnak.
 */
export function coverage(b: BacktestResult, cal: Calibration, from: string[], sims = 2000): Coverage {
  const u: Uncertainty = { sims, seed: 'visszameres:' + b.spec.id, pollSd: 0, nEff: 0, g: cal.g, r: cal.r, l: cal.l }, mc: McResult = simulate(b.prep, u), t = electionOf(b.spec.target), win = winnersOf(t), edges = [0.5, 0.7, 0.9, 1.0000001];
  const bins = edges.slice(0, -1).map((lo, i) => ({ lo, hi: Math.min(1, edges[i + 1]), n: 0, mean: 0, won: 0 })); let brier = 0;
  mc.cons.forEach((c, ci) => { const a = b.prep.ent.findIndex((e) => e.members.some((i) => b.prep.ids[i] === win[ci])), ok = a === c.lead ? 1 : 0, p = c.pLead; brier += (p - ok) ** 2; const bin = bins.find((x, i) => p >= x.lo && p < edges[i + 1]) ?? bins[0]; bin.n++; bin.mean += p; bin.won += ok; });
  for (const x of bins) if (x.n) x.mean /= x.n;
  return { id: b.spec.id, label: b.spec.label, from, bins, brier: brier / mc.cons.length, rows: mc.entities.map((e, i) => ({ name: e.name, official: b.rows[i].oTotal, lo: e.seats.lo, median: e.seats.median, hi: e.seats.hi, inside: b.rows[i].oTotal >= e.seats.lo && b.rows[i].oTotal <= e.seats.hi })) };
}
