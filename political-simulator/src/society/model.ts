/**
 * Társadalmi és szavazói modell. Hat összevont, kitalált társadalmi csoport él minden választókerületben;
 * egyéneket nem modellezünk és valós személyek profilozása nem történik.
 *
 *   U(g, c, p) = alap(c, p) + kötődés(g, p) + kampány(régió, p) + vezető(p)
 *   arány(c, p) = Σ_g súly(c, g) · részvétel(g) · softmax_p U
 *
 * A csoportok elvárása alkalmazkodik: a tartós javulást megszokják, a romlást megjegyzik. Emiatt nincs
 * örökké működő optimális politika.
 */
import type { Constituency, Country, GroupId, IssueId, Nation, PartyId, World } from '../world/types.ts';
import { fitShift, voterShift } from '../polity/ideology.ts';
import { approach, clamp, clamp01, dexp, dlog, dtanh } from '../core/dmath.ts';
import { shockSum } from '../economy/model.ts';
import { channel } from '../gov/effects.ts';
import { POLICIES } from '../gov/policies.ts';
import type { Rng } from '../core/rng.ts';
import { fluidity } from '../world/data.ts';
import { ledgerHome, ledgerStep } from './ledger.ts';

export const GROUP_IDS: GroupId[] = ['young', 'families', 'workers', 'graduates', 'rural', 'elderly'];
export const ISSUE_IDS: IssueId[] = ['living', 'jobs', 'health', 'education', 'housing', 'safety', 'integrity', 'pensions', 'energy', 'europe', 'family', 'rural', 'taxes'];
/** Alap-fontosság csoportonként (Σ ≈ 1); a média és a teljesítmény mozdítja el. */
export const BASE_SALIENCE: Record<GroupId, Record<IssueId, number>> = {
  young: { living: .15, jobs: .11, health: .05, education: .13, housing: .19, safety: .03, integrity: .09, pensions: .01, energy: .11, europe: .08, family: .02, rural: .01, taxes: .02 },
  families: { living: .20, jobs: .08, health: .10, education: .15, housing: .11, safety: .05, integrity: .05, pensions: .01, energy: .04, europe: .03, family: .13, rural: .01, taxes: .04 },
  workers: { living: .25, jobs: .18, health: .11, education: .04, housing: .09, safety: .08, integrity: .05, pensions: .04, energy: .04, europe: .02, family: .03, rural: .02, taxes: .05 },
  graduates: { living: .10, jobs: .07, health: .10, education: .14, housing: .08, safety: .03, integrity: .18, pensions: .01, energy: .09, europe: .11, family: .03, rural: .01, taxes: .05 },
  rural: { living: .22, jobs: .12, health: .12, education: .04, housing: .03, safety: .09, integrity: .04, pensions: .06, energy: .06, europe: .02, family: .03, rural: .15, taxes: .02 },
  elderly: { living: .19, jobs: .01, health: .25, education: .02, housing: .01, safety: .11, integrity: .05, pensions: .24, energy: .06, europe: .02, family: .01, rural: .02, taxes: .01 },
};
export const BASE_TURNOUT: Record<GroupId, number> = { young: -0.25, families: 0.05, workers: -0.12, graduates: 0.28, rural: -0.05, elderly: 0.12 };

/** A választási rendszer többségi elemének súlya 0–1: ennyire éri meg a választóknak az esélyes jelöltre összpontosítani. */
export const majoritarian = (n: Nation): number => { const k = n.electoral.kind; return k === 'fptp' || k === 'tworound' || k === 'irv' ? 1 : k === 'hu' || k === 'hu89' || k === 'parallel' ? 0.6 : 0; };
export const activeParties = (n: Nation): PartyId[] => n.parties.filter((p) => p.active).map((p) => p.id);

/** Teljesítménymutatók 0–1 között, a gazdaság és a politika állapotából. */
export function performance(c: Country, n: Nation): Record<IssueId, number> {
  const e = c.eco, ch = (k: Parameters<typeof channel>[1]) => channel(n, k), S = (k: Parameters<typeof shockSum>[1]) => shockSum(c, k);
  const wageG = e.wage / (n.effect.wage12 || e.wage) - 1;
  let burden = 0; for (const p of POLICIES) if (p.fx.burden) burden += p.fx.burden * (n.effect['p:' + p.id] ?? 0);
  return {
    living: clamp01(0.52 + 3.4 * wageG - 2.1 * Math.max(0, e.infl - 0.03) - 0.008 * (e.living - 100) + 2.2 * (e.growth - 0.018)),
    jobs: clamp01(0.60 - 4.2 * (e.unemp - 0.045) + 1.3 * (e.growth - 0.015)),
    health: clamp01(e.health - 0.18 + S('health')),
    education: clamp01(e.human - 0.05 + S('human')),
    housing: clamp01(e.housing + S('housing')),
    safety: clamp01(0.58 + ch('safety') + S('safety') - 0.9 * Math.max(0, e.unemp - 0.07)),
    integrity: clamp01(e.trust - 0.04 + S('trust')),
    pensions: clamp01(0.5 + ch('pension') + 1.6 * wageG - 1.6 * Math.max(0, e.infl - 0.04)),
    energy: clamp01(0.55 - 0.45 * (e.energy.cost - 1) + 0.25 * (e.energy.clean - 0.5) + S('env')),
    europe: clamp01(0.5 + 0.004 * (n.effect.euRel ?? 0) + 0.25 * ch('eu')),
    family: clamp01(0.5 + 0.5 * ch('family') + 0.8 * wageG),
    rural: clamp01(0.45 + 0.55 * ch('rural') + 0.15 * (e.infra - 0.6)),
    taxes: clamp01(0.52 - 0.55 * burden),
  };
}

const NG = GROUP_IDS.length;
export interface Tally { cons: Float64Array[]; turnout: Float64Array; national: Record<PartyId, number>; votes: number; electors: number }

/** A párt országos vonzereje a vezetőből, a szervezettségből és az egységből. */
export function partyPull(n: Nation, id: PartyId, near = Math.sqrt(n.effect.loose ?? 1)): number { const pt = n.parties.find((x) => x.id === id)!, ld = n.actors[pt.leader]; return ld ? near * (0.0068 * (ld.approval - 50) + 0.22 * (pt.org - 0.5) + 0.12 * (pt.cohesion - 0.6)) : 0; }

/** Szavazatarányok körzetenként. `mode`: 'list' listás, 'smc' egyéni szavazat (taktikai szavazással). */
export function tally(n: Nation, parties: PartyId[], mode: 'list' | 'smc', extra?: Record<string, Record<PartyId, number>>, turnoutShift = 0): Tally {
  const P = parties.length, cons: Float64Array[] = [], turnout = new Float64Array(n.cons.length);
  // csoport × párt kötődések előre
  const G = n.groups.map((g) => { const a = new Float64Array(P); for (let i = 0; i < P; i++) a[i] = g.aff[parties[i]] ?? 0; return a; });
  const L = new Float64Array(P), nearL = Math.sqrt(n.effect.loose ?? 1);
  for (let i = 0; i < P; i++) L[i] = partyPull(n, parties[i], nearL);
  const nat = new Float64Array(P); let votes = 0, electors = 0;
  const u = new Float64Array(P), e = new Float64Array(P);
  for (let ci = 0; ci < n.cons.length; ci++) {
    const c = n.cons[ci], out = new Float64Array(P), boost = extra?.[c.region];
    for (let i = 0; i < P; i++) u[i] = (c.base[parties[i]] ?? -6) + L[i] + (boost?.[parties[i]] ?? 0) + (mode === 'smc' && c.mp?.party === parties[i] ? 0.03 : 0);
    let tot = 0;
    for (let g = 0; g < NG; g++) {
      const wg = c.groups[g]; if (wg <= 0) continue;
      let m = -Infinity; for (let i = 0; i < P; i++) { e[i] = u[i] + G[g][i]; if (e[i] > m) m = e[i]; }
      let s = 0; for (let i = 0; i < P; i++) { e[i] = dexp(e[i] - m); s += e[i]; }
      const t = wg * clamp(n.groups[g].turnout + turnoutShift, 0.15, 0.95);
      tot += t; for (let i = 0; i < P; i++) out[i] += (t * e[i]) / s;
    }
    for (let i = 0; i < P; i++) out[i] /= tot;
    if (mode === 'smc') { // esélytelen jelöltek szavazóinak egy része átszavaz
      let s = 0; let top = 0; for (let i = 0; i < P; i++) if (out[i] > top) top = out[i];
      for (let i = 0; i < P; i++) { out[i] *= 0.72 + 0.28 * clamp01(out[i] / (0.55 * top)); s += out[i]; }
      for (let i = 0; i < P; i++) out[i] /= s;
    }
    turnout[ci] = tot; const v = tot * c.electors; votes += v; electors += c.electors;
    for (let i = 0; i < P; i++) nat[i] += out[i] * v;
    cons.push(out);
  }
  const national: Record<PartyId, number> = {}; for (let i = 0; i < P; i++) national[parties[i]] = nat[i] / votes;
  return { cons, turnout, national, votes, electors };
}

/**
 * A pártok körzeti listás arányának területi szórása logit-skálán (a választók számával súlyozva; csak azokban a körzetekben, ahol a párt indul) és az országos arányuk.
 * Mérce: a hivatalos magyar körzeti listás eredményekben (2014, 2018, 2022; data/hu/ogy-*.json, 14 párt–év) ez a szórás 0,23–0,51, a párt méretével csökken
 * (nagyjából 0,40 − 0,25 × országos arány).
 */
export function geoSpread(n: Nation, ids: PartyId[]): { sd: number[]; nat: number[] } {
  const T = tally(n, ids, 'list'), sd: number[] = [], nat: number[] = [], L = new Float64Array(n.cons.length);
  ids.forEach((p, i) => {
    let m = 0, e = 0, v = 0;
    n.cons.forEach((c, ci) => { if ((c.base[p] ?? -6) <= -9) { L[ci] = NaN; return; } const q = clamp(T.cons[ci][i], 1e-5, 1 - 1e-5); L[ci] = dlog(q / (1 - q)); m += L[ci] * c.electors; e += c.electors; });
    if (e > 0) { m /= e; n.cons.forEach((c, ci) => { if (L[ci] === L[ci]) v += (L[ci] - m) ** 2 * c.electors; }); }
    sd.push(e > 0 ? Math.sqrt(v / e) : 0); nat.push(T.national[p] ?? 0);
  });
  return { sd, nat };
}
/** A területi szórás függése a párt méretétől (a fenti mérce 0,31-hez viszonyítva): a kis pártok támogatottsága egyenetlenebb, a nagyoké egyenletesebb. */
export const geoSize = (share: number): number => 1.29 - 0.81 * clamp01(share);
/** A területi szórás legkisebb országos szintje (a 2026-os magyar kezdőállapot mért értéke); régi mentésben, ahol a kezdőnapi szint már nem állapítható meg, ez a kiindulás. */
export const GEO_MIN = 0.28;
/** Ilyen ütemben (évente) igazodik a párt területi mintázatának erőssége az ország szintjéhez: nagyjából egy választási ciklus alatt. */
export const GEO_RATE = 0.35;

/** Az alapszintek illesztése, hogy a modell a dokumentált eredményt adja vissza (iteratív arányos illesztés). */
export function calibrate(n: Nation, target: Record<PartyId, number>, perCons?: Record<string, Record<PartyId, number>>): void {
  const ps = activeParties(n);
  for (let it = 0; it < 40; it++) {
    const t = tally(n, ps, 'list'); let err = 0;
    n.cons.forEach((c, ci) => {
      const tc = perCons?.[c.id];
      ps.forEach((p, i) => {
        const goal = tc ? tc[p] : target[p], have = tc ? t.cons[ci][i] : t.national[p];
        if (!(goal > 0) || !(have > 0)) return;
        const d = dlog(goal / have); err = Math.max(err, Math.abs(d)); c.base[p] = clamp((c.base[p] ?? -6) + d, -12, 6);
      });
    });
    if (err < 1e-6) break;
  }
}

export function groupWeights(urban: number, old: number): number[] {
  const w = [0.145 * (0.85 + 0.35 * urban), 0.23, 0.24 * (1.28 - 0.5 * urban), 0.17 * (0.28 + 1.35 * urban * urban), 0.24 * Math.max(0.03, 1.45 - 1.5 * urban), old * 1.2];
  const s = w.reduce((a, b) => a + b, 0); return w.map((x) => x / s);
}

/** Heti lépés: elégedettség, kötődések, fontosság, párttámogatás. */
/** A megszokás üteme: a tartós kötődéskülönbségnek évente ekkora része épül be a párt területi beágyazottságába (modellfeltevés; tízéves időállandó). */
export const HABIT = 0.1;
/**
 * A „két nagy tábor" versenyének súlya (0…1) és a két tábor. A súly akkor teljes, ha a pártkötődés erős (kezdőnapi `loose` 0,2) és a két
 * legnagyobb szervezett párt együtt a szavazók legalább 90%-át adja; 70% alatt vagy laza, sokpárti rendszerben nulla, és nulla ott is, ahol a pártrendszer a dokumentált
 * választási ingadozás szerint képlékeny (data/world/partysys.json). A gyűjtősorok nem táborok.
 */
export function twoCamps(n: Nation, loose = n.effect.loose ?? 1): { w: number; ids: PartyId[]; mid: number } {
  const top = n.parties.filter((p) => p.active && p.id !== 'EGYEB' && p.id !== 'NEMZ').map((p) => [p.id, n.support[p.id] ?? 0] as [PartyId, number]).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 2);
  if (top.length < 2) return { w: 0, ids: [], mid: 0 };
  const duo = top[0][1] + top[1][1];
  // A szabály a régóta rögzült kétpártrendszerek sajátja: ahol a dokumentált választási ingadozás nagy (a pártok cserélődnek, a szavazók vándorolnak), ott két nagy párt
  // pillanatnyi fölénye nem jelent két tartós tábort (Magyarországon 2026 végén a két nagy párt egyike kétéves).
  return { w: clamp((0.6 - loose) / 0.4, 0, 1) * clamp((duo - 0.7) / 0.2, 0, 1) * clamp((0.45 - fluidity(n.id)) / 0.3, 0, 1), ids: [top[0][0], top[1][0]], mid: duo / 2 };
}
/**
 * A párt tartós társadalmi bázisa (`home`): a csoportok kötődése nem nullához, hanem ide tér vissza. A bázis a kötődés csoportok közti különbsége
 * (a csoportok méretével súlyozott átlaga pártonként nulla, ezért a párt országos szintjét nem mozdítja, csak azt, hogy kik között erős): a kezdőnapi
 * pártoknál a dokumentált eredményekhez illesztett városi–vidéki és korosztályi mintázat, az új pártnál az alapításkori (az ügyének a csoportok
 * szemében vett súlyából következő) mintázat, egyesült pártnál a tagpártoké együtt. E nélkül a pártok társadalmi arculata néhány év alatt elolvadt,
 * a körzetek egyformává váltak, és többségi elemű rendszerben az első helyezett néhány pontos előnnyel szinte minden egyéni körzetet megnyert.
 * Visszaadja a rögzített bázist csoportonként.
 */
export function setHome(n: Nation, id: PartyId): number[] {
  let m = 0, s = 0; for (const g of n.groups) { m += (g.aff[id] ?? 0) * g.size; s += g.size; } m = s > 0 ? m / s : 0;
  return n.groups.map((g) => ((g.home ??= {})[id] = Math.round(((g.aff[id] ?? 0) - m) * 1e6) / 1e6));
}
export function stepSociety(w: World, rng: Rng, weeks = 1): void {
  const n = w.nation, c = w.countries[n.id], dt = weeks / 52;
  // társadalmi bázis: amelyik pártnak még nincs (új játék, új párt, régi mentés), annak a pillanatnyi kötődéséből rögzül; a mérleg összetevői ehhez igazodnak
  for (const p of n.parties) if (p.active && p.id !== 'EGYEB' && p.id !== 'NEMZ' && n.groups.some((g) => g.home?.[p.id] === undefined)) ledgerHome(n, p.id, setHome(n, p.id));
  const K = weeks >= 0.5 ? ledgerStep(w, partyPull, 0.62 * dt) : null; // választási okmérleg: melyik tag mennyit mozdít a pártok arányán (csak könyvelés, a kimenetelt nem érinti)
  const target = performance(c, n);
  for (const i of ISSUE_IDS) n.perf[i] = approach(n.perf[i], target[i], 0.22, dt);
  const gov = new Set(n.government?.parties ?? []), govShare = n.government ? n.government.parties.length : 0;
  // a kormányzás kopása a vezető kormánypárt megszakítás nélküli hatalmi idejével nő: az első ciklus végén még mérsékelt, a harmadikban már súlyos
  const yearsInPower = n.government ? (w.day - (n.effect.leadSince ?? n.government.since)) / 365 : 0;
  const ruling = 0.004 + 0.012 * clamp(yearsInPower, 0, 14); const fresh = clamp(1 - yearsInPower / 16, 0.3, 1);
  // Felelősség: a választók az ország állapotát annak a kormánynak tulajdonítják, amelyik alatt kialakult. A frissen hivatalba lépett kormány az örökölt
  // állapotért eleinte csak részben felel (két és fél év alatt lesz teljes a felelőssége); a maradék a leváltott vezető kormánypártot terheli, ellenzékben is.
  // E nélkül az elégedetlen országban minden új kormány az első naptól a teljes elégedetlenséget kapta a nyakába, a leváltott párt pedig azonnal hasznot
  // húzott abból, amit maga hagyott hátra: a kormányok menetrendszerűen, egy cikluson belül összeomlottak (lásd docs/VALASZTOI_MODELL.md).
  const resp = n.government ? clamp(0.25 + 0.75 * yearsInPower / 2.5, 0.25, 1) : 1, since = n.effect.leadSince;
  const live = n.parties.filter((p) => p.active);
  // pártkötődés ereje: kevés nagy párt mellett a választók ritkábban váltanak tábort (1 = laza, sokpárti rendszer)
  // régi mentés, amelyben a pártkötődés ereje még nem volt beállítva (a magyar országmodul korábbi hibája): a pillanatnyi pártrendszerből pótlódik
  if (n.effect.loose === undefined) n.effect.loose = looseness(live.filter((p) => p.id !== 'EGYEB' && p.id !== 'NEMZ').map((p) => n.support[p.id] ?? 0));
  const loose = n.effect.loose ?? 1, wide = loose < 1 ? 0.52 : 0.44, near = Math.sqrt(loose);
  let satN = 0, satW = 0;
  // többségi elemű rendszerben az ellenzéki szavazók az esélyes kihívó felé húznak (átszavazás az országos erőviszony láttán)
  const mj = majoritarian(n), oppTop = Math.max(0, ...live.filter((p) => !gov.has(p.id) && p.id !== 'EGYEB' && p.id !== 'NEMZ').map((p) => n.support[p.id] ?? 0));
  // országos hangulati hullám: minden csoportot együtt mozdít
  const wave: Record<PartyId, number> = {}; for (const p of live) wave[p.id] = rng.n(0, 0.030) * near * Math.sqrt(weeks);
  n.effect.turnout0 = approach(n.effect.turnout0, 0.665, 9, dt); // a részvétel hosszú távon a sokéves átlag felé tér vissza
  // egyenlőtlen versenyfeltételek: ahol a sajtó és az ellenzék mozgástere szűk, a hivatalban lévők előnyben vannak. Szabad nyilvánosságban a tag nulla.
  const pol = c.pol, instTilt = pol ? 0.3 * Math.max(0, 0.62 - pol.i[0]) + 0.2 * Math.max(0, 0.66 - pol.i[6]) : 0;
  for (let gi = 0; gi < n.groups.length; gi++) { const g = n.groups[gi];
    let s = 0, tot = 0;
    for (const i of ISSUE_IDS) {
      const d = n.perf[i] - g.ref[i];
      // a rossz teljesítmény és a médiafigyelem növeli a téma súlyát
      const goal = BASE_SALIENCE[g.id][i] * (1 + 1.6 * Math.max(0, 0.42 - n.perf[i]) + 1.8 * Math.max(0, -d)) * (0.75 + n.media[i]);
      g.salience[i] = approach(g.salience[i], goal, 0.35, dt);
      s += g.salience[i] * (d < 0 ? 2.15 * d : 1.35 * d); tot += g.salience[i];
      g.ref[i] = approach(g.ref[i], 0.90 * n.perf[i] + 0.10 * 0.56, d < 0 ? 4.6 : 2.8, dt); // a romlást lassabban szokják meg
    }
    let mat = 0; for (const p of POLICIES) { const k = p.groups[g.id]; if (k) mat += k * (n.effect['p:' + p.id] ?? 0); }
    const mk = 'mat:' + g.id, seen = n.effect[mk] ?? mat; n.effect[mk] = approach(seen, mat, 2.6, dt); // az anyagi előnyt néhány év alatt megszokják
    const goalSat = 100 * clamp01(0.495 - (n.effect.asp ?? 0) + 1.05 * (s / tot) + 0.16 * dtanh((mat - 0.8 * seen) * 0.7) + 0.10 * (n.perf.living - 0.5));
    g.sat = approach(g.sat, goalSat, 0.28, dt); satN += g.sat * g.size; satW += g.size;
    const dis = (g.sat - 50) / 50;
    let fa = 0, fs = 0; for (const p of live) { const sh = n.support[p.id] ?? 0; fa += sh * fitShift(p, g.id, gi); fs += sh; } const favg = fs > 0 ? fa / fs : 0;
    for (const p of live) {
      // gyűjtősorok (egyéb, független, nemzetiségi): sok önálló szereplő, nem mozognak egy táborként
      if (p.id === 'EGYEB' || p.id === 'NEMZ') { const a = g.aff[p.id] ?? 0; g.aff[p.id] = clamp(a * dexp(-0.62 * dt) + rng.n(0, 0.012) * Math.sqrt(weeks), -4, 4); K?.put(gi, p.id, [], 1 - dexp(-0.62 * dt)); continue; }
      // `push`: a pártok közti verseny tagjai, ezeket az erős pártkötődés tompítja; `acc`: az elszámoltatás (a kormány teljesítményének megítélése és
      // a kormányzás kopása), amelyet nem tompít. Kevés nagy párt mellett a felelősség a legvilágosabb: ha ott az elégedetlenség is csak a `loose`
      // arányában hatna, a kétpárti rendszerben a kormány sorsa szinte csak a véletlenen múlna (a zaj ugyanis a `loose` gyökével skálázódik).
      let push: number, acc: number;
      const share = n.support[p.id] ?? 0, broad = 0.55 * Math.max(0, share - wide); // a nagyon széles tábort nehéz egyben tartani
      if (gov.has(p.id)) {
        // a kormánypárt is részesül a saját ügyéből, mint az ellenzéki: a csoportnak fontos, hitelesen képviselt ügy szavazatot hoz, ha a teljesítmény a megszokottnál jobb,
        // és visz, ha romlik. E nélkül az ellenzéki lét önmagában előnyt jelentene, és a kormányok menetrendszerűen megbuknának. Az előny a hivatali idővel halványul
        // (`fresh`): az első ciklusban majdnem teljes, a harmadikra a harmadára csökken; a hosszú kormányzás kopását ez és a `ruling` tag együtt adja.
        const iss = p.focusIssue, own = (g.salience[iss] / tot) * 13 * (0.35 + p.credibility) * clamp(1 + 3 * (n.perf[iss] - g.ref[iss]), 0.4, 2);
        acc = 0.95 * dis * resp - ruling;
        push = fresh * (0.24 * (own - 0.75) + 0.30 * (p.credibility - 0.5)) - broad - (govShare > 1 && p.id !== n.government!.parties[0] ? 0.10 : 0);
      }
      else {
        // az ellenzék akkor nyer, ha hitelesen képviseli a csoport rosszul teljesítő ügyét
        const iss = p.focusIssue, own = (g.salience[iss] / tot) * 13 * (0.35 + p.credibility) * clamp(1 + 3 * (g.ref[iss] - n.perf[iss]), 0.4, 2);
        // a közvetlenül előtte kormányzó párt: amíg az új kormány felelőssége nem teljes, a hátrahagyott állapot (fél súllyal) még őt terheli
        acc = resp < 1 && since !== undefined && n.effect['exlead:' + p.id] === since ? -0.38 * dis * resp + 0.475 * dis * (1 - resp) : -0.38 * dis;
        push = 0.24 * (own - 0.75) + 0.30 * (p.credibility - 0.5) - broad + (share < 0.12 ? 0.10 * Math.max(0, -dis) : 0);
        if (mj > 0 && oppTop > 0.06) push += 0.12 * mj * clamp(share / oppTop - 0.6, -0.6, 0.2);
      }
      let pledge = 0; for (const x of p.pledges) if (x.state === 'open') { const def = POLICIES.find((q) => q.id === x.policy); if (def) pledge += (def.groups[g.id] ?? 0) * ((x.target - n.policy[x.policy]) / (def.max - def.min)); }
      push += 0.55 * p.credibility * dtanh(pledge * 0.8);
      push += voterShift(p, g.id, gi, dis, favg) + (gov.has(p.id) ? instTilt : -0.5 * instTilt); // a párt ideológiai elmozdulása a kezdőnap óta és az egyenlőtlen versenyfeltételek
      const a = g.aff[p.id] ?? 0, home = g.home?.[p.id] ?? 0; // a kötődés a párt tartós társadalmi bázisához tér vissza (setHome)
      g.aff[p.id] = clamp(a + (0.95 * (push * loose + acc) - 0.62 * (a - home)) * dt + rng.n(0, 0.036) * near * Math.sqrt(weeks) + (wave[p.id] ?? 0), -4, 4);
      // okmérleg (csak könyvelés): a fenti képlet lökései külön-külön, ugyanazokból a bemenetekből újraszámolva. A megítélés az `acc` a `ruling` nélkül; a kopás a `ruling` és a saját ügy
      // hozadékának halványulása (`fresh`); a verseny többi tagja a `push` maradéka. A lecsengést (−0,62·a) a mérleg osztja szét a tagok között, a csoportonkénti véletlen tag a maradék (src/society/ledger.ts).
      if (K) {
        const u = 0.95 * dt, ul = u * loose, isG = gov.has(p.id), iss = p.focusIssue, own = (g.salience[iss] / tot) * 13 * (0.35 + p.credibility) * clamp(1 + 3 * (isG ? n.perf[iss] - g.ref[iss] : g.ref[iss] - n.perf[iss]), 0.4, 2);
        const q0 = 0.24 * (own - 0.75) + 0.30 * (p.credibility - 0.5), q1 = isG ? fresh * q0 : q0, q2 = 0.55 * p.credibility * dtanh(pledge * 0.8), q3 = voterShift(p, g.id, gi, dis, favg), q4 = isG ? instTilt : -0.5 * instTilt;
        K.put(gi, p.id, [u * (isG ? acc + ruling : acc), isG ? ul * (q1 - q0) - u * ruling : 0, ul * q0, ul * q2, ul * q3, ul * (push - q1 - q2 - q3 - q4), ul * q4, 0, 0, wave[p.id] ?? 0]);
      }
    }
    g.turnout = clamp(approach(g.turnout, clamp(n.effect.turnout0 +  BASE_TURNOUT[g.id] * 0.5 + 0.10 * Math.abs(dis) + (n.campaign ? 0.03 : 0), 0.2, 0.93), 1.2, dt), 0.2, 0.93);
  }
  K?.aff();
  // hosszú távú átrendeződés: a területi beágyazottság lassan átalakul. A régi mintázat 26 éves időállandóval halványul, a helyére új,
  // részben régiónként közös eltérések lépnek, így a körzetek közti különbség mértéke megmarad. (Ha a mintázat csak halványulna, az ország
  // évtizedek alatt egyformává válna, és többségi rendszerben a győztes 55–60%-kal minden körzetet elvinne.)
  // A különbség mértéke az ország kezdőnapi szintjén marad (`geo0`: a pártok körzeti arányának területi szórása logit-skálán, a párt méretéhez igazítva; Magyarországon
  // a dokumentált körzeti eredményekből következik). A körzeti alap szórásának megőrzése ehhez kevés: a kezdőnapi különbségek nagy része két ellentétes arculatú tábor
  // szembenállásából jön, és sokpárti mezőnyben minden párt egyenletesebbé válik. Ezért a párt saját mintázata (ahol erős, ott erősebb, ahol gyenge, ott gyengébb) néhány év alatt
  // addig erősödik vagy gyengül, amíg a szórás a kezdőnapi szintre nem áll: az új párt erősségei kirajzolódnak, a zsugorodó párt a bázisára szorul vissza.
  const amp: Record<PartyId, number> = {};
  if (n.cons.length > 3 && weeks >= 0.5) {
    const ids = live.filter((p) => p.id !== 'EGYEB' && p.id !== 'NEMZ').map((p) => p.id), G = geoSpread(n, ids);
    if (n.effect.geo0 === undefined) { let a = 0, b = 0; ids.forEach((_, i) => { if (G.nat[i] >= 0.03 && G.sd[i] > 0) { a += G.nat[i] * G.sd[i] / geoSize(G.nat[i]); b += G.nat[i]; } }); n.effect.geo0 = Math.max(GEO_MIN, b > 0 ? a / b : GEO_MIN); }
    ids.forEach((p, i) => { if (G.sd[i] > 0.01) amp[p] = dexp(GEO_RATE * dt * dlog(clamp((n.effect.geo0! * geoSize(G.nat[i])) / G.sd[i], 0.5, 2))); });
  }
  const rho = dexp(-dt / 26), mix = Math.sqrt(1 - rho * rho);
  for (const p of live) {
    let m = 0, e = 0; for (const x of n.cons) { const b = x.base[p.id] ?? -6; if (b > -9) { m += b * x.electors; e += x.electors; } } if (!e) continue; m /= e;
    const k = amp[p.id]; if (k !== undefined && k !== 1) for (const x of n.cons) { const b = x.base[p.id] ?? -6; if (b > -9) x.base[p.id] = m + (b - m) * k; }
    let v = 0; for (const x of n.cons) { const b = x.base[p.id] ?? -6; if (b > -9) v += (b - m) ** 2 * x.electors; } const s = Math.sqrt(v / e), reg: Record<string, number> = {};
    for (const x of n.cons) { const b = x.base[p.id] ?? -6; if (b <= -9) continue; const z = 0.75 * (reg[x.region] ??= rng.n(0, 1)) + 0.66 * rng.n(0, 1); x.base[p.id] = m + (b - m) * rho + mix * s * z; }
  }
  K?.at('region');
  // két nagy tábor versenye: ahol a pártkötődés erős és a szavazatok túlnyomó része két szervezett tábor között oszlik meg, a lemaradó tábor a másik
  // szavazóihoz igazodik, ezért a kettőjük közti tartós különbség évek alatt elolvad. A szabály a két tábor különbségét csökkenti (amit az egyik veszít,
  // a másik kapja), nem rögzített arány felé húz: ahol nincs második nagy tábor (domináns párt, sokpárti rendszer), ott nem hat, így domináns pártot
  // alulról nem emel vissza és a kihívóját sem növeszti fel.
  const two = twoCamps(n, loose);
  if (two.w > 0) for (const id of two.ids) { const v = -0.4 * two.w * ((n.support[id] ?? 0) - two.mid) * dt; for (const x of n.cons) x.base[id] = (x.base[id] ?? -6) + v; }
  K?.at('camps');
  // megszokás (futó mérleg): a kezdőnapi erőviszony nem örök horgony. Amelyik szervezett pártot a választók tartósan jobbnak látják a többinél (a csoportok
  // kötődése a támogatottsággal súlyozott átlag felett van), annak a kötődése lassan beépül a területi beágyazottságába; a tartósan rosszabbul megítélté
  // kikopik belőle. Az átírás a pillanatnyi támogatottságot nem változtatja meg (amennyivel a körzeti alap nő, annyival csökken a csoportok kötődése),
  // csak azt, hogy a kötődés hová tér vissza. Így a hosszú kormányzás kopása és a tartós ellenzéki előny évtizedek alatt felhalmozódik, rögzített
  // célarány és küszöb nélkül: a tartós fölény lehetséges, amíg a párt megítélése nem rosszabb a többiekénél, de nincs beépítve.
  { const org = live.filter((p) => p.id !== 'EGYEB' && p.id !== 'NEMZ'), size = n.groups.reduce((a, g) => a + g.size, 0) || 1, av: Record<PartyId, number> = {}; let m = 0, ws = 0;
    for (const p of org) { let a = 0; for (const g of n.groups) a += (g.aff[p.id] ?? 0) * g.size; av[p.id] = a / size; const sh = n.support[p.id] ?? 0; m += sh * av[p.id]; ws += sh; }
    if (ws > 0) for (const p of org) { const v = HABIT * (av[p.id] - m / ws) * dt; for (const x of n.cons) if (x.base[p.id] !== undefined) x.base[p.id] += v; for (const g of n.groups) g.aff[p.id] = clamp((g.aff[p.id] ?? 0) - v, -4, 4); K?.hab(p.id, v); } }
  K?.at('habit');
  for (const i of ISSUE_IDS) n.media[i] = approach(n.media[i], 0.25, 0.12, dt);
  n.satisfaction = satN / satW;
  n.effect.asp = clamp(approach(n.effect.asp ?? 0, (n.effect.asp ?? 0) + 1.6 * (n.satisfaction - 49.5) / 100, 3.5, dt), -0.2, 0.3); // igényszint: a tartós jólétet természetesnek veszik
  refreshSupport(w); K?.end();
  n.approval = clamp(approach(n.approval, clamp(100 * (n.government?.parties.reduce((a, p) => a + (n.support[p] ?? 0), 0) ?? 0.3) * 0.75 + 0.45 * (n.satisfaction - 50) + 12, 5, 85), 0.15, dt), 3, 92);
  c.satisfaction = n.satisfaction;
}
/** Mennyire laza a pártkötődés a tényleges pártszám szerint: két nagy tábor mellett 0,2, sokpárti rendszerben 1. */
export const looseness = (shares: number[]): number => clamp(0.2 + 0.27 * (1 / shares.reduce((a, x) => a + x * x, 0) - 2), 0.2, 1);
/** A kijelzett támogatottság a szavazói modell pillanatnyi állásából; nem léptet időt és nem használ véletlent. */
export function refreshSupport(w: World): void {
  const n = w.nation, c = w.countries[n.id], gov = new Set(n.government?.parties ?? []), t = tally(n, activeParties(n), 'list', n.campaign?.boost);
  n.support = t.national; n.turnout = t.votes / t.electors;
  c.parties = n.parties.filter((p) => p.active).map((p) => ({ id: p.id, name: p.name, short: p.short, color: p.color, seats: n.mps.filter((m) => m.party === p.id).length, support: n.support[p.id] ?? 0, inGov: gov.has(p.id), documented: p.real }));
}

/** Közvélemény-kutatás: mintavételi hiba és intézetenként állandó torzítás. */
export const HOUSES: { name: string; n: number; bias: number }[] = [{ name: 'Közhang Intézet', n: 1000, bias: 0.8 }, { name: 'Közadat Kutató', n: 1500, bias: -0.6 }, { name: 'Pannon Panel', n: 800, bias: 1.4 }, { name: 'Horizont 21', n: 1200, bias: -1.1 }];
export function makePoll(w: World, rng: Rng, house: number): void {
  const n = w.nation, h = HOUSES[house % HOUSES.length], ps = activeParties(n), big = [...ps].sort((a, b) => n.support[b] - n.support[a]);
  const shares: Record<PartyId, number> = {}; let s = 0;
  for (const p of ps) {
    const q = n.support[p] ?? 0, sd = Math.sqrt((q * (1 - q)) / (h.n * 0.62));
    shares[p] = Math.max(0.001, q + rng.n(0, sd * 1.3) + (p === big[0] ? h.bias / 100 : p === big[1] ? -h.bias / 100 : 0)); s += shares[p];
  }
  for (const p of ps) shares[p] = Math.round((shares[p] / s) * 1000) / 1000;
  n.polls.push({ day: w.day, house: h.name, n: h.n, shares, undecided: Math.round(clamp(0.30 - 0.2 * (n.campaign ? 1 : 0) + rng.n(0, 0.03), 0.06, 0.45) * 100) / 100 });
  if (n.polls.length > 260) n.polls.splice(0, n.polls.length - 260);
}

export const consShare = (c: Constituency, p: PartyId): number => c.base[p] ?? -6;
