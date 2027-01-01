/**
 * A kitalált település környezete: az élő szimulációból (`envLive`) és az előtörténethez a dokumentált adatokból (`envDoc`) ugyanazt az `Env` alakot állítja elő (terv: D 5, 7.6, 8).
 *
 * Alapelvek:
 *  - Mindkét függvény tiszta: állapotot nem ír, nem sorsol.
 *  - Adatállapot (`EnvVal.k`): `doc` = az adatcsomag dokumentált évi értéke, vagy két dokumentált érték közti egyenes; `est` = modellbecslés vagy továbbvitt érték; `sim` = szimulált. A becslést a `ficLog` jelöli a szövegben.
 *  - A politikai csatornák a felépítés végén tárolt `S.base` értékekhez képesti változások: a dokumentált kiinduló szint önmagában semmit nem okoz.
 *  - A települési szavazás élő környezetben a híd dolga (fiction-bridge.ts), ezért az `envLive` bemenetként kapja.
 *  - Az éves táblák gyorsítótára az adatcsomag tiszta függvénye.
 */
import type { PartyId, World } from '../world/types.ts';
import { dayOf, ymd } from '../core/calendar.ts';
import { dlog, sigmoid } from '../core/dmath.ts';
import { inShutdown } from './congress.ts';
import { countyCols, leanCountyStatus, leanLogit, leanYears, placeCol, projCol, projYears, seriesYears, stSeriesAt, type SeriesKey } from './data.ts';
import { T, compEff, ageOf, trait, type Env, type EnvVal, type FicState, type TownOffice, type TownVote } from './fiction-types.ts';
import type { LifeIn } from './fiction-life.ts';
import { CITY_DIMS, preempted } from './local.ts';
import { electionDay } from './rules.ts';
import { DOMAINS, type Domain, type UsState } from './types.ts';
import { clamp, softmax, usOf } from './util.ts';
import { lean } from './voters.ts';

// ---------------------------------------------------------------- állandók (modellfeltevés)
/** Országos gazdaság, ha a világnak nincs amerikai országsora (azonos a states.ts semleges értékével), és a lakhatási mutató közepe. */
const NAT = { growth: 0.02, unemp: 0.042, housing: 0.5 };
/** A lakhatási mutató (0…1, magasabb = jobb helyzet) egységnyi romlásának hatása a lakásárak célszintjére, log (modellfeltevés, nincs dokumentált mérce). */
const HOU_K = 0.3;
/** Munkanélküliség becslése a foglalkoztatásból: a szokásos szint, az elmaradás szorzója, a trend évei és legkevesebb adata, a határok (modellfeltevés; D 5). */
const DU = { mid: 0.045, k: 0.6, years: 10, least: 5, lo: 0.03, hi: 0.12 };
/** Növekedés, ha egyetlen dokumentált év sincs (modellfeltevés). */
const NO_G = 0.02;
/** Előtörténeti szavazás: a hivatalban lét és a felkészültség súlya (a race.ts polgármesteri és `Q_GEN` értékéhez igazítva), a független jelölt hátránya pártok mellett (modellfeltevés). */
const DV = { inc: 0.2, q: 0.55, q0: 0.53, ind: -3 };
/** Részvétel az előtörténetben: pártonkívüli, pártjelöltes és előválasztás a kisvárosok 14–20, illetve 23–33 %-os mért sávjából (D 6.6); az országos választással egy napon tartott szavazásé (modellfeltevés). */
const DT = { free: 0.17, part: 0.28, prim: 0.2, mid: 0.42, pres: 0.55 };

// ---------------------------------------------------------------- csatornák
/** A tárolt alapértékek sorrendje az `S.base` tömbben. */
export const CHANNELS = ['taxF', 'taxS', 'eduF', 'eduS', 'labF', 'welF', 'jusS', 'cor', 'hou'] as const;
const dom = (d: Domain): number => DOMAINS.indexOf(d), TAX = dom('tax'), EDU = dom('edu'), LAB = dom('labor'), WEL = dom('welfare'), JUS = dom('justice'), CAP = CITY_DIMS.indexOf('tax');
const hostSt = (S: FicState): number => countyCols().st[S.o.host];
const val = (v: number, k: EnvVal['k']): EnvVal => ({ v, k });

/** A csatornák mai nyers értéke a `CHANNELS` sorrendjében. A felépítés ezt tárolja utolsó lépésként: `S.base = envBase(w, S)`. */
export function envBase(w: World, S: FicState): number[] {
  const us = usOf(w), F = us.fed.pol, u = us.st[hostSt(S)], P = u.pol; return [F[TAX], P[TAX], F[EDU], P[EDU], F[LAB], F[WEL], P[JUS], u.bud.tax[2], w.countries.USA?.eco.housing ?? NAT.housing];
}

// ---------------------------------------------------------------- élő környezet
/** Az országos népesség évi növekedése az adott évben a hivatalos népesség-előreszámításból (az első és az utolsó évnél a legközelebbi). */
function natPop(y: number): number { let v = NAT_POP.get(y); if (v === undefined) NAT_POP.set(y, (v = popGrowth(y))); return v; }
const NAT_POP = new Map<number, number>();
function popGrowth(y: number): number { const { y0, n } = projYears(), i = clamp(y - y0, 1, n - 1), P = projCol('pop'); return P[i] / P[i - 1] - 1; }
/**
 * Az élő szimuláció környezete a mai napra; minden értéke `sim`. `vote`: a települési szavazás (a híd `townVote` függvényére épül).
 * Üres `S.base` (a felépítés vége előtt): a csatornák változása 0.
 */
export function envLive(w: World, S: FicState, vote: Env['vote']): Env {
  const us = usOf(w), st = hostSt(S), u = us.st[st], y = ymd(w.day).y, e = w.countries.USA?.eco, now = envBase(w, S), d = (i: number): number => now[i] - (S.base[i] ?? now[i]), sim = (v: number): EnvVal => val(v, 'sim');
  const g = (e?.growth ?? NAT.growth) + u.eco.g, un = (e?.unemp ?? NAT.unemp) + u.eco.u; let margin: EnvVal | undefined;
  return {
    y, g: sim(g), u: sim(un), hou: sim(0 - HOU_K * d(8)), rinc: sim(g - natPop(y) - u.eco.mig / 1000),
    taxF: d(0), taxS: d(1), eduF: d(2), eduS: d(3), labF: d(4), welF: d(5), jusS: d(6), cor: d(7), aid: (us.x?.local?.a[st] ?? 0) / 100,
    late: u.bud.late === 1, capped: preempted(us, st).includes(CAP), shut: inShutdown(us), mig: u.eco.mig, top: [us.env.top[0], us.env.top[1]], vote,
    get margin() { if (!margin) { const m = clamp(lean(w, 'cty:' + S.o.host), -0.999, 0.999); margin = sim(dlog((1 + m) / (1 - m))); } return margin; }, // az egyetlen drága tag, és csak az indulási döntés olvassa: az első olvasáskor számolódik ki (a hívó a lépés elején olvassa, fiction.ts: ctxSeek); a többi mező a hívás pillanatának értéke
  };
}
/** A lakók havi lépésének bemenetei a világból: más települések munkanélkülisége és a hatályos adó-, oktatás- és munkaügyi politika (`LifeIn.u`, `LifeIn.pol`). */
export function lifeLive(w: World, S: FicState): Required<Pick<LifeIn, 'u' | 'pol'>> {
  const us = usOf(w), at = placeCol('st'), n = w.countries.USA?.eco.unemp ?? NAT.unemp, here = hostSt(S), F = us.fed.pol, P = us.st[here].pol;
  return { u: (l) => n + (us.st[l < 0 ? here : at[l]]?.eco.u ?? 0), pol: [(F[TAX] + P[TAX]) / 2, (F[EDU] + P[EDU]) / 2, F[LAB]] };
}

// ---------------------------------------------------------------- dokumentált környezet
/** Egy tagállam évi értékei; `*k`: dokumentált-e. */
interface Year { g: number; gk: boolean; u: number; r: number; rk: boolean; m: number }
const TABLE = new Map<number, Year>();
const doc = (k: SeriesKey, st: number, y: number): number => { const { y0, n } = seriesYears(); if (y < y0 || y > y0 + n - 1) return NaN; const v = stSeriesAt(k, st, y); return v > 0 ? v : NaN; };
const rate = (k: SeriesKey, st: number, y: number): number => doc(k, st, y) / doc(k, st, y - 1) - 1;
/** Az évre dokumentált érték; hiányában a legközelebbi korábbi, annak hiányában a legközelebbi későbbi dokumentált év értéke, `false` jelöléssel. */
function carry(f: (y: number) => number, y: number, none: number): [number, boolean] {
  const { y0, n } = seriesYears(), v = f(y); if (Number.isFinite(v)) return [v, true];
  for (let q = Math.min(y, y0 + n) - 1; q >= y0; q--) { const x = f(q); if (Number.isFinite(x)) return [x, false]; } for (let q = Math.max(y, y0 - 1) + 1; q < y0 + n; q++) { const x = f(q); if (Number.isFinite(x)) return [x, false]; } return [none, false];
}
/** Foglalkoztatás szintje; az utolsó dokumentált év után az utolsó évi növekedéssel folytatva. */
function jobs(st: number, y: number): number { const { y0, n } = seriesYears(); let q = y; while (q >= y0 && !Number.isFinite(doc('jobs', st, q))) q--; if (q < y0) return NaN; let v = doc('jobs', st, q); if (q < y) { const g = carry((x) => rate('jobs', st, x), y0 + n, 0)[0]; for (; q < y; q++) v *= 1 + g; } return v; }
/** Munkanélküliség becslése: a foglalkoztatás eltérése a tíz előző év logaritmusára illesztett egyenestől. */
function unempOf(st: number, y: number): number {
  let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0; for (let i = -DU.years; i < 0; i++) { const v = jobs(st, y + i); if (!Number.isFinite(v)) continue; const q = dlog(v); n++; sx += i; sy += q; sxx += i * i; sxy += i * q; }
  const v = jobs(st, y), b = (n * sxy - sx * sy) / (n * sxx - sx * sx); return n < DU.least || !Number.isFinite(v) ? DU.mid : clamp(DU.mid - DU.k * (dlog(v) - (sy - b * sx) / n), DU.lo, DU.hi);
}
function yearOf(st: number, y: number): Year {
  const key = 100 * y + st; let o = TABLE.get(key); if (o) return o;
  const [g, gk] = carry((q) => rate('rgdp', st, q), y, NO_G), [r, rk] = carry((q) => ((1 + rate('pci', st, q)) * (1 + rate('rgdp', st, q))) / (1 + rate('gdp', st, q)) - 1, y, 0), [m] = carry((q) => rate('pop', st, q), y, 0);
  TABLE.set(key, (o = { g, gk, u: unempOf(st, y), r, rk, m })); return o;
}
/** Az évközépi értékek közti egyenes a napra. Csak az az év számít, amelynek súlya van. */
function between(st: number, day: number): { a: Year; b: Year; k: number } {
  let y = ymd(day).y; if (day < dayOf(y, 7, 1)) y--; const d = dayOf(y, 7, 1), k = (day - d) / (dayOf(y + 1, 7, 1) - d), a = yearOf(st, y); return { a, b: k > 0 ? yearOf(st, y + 1) : a, k };
}
const uAt = (st: number, day: number): number => { const { a, b, k } = between(st, day); return a.u + k * (b.u - a.u); };

const LEANS = new Map<number, { d: number; v: number; k: boolean }[]>();
/** A megye pártállása (log-esély) az elnökválasztások napjain. */
function leans(host: number): { d: number; v: number; k: boolean }[] {
  let o = LEANS.get(host); if (o) return o; o = []; for (const y of leanYears()) { const v = leanLogit('cty', y)[host]; if (Number.isFinite(v)) o.push({ d: electionDay(y), v, k: leanCountyStatus(host, y) === 'doc' }); } LEANS.set(host, o); return o;
}
/** A megye pártállása egy napon: két elnökválasztás között log-esélyben egyenes, az utolsó után (és az első előtt) állandó; dokumentált csak magán a választás napján. */
function marginAt(host: number, day: number): EnvVal {
  const L = leans(host); if (!L.length) return val(0, 'est'); const i = L.findIndex((x) => x.d >= day); if (i < 0) return val(L[L.length - 1].v, 'est'); if (L[i].d === day) return val(L[i].v, L[i].k ? 'doc' : 'est'); if (i === 0) return val(L[0].v, 'est');
  const a = L[i - 1], b = L[i]; return val(a.v + ((b.v - a.v) * (day - a.d)) / (b.d - a.d), 'est');
}
/**
 * Előtörténeti szavazás: ugyanazok a jelölti tagok (a település tagjai a `TownVote.v` mezőben, a felkészültség és a hivatalban lét), pártjelöltes tisztségnél a megye pártállásával; softmax.
 * Azonos párt jelöltjei a pártjuk alapszintjén osztoznak. A jelölt irányának illeszkedése és a kampány csak az élő modellben szerepel.
 */
function voteDoc(us: UsState, S: FicState, margin: number): Env['vote'] {
  return (_of: TownOffice, c: TownVote[], key: string, day: number) => {
    const prim = key.includes('/p:'), part = !prim && c.some((x) => x.pa !== ''), t = ymd(day), nat = !prim && t.y % 2 === 0 && day === electionDay(t.y), p = sigmoid(margin), n = (pa: PartyId | ''): number => c.reduce((s, x) => s + (x.pa === pa ? 1 : 0), 0);
    const u = c.map((x) => {
      const r = S.r[x.id]; let q = 0.5; if (r) q = (trait(us, r, T.cha) + compEff(trait(us, r, T.com), ageOf(r, day)) + trait(us, r, T.neg) + trait(us, r, T.lea)) / 4;
      const base = !part ? 0 : x.pa === S.z.top[0] ? dlog(p) - dlog(n(x.pa)) : x.pa === S.z.top[1] ? dlog(1 - p) - dlog(n(x.pa)) : DV.ind; return x.v + base + DV.q * (q - DV.q0) + (x.inc ? DV.inc : 0);
    });
    return { s: softmax(u), to: prim ? DT.prim : nat ? (t.y % 4 === 0 ? DT.pres : DT.mid) : part ? DT.part : DT.free };
  };
}
/**
 * Az előtörténet környezete egy napra, az adatcsomag dokumentált tagállami soraiból és megyei választási eredményeiből. A 2026-os év az utolsó dokumentált évi növekedést viszi tovább (`est`).
 * Nincs dokumentált évi mutató a politikai csatornákra, a támogatásra és az országos lakásárakra: ezek változása 0. A pártpár a nyitó állapoté; a dokumentált pártállás a pár első tagja felé pozitív
 * (a motor kezdőállapotában ez az a párt, amelynek szavazatarányát a csomag tárolja).
 */
export function envDoc(us: UsState, S: FicState, day: number): Env {
  const st = hostSt(S), { a, b, k } = between(st, day), mix = (x: number, z: number): number => x + k * (z - x), of = (x: boolean, z: boolean): EnvVal['k'] => (x && z ? 'doc' : 'est'), u = mix(a.u, b.u), margin = marginAt(S.o.host, day), t = ymd(day);
  return {
    y: t.y, g: val(mix(a.g, b.g), of(a.gk, b.gk)), u: val(u, 'est'), hou: val(0, 'est'), rinc: val(mix(a.r, b.r), of(a.rk, b.rk)),
    taxF: 0, taxS: 0, eduF: 0, eduS: 0, labF: 0, welF: 0, jusS: 0, cor: 0, aid: 0, late: false, capped: false, shut: false, mig: 1000 * mix(a.m, b.m), margin, top: [S.z.top[0], S.z.top[1]], vote: voteDoc(us, S, margin.v),
  };
}
/** Más települések munkanélkülisége az előtörténet egy napján (`LifeIn.u`): a tagállamuk becsült értéke. */
export function lifeDoc(S: FicState, day: number): Required<Pick<LifeIn, 'u'>> { const at = placeCol('st'), here = hostSt(S); return { u: (l) => uAt(l < 0 ? here : at[l], day) }; }
