/** A világ többi része: azonos gazdasági egyenletek minden országban, választások, viszonyok, konfliktusok, szervezetek. */
import { isResidual } from './residual.ts';
import { seatPower } from '../institutions/derive.ts';
import { dropResidual, afterElection, annul, blame, coupFactor, FRAGILE_MAX, fragile, noteXr, stabBase, govOf, lightAppeal, lightCoalition, logEv, noContest, openOneParty, presidentialVote, tilt, wear } from '../polity/regime.ts';
import { armyFactor, militaryCoup, palaceGov } from '../polity/court.ts';
import { headOf, hogOf, nomineeAppeal, renominate } from '../polity/elite.ts';
import { afterElectionRenewal, stepRenewal } from '../polity/renewal.ts';
import type { Country, CountryId, World } from './types.ts';
import { addMonths, headDay, nextRegular, nextUpper, snapDay } from '../institutions/rules.ts';
import { ymd } from '../core/calendar.ts';
import { record, renewUpper, seatRows, startRow, upperBalance, upperRows } from './archive.ts';
import { COUNTRIES, ROW, fluidity, type CountryRow } from './data.ts';
import { distKm } from './build.ts';
import { stepDemography, stepEconomy, autoFiscal, type Environment } from '../economy/model.ts';
import { clamp, dexp, dlog, dpow } from '../core/dmath.ts';
import { news, relKey, rngOf, addShock, shiftSupport } from '../game/context.ts';
import { isNation, usIdle, usOn } from '../usa/util.ts';
import { largestRemainder } from '../institutions/electoral.ts';
import { balance, nationFiscal, stepPolicies, channel } from '../gov/effects.ts';
import { POLICIES } from '../gov/policies.ts';
import { snap } from '../gov/parliament.ts';
import { say } from '../events/text.ts';
import { cap, inCountry, num, pct, rag, theW } from '../i18n/hungarian.ts';
import type { Rng } from '../core/rng.ts';
import { onDefault } from '../diplomacy/crises.ts';
import { stepRecession } from '../economy/recession.ts';
import { stepIncome, stepTrust } from '../economy/trust.ts';

const BLOCS: [string, number][] = [['EU', 26], ['NATO', 16], ['EMU', 5], ['Mercosur', 12], ['ASEAN', 12], ['AU', 4], ['CSTO', 14], ['GCC', 16], ['AL', 8], ['BRICS', 6], ['G-7', 8], ['ECOWAS', 9], ['SCO', 5], ['CIS', 5]];
/** A gyorsítótár világonként külön él, és csak olyan adatból számol, amely a mentés része: két játszma nem hat egymásra, és a mentésből folytatott játék ugyanoda jut. */
const baseCaches = new WeakMap<World, Map<string, number>>();
/** A kiinduló intézményi bizalom: a viszony kiindulópontja ehhez igazodik, nem a pillanatnyi értékhez, különben az eredmény attól függne, mikor kérdezik le először. */
function trust0(w: World, c: Country): number {
  const T = (w.trust0 ??= Object.fromEntries(Object.values(w.countries).map((x) => [x.id, Math.round(x.eco.trust * 1e4) / 1e4])));
  return (T[c.id] ??= Math.round(c.eco.trust * 1e4) / 1e4);
}
/** Kiinduló kétoldalú viszony: közös szervezetek, kereskedelem, intézményi hasonlóság. Nem valós viszonyminősítés, hanem levezetett kiindulópont. */
export function baseRel(w: World, a: CountryId, b: CountryId): number {
  const A = w.countries[a], B = w.countries[b]; if (!A || !B) return 0;
  let cache = baseCaches.get(w); if (!cache) { cache = new Map(); baseCaches.set(w, cache); }
  const k = relKey(a, b) + A.orgs.length + '/' + B.orgs.length, h = cache.get(k); if (h !== undefined) return h;
  let s = 0; for (const [o, v] of BLOCS) if (A.orgs.includes(o) && B.orgs.includes(o)) s += v;
  const tr = (A.partners.find((x) => x[0] === b)?.[1] ?? 0) + (B.partners.find((x) => x[0] === a)?.[1] ?? 0); s += 34 * Math.min(0.6, tr); s -= 26 * Math.abs(trust0(w, A) - trust0(w, B)) - 6;
  const v = clamp(s, -40, 80); cache.set(k, v); return v;
}
export const relation = (w: World, a: CountryId, b: CountryId): number => clamp(baseRel(w, a, b) + (w.rel[relKey(a, b)] ?? 0), -100, 100);
let nbCache: Map<string, string[]> | null = null;
export function neighbours(id: CountryId): string[] {
  if (!nbCache) { nbCache = new Map(); const l = COUNTRIES.filter((r) => r.sov); for (const r of l) nbCache.set(r.id, l.filter((x) => x.id !== r.id).map((x) => [x.id, distKm(r, x)] as const).sort((a, b) => a[1] - b[1]).slice(0, 7).map((x) => x[0])); }
  return nbCache.get(id) ?? [];
}

/** Havi világléptetés: a fókuszország a saját törvényeivel, a többi automatikus költségvetéssel fut. */
export function stepWorld(w: World): void {
  const G = w.global, r = rngOf(w, 'world'), cs = w.countries, dt = 1 / 12;
  G.energy = clamp(G.energy + (-0.55 * G.energy) * dt + r.n(0, 0.055) + 0.012 * G.tension * dt, -0.55, 2.2);
  G.cycle = clamp(G.cycle * 0.955 + r.n(0, 0.0016), -0.05, 0.04);
  G.tech = clamp(G.tech + 0.14 * (0.0006 - G.tech) * dt + r.n(0, 0.00012), -0.0015, 0.006); // technológiai hullám: többlet-termelékenység éves üteme
  G.temp += 0.021 * dt; // évtizedenként kb. 0,2 °C
  G.tension = clamp(G.tension + (0.28 + 0.08 * w.wars.length - G.tension) * 0.10 + r.n(0, 0.015), 0.05, 1);
  // valutaunió: közös kamat a tagországok GDP-vel súlyozott inflációjából
  let eg = 0, einf = 0, egap = 0; for (const c of Object.values(cs)) if (c.orgs.includes('EMU')) { eg += c.eco.gdp; einf += c.eco.gdp * c.eco.infl; egap += c.eco.gdp * (c.eco.real / c.eco.pot - 1); }
  const inf = einf / (eg || 1), emu = { rate: clamp(0.004 + inf + 0.5 * (inf - 0.02) + 0.45 * (egap / (eg || 1)), -0.005, 0.3) };
  const gaps: Record<string, number> = {}; for (const c of Object.values(cs)) gaps[c.id] = c.eco.real / c.eco.pot - 1; const us = cs.USA, frontier = us.eco.real / us.demo.pop;
  stepIncome(w); // K15: a világ mediánjövedelme, amelyhez a bizalom és a hatalomátvétel esélye a jövedelmet méri
  for (const c of Object.values(cs)) {
    let wg = 0, tw = 0; for (const [p, s] of c.partners) if (gaps[p] !== undefined) { wg += gaps[p] * s; tw += s; } wg = tw ? wg / tw : 0;
    const env: Environment = { worldGap: 0.75 * wg + G.cycle, energy: G.energy, frontier, techWave: G.tech * (0.35 + 0.65 * c.eco.tech), instability: clamp(0.45 - c.stability, 0, 0.45) * 0.9 + (w.wars.some((x) => x.a === c.id || x.b === c.id) ? 0.35 : 0), emu: c.orgs.includes('EMU') ? emu : undefined };
    const noise = { d: r.n(0, 0.0018), s: r.n(0, 0.0014 + 0.04 * Math.max(0, c.eco.infl - 0.03) * 0.3), fx: r.n(0, c.orgs.includes('EMU') ? 0.012 : 0.016 + 0.05 * Math.max(0, 0.5 - c.eco.cred)) };
    if (isNation(w, c.id)) { stepPolicies(w.nation, dt); w.nation.effect.worldTech += 0.5 * G.tech * dt; stepEconomy(c, nationFiscal(c, w.nation), env, noise); if (debtCrisis(w, c, r, 0.07)) { onDefault(w, c); const n = w.nation, e = c.eco; n.satisfaction -= 4; for (const g of n.groups) g.sat = clamp(g.sat - 7, 2, 98); if (n.government) n.government.coherence = clamp(n.government.coherence - 0.25, 0.05, 1); for (const q of n.government?.parties ?? []) shiftSupport(n, q, -0.22); const tot = Object.values(n.budget.spend).reduce((a, b) => a + b, 0), cut = clamp((e.deficit - 0.02) * 60, 0.5, 3.5); for (const k in n.budget.spend) n.budget.spend[k] = Math.max(0.6 * (n.effect['base:' + k] ?? 0), Math.round(n.budget.spend[k] * (1 - cut / tot) * 100) / 100); const back = POLICIES.filter((d) => !d.cardinal && balance(n, d, d.base, n.policy[d.id]) < -0.2).sort((x, y) => balance(n, x, x.base, n.policy[x.id]) - balance(n, y, y.base, n.policy[y.id])).slice(0, 4); for (const d of back) { const v = n.policy[d.id], u = snap(d, v + (d.base - v) * 0.6); n.policy[d.id] = u; n.effect['chg:' + d.id] = w.day; } news(w, { topic: 'economy', w: 1, title: 'Államadósság-válság: átütemezés és hitelprogram', body: `A kamatkiadás elérte a GDP ${pct(e.interest / 0.7 / 0.55)}-át. A hitelezők a követelések közel felét leírják, cserébe a program ${num(cut, 1)} pontos azonnali kiigazítást ír elő.${back.length ? ` Visszafordítandó intézkedések: ${back.map((d) => d.name.toLowerCase()).join(', ')}.` : ''}`, tone: -0.9 }); } }
    else {
      stepRecession(w, c, env.worldGap); // K14: gazdasági visszaesés a sebezhetőség szerint (economy/recession.ts)
      const e = c.eco, pot0 = e.pot; stepEconomy(c, autoFiscal(c), env, noise);
      stabilize(w, c); // stabilizációs program a tartósan magas inflációjú országokban (lásd lent)
      // intézményi és emberi tőke lassú változása a jövedelemmel
      const rich = clamp(dlog((e.real / c.demo.pop) / 1.2) / dlog(75 / 1.2), 0, 1); e.human += (clamp(0.12 + 0.68 * rich, 0.05, 0.95) - e.human) * dt / 22; e.health += (clamp((c.demo.life - 50) / 36, 0.05, 0.97) - e.health) * dt / 6; e.infra += (clamp(0.15 + 0.7 * rich, 0.05, 0.95) - e.infra) * dt / 18; e.tech += (clamp(0.05 + 0.8 * rich * rich + 6 * G.tech, 0.03, 0.95) - e.tech) * dt / 15; e.energy.clean = clamp(e.energy.clean + 0.006 * (0.5 + e.tech) * dt * (1 - e.energy.clean) * 2, 0, 0.98);
      stepTrust(w, c, dt); // K15: a bizalom a világhoz mért jövedelmet és a kormányzást követi (economy/trust.ts)
      if (debtCrisis(w, c, r, 0.04)) { onDefault(w, c); c.satisfaction = clamp(c.satisfaction - 8, 5, 90); news(w, { topic: 'world', w: weightOf(w, c.id) + 0.08, title: say(w.nation, r, [`Államcsőd ${inCountry(NM(c.id))}`, `Átütemezi az adósságát: ${NM(c.id)}`]), body: `A kamatkiadás elérte a GDP ${pct(e.interest, 0)}-át. A hitelezők a követeléseik közel felét elengedik.`, country: c.id, tone: -0.7 });
      }
      // a tartósan magas infláció részben megszokottá válik: a büntetés fele részben a célhoz, fele részben az ország saját, öt év alatt igazodó megszokott szintjéhez mért többletre jár.
      // Így a romló helyzet számít igazán, nem az, hogy egy ország évtizedek óta magas inflációval él; a kezdőnapi állapot a megszokott szint kiindulópontja.
      const ref = (c.lever.inflRef = (c.lever.inflRef ?? e.infl) + (e.infl - (c.lever.inflRef ?? e.infl)) / 60), used = Math.max(e.target, 0.5 * e.target + 0.5 * ref);
      // A növekedést a közvélemény félig a megszokotthoz méri (ahogy az inflációt is): a viszonyítási pont fele a rögzített 1,9%, fele az ország saját, lassan követett növekedése
      // (induláskor a gazdaság pillanatnyi növekedési képessége). Rögzített viszonyítási ponttal a szerkezetileg gyorsan növekvő országok kormányai tartós előnyt,
      // a lassan növekvőké tartós hátrányt kaptak: a kormányváltás esélye a növekedés szintjétől függött, nem a megszokotthoz mért teljesítménytől.
      const gp = clamp(12 * dlog(e.pot / pot0), -0.02, 0.09), gref = (c.lever.growRef = (c.lever.growRef ?? gp) + (e.growth - (c.lever.growRef ?? gp)) / 60), gbase = 0.5 * 0.019 + 0.5 * clamp(gref, -0.02, 0.09);
      c.satisfaction = clamp(c.satisfaction + (clamp(49 + 300 * (e.growth - gbase) - 130 * Math.max(0, e.infl - used - 0.012) - 120 * (e.unemp - e.nairu) - 9 * clamp((w.day - c.govSince) / 2200, 0, 1), 8, 82) - c.satisfaction) * 0.07 + r.n(0, 0.7), 5, 90);
    }
    const d = c.demo, tr = isNation(w, c.id) ? { tfr: (1.55 + 0.6 * channel(w.nation, 'birth') * 4 - d.tfr) * 0.03, life: (0.10 + 0.7 * (c.eco.health - 0.55)) * clamp((87 - d.life) / 9, 0.1, 1), migr: clamp(0.0012 + channel(w.nation, 'migr') + 0.05 * (c.eco.growth - 0.015) + 0.00008 * (c.eco.wage - 100) + sumS(c, 'migr'), -0.012, 0.014) } : { tfr: d.tfr > 2.1 ? -0.013 : (1.6 - d.tfr) * 0.012, life: d.life < 84 ? 0.16 * (1 + (84 - d.life) / 20) : 0.05, migr: clamp(((ROW.get(c.id)?.migr?.[1] ?? 0) as number) / 1000 * 0.4, -0.0035, 0.007) };
    stepDemography(d, dt, tr);
    c.stability = clamp(c.stability + (stabBase(c) + 0.004 * (c.satisfaction - 48) - 0.5 * Math.max(0, c.eco.infl - 0.15) - (env.instability > 0.3 ? 0.2 : 0) - c.stability) * 0.05 + r.n(0, 0.004), 0.03, 0.98);
  }
  relations(w, r); conflicts(w, r); foreignPolitics(w, r); organisations(w, r);
}
const sumS = (c: Country, k: string): number => c.shocks.reduce((a, s) => a + (s.key === k ? s.v : 0), 0);
function relations(w: World, r: Rng): void {
  for (const k in w.rel) { w.rel[k] *= 0.985; if (Math.abs(w.rel[k]) < 0.4) delete w.rel[k]; }
  for (const t of w.treaties) if (w.day - t.day < 3650) { const k = relKey(t.a, t.b); w.rel[k] = clamp((w.rel[k] ?? 0) + 0.12 * t.v, -100, 100); }
  if (w.treaties.length > 200) w.treaties.splice(0, w.treaties.length - 200);
  const l = COUNTRIES.filter((x) => x.sov && w.countries[x.id]); for (let i = 0; i < 10; i++) { const a = r.pick(l).id, b = r.pick(neighbours(a)); if (w.countries[b]) { const k = relKey(a, b); w.rel[k] = clamp((w.rel[k] ?? 0) + r.n(0, 9) - 2 * w.global.tension, -100, 100); } }
}
const NM = (id: string): string => ROW.get(id)?.hu ?? id;
export function weightOf(w: World, id: string): number { const c = w.countries[id], me = ROW.get(w.focus)!; return clamp(0.14 + 0.062 * dlog(1 + c.eco.gdp / 60) + (neighbours(w.focus).includes(id) ? 0.12 : 0) + (distKm(me, ROW.get(id)!) < 2000 ? 0.03 : 0), 0.12, 0.7); }
function conflicts(w: World, r: Rng): void {
  const l = COUNTRIES.filter((x) => x.sov && w.countries[x.id]) as CountryRow[];
  for (const x of w.wars) { // a háború lezárulásának esélye nő az idővel és a kimerüléssel
    x.intensity = clamp(x.intensity + r.n(-0.004, 0.05), 0.1, 1); for (const id of [x.a, x.b]) { addShock(w, 'demand', -0.0022 * x.intensity, 3, id); addShock(w, 'supply', -0.004 * x.intensity, 6, id); addShock(w, 'deficit', 0.002 * x.intensity, 6, id); }
    if (r.f() < 0.018 + 0.010 * ((w.day - x.since) / 365) + (x.un === 1 ? 0.006 : 0)) { x.intensity = 0; const k = relKey(x.a, x.b); w.rel[k] = -25; news(w, { topic: 'world', w: 0.6, title: say(w.nation, r, [`Fegyverszünet: ${NM(x.a)} és ${NM(x.b)}`, `Elhallgattak a fegyverek ${NM(x.a)} és ${NM(x.b)} között`]), body: `A harcok ${Math.max(1, Math.round((w.day - x.since) / 30.4))} hónapig tartottak. A megállapodás végrehajtását nemzetközi megfigyelők ellenőrzik.`, country: x.a, tone: 0.5 }); }
  }
  w.wars = w.wars.filter((x) => x.intensity > 0);
  for (let i = 0; i < 40; i++) { const a = r.pick(l).id, b = r.pick(neighbours(a)); const A = w.countries[a], B = w.countries[b]; if (!A || !B || isNation(w, a) || isNation(w, b)) continue; if (A.orgs.includes('NATO') && B.orgs.includes('NATO') || A.orgs.includes('EU') && B.orgs.includes('EU')) continue; const R = relation(w, a, b); if (R > -38 || w.wars.some((x) => [x.a, x.b].includes(a) || [x.a, x.b].includes(b)) || w.wars.length > 5) continue; if (r.f() < 0.010 * (-R / 60) * (1.3 - Math.min(A.stability, B.stability)) * (0.5 + w.global.tension)) { w.wars.push({ a, b, since: w.day, intensity: r.range(0.3, 0.9) }); w.global.tension = clamp(w.global.tension + 0.12, 0, 1); w.global.energy += 0.06; news(w, { topic: 'world', w: Math.max(0.55, weightOf(w, a), weightOf(w, b)), title: say(w.nation, r, [`Fegyveres konfliktus tört ki: ${NM(a)} és ${NM(b)}`, `Harcok ${NM(a)} és ${NM(b)} határán`]), body: `A két ország viszonya hónapok óta romlott. A nemzetközi szervezetek azonnali tűzszünetet követelnek.`, country: a, tone: -0.9 }); } }
}
/** Átütemezés: ha a kamatteher vagy az adósság elszabadul, a hitelezők veszteséget viselnek. */
function debtCrisis(w: World, c: Country, r: Rng, p: number): boolean {
  const e = c.eco, int0 = (c.lever.int0 ??= e.interest); if (!(e.interest > Math.max(0.14, 1.7 * int0) || e.debt > 2.4 * (c.lever.tol ?? 1) || (e.deficit > 0.15 && e.debt > 0.9)) || r.f() >= p) return false;
  e.debt *= 0.55; e.costOfDebt *= 0.7; e.interest = e.costOfDebt * e.debt; addShock(w, 'confidence', -0.16, 10, c.id); addShock(w, 'demand', -0.012, 9, c.id); c.lever.tol = Math.max(0.5, e.debt); return true;
}
/** Külföldi választások, kormányváltások, zavargások. */
/** az éppen zajló választás okbontása (az elektori úton választó országok ága innen veszi át) */
let pendingWhy: string[] | undefined;
/** a kormány vezető pártja: a legtöbb mandátumú kormánypárt */
const leadOf = (c: Country): Country['parties'][number] | undefined => { let l: Country['parties'][number] | undefined; for (const p of c.parties) if (p.inGov && (!l || p.seats > l.seats)) l = p; return l; };
/**
 * Mi mozgatta a vezető kormánypárt támogatottságát az előző választás óta? A havi modell tagjainak összege (c.acc) nagyság szerint, szövegesen; a választási archívum sora ezt őrzi meg.
 * A „megítélés” a kormány megítélésének lassan változó összetevője (a vezető személye, ügyek, az ellenzék állapota), az „egyedi ügyek” a havi véletlen ingadozás: ezeket a modell nem bontja tovább.
 */
export function electionWhy(c: Country, lead: Country['parties'][number] | undefined, day: number): string[] | undefined {
  const A = c.acc; if (!A || !lead || A[7] !== c.govNo) return undefined;
  // a logaritmikus változás tagjait a kezdő és a záró érték logaritmikus közepe váltja százalékpontra: így a tagok összege a tényleges változást adja
  const a = Math.max(0.004, A[6]), b = Math.max(0.004, lead.support), lm = Math.abs(b - a) < 1e-9 ? a : (b - a) / dlog(b / a), pts = (x: number): number => 100 * lm * x;
  const fmt = (x: number): string => `${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(1).replace('.', ',')} pont`, yrs = Math.max(0, (day - c.govSince) / 365.25), PL = lead.leader ? c.elite?.p[lead.leader] : undefined;
  const L: [number, string][] = [[A[0], `a kormány teljesítményének megítélése (elégedettség: ${Math.round(c.satisfaction)}/100)`], [A[1], `a kormányzás kopása${yrs >= 1 ? ` (${Math.round(yrs)} éve hivatalban)` : ''}`], [A[2], 'a kormány megítélésének hullámzása'],
    [A[3], 'a pártok irányvonalának vonzereje a közhangulatban'], [A[4], A[4] >= 0 ? 'a törzsszavazók visszatérése' : 'visszarendeződés a párt megszokott szintjére'], [A[5], 'egyedi ügyek, hírek (a modell véletlen tagja)'],
    [A[8] ?? 0, PL && !PL.q ? `a pártelnök (${PL.name}, kitalált szereplő) személyes megítélése` : 'a pártelnök személyes megítélése'], [A[9] ?? 0, 'új párt megjelenése (a szavazók egy része átpártolt)']];
  const out = L.filter(([x]) => Math.abs(pts(x)) >= 0.5).sort((x, y) => Math.abs(y[0]) - Math.abs(x[0])).map(([x, t]) => `${t}: ${fmt(pts(x))}`);
  const pc = (x: number): string => (100 * x).toFixed(1).replace('.', ',');
  return [`${lead.short} támogatottsága a választás előtt: ${pc(a)}% → ${pc(b)}%`, ...(out.length ? out : ['érdemi elmozdulás nem volt'])];
}
/** A külföldi választói modell állandói (havi lépés): a tábor visszahúzó ereje, a kormányzás kopása, az átrendeződés sebessége. */
export const WEAR = 0.009;
/** A pártkötődés ereje az ország pártrendszerének dokumentált mozgékonyságából (0 = rögzült, 1 = képlékeny): visszahúzó erő, havi véletlen ingadozás, az átrendeződés sebessége, a kezdő tábor becslése. */
export const partySystem = (id: string): { pull: number; noise: number; realign: number; shrink: number } => { const f = fluidity(id); return { pull: 0.03 - 0.018 * f, noise: 0.016 + 0.07 * f, realign: 0.004 + 0.008 * f, shrink: 0.9 - 0.3 * f }; };
/**
 * A kezdő tábor becslése a pillanatnyi támogatottságból. A legerősebb párt pillanatnyi támogatottsága átlagosan a tábora fölött van (éppen azért ő a legerősebb), a kicsiké alatta:
 * a becslés ezért a pártok átlaga felé húz (a kitevő 1-nél kisebb), képlékeny pártrendszerben erősebben.
 */
function seedBase(c: Country): Record<string, number> { const k = partySystem(c.id).shrink, B: Record<string, number> = {}; let s = 0; for (const p of c.parties) s += (B[p.id] = dpow(Math.max(0.004, p.support), k)); for (const p of c.parties) B[p.id] /= s; return B; }
function foreignPolitics(w: World, r: Rng): void {
  const rm = rngOf(w, 'mood'), rn = rngOf(w, 'renewal');
  for (const c of Object.values(w.countries)) {
    if (isNation(w, c.id)) continue; const wt = weightOf(w, c.id); dropResidual(w, c);
    if (c.id === 'USA' && usOn(w)) { noteXr(c); if (!c.leaderQ) breakdown(w, c, r); continue; } // mély modell: a pártokat, a támogatottságot és a választásokat a src/usa/link.ts írja; a hirtelen összeomlás ága megmarad (valós elnök hivatali ideje alatt nincs ilyen esemény)
    // a kormány megítélésének lassan változó, véletlen összetevője (a vezető személye, ügyek, az ellenzék egysége vagy megosztottsága): országonként külön, saját véletlenfolyamból.
    // Ettől nem menetrend szerint kopik el minden kormány: van, amelyik több cikluson át népszerű marad, és van, amelyik hamar megbukik.
    const md = (c.lever.mood = 0.965 * (c.lever.mood ?? 0) + rm.n(0, 0.26));
    // heti helyett havi lépésben mozgó támogatottság
    // Pártkötődés: minden pártnak szerkezeti tábora van (c.base), amely felé a támogatottsága visszahúz; a kormányzás kopása, a teljesítmény megítélése, a vonzerő és a véletlen ettől
    // téríti el, a tartós eltérés pedig lassan beépül a táborba (átrendeződés). Visszahúzó erő nélkül minden kormány támogatottsága menetrend szerint, megállás nélkül fogyott:
    // a váltás csak idő kérdése volt, a nagy táború, tartósan kormányzó párt pedig törvényszerűen megbukott. Így a tartós fölény a tábor erejéből következik, és akkor vész el,
    // ha a tábor elfogy (rossz teljesítmény, válság, szakadás, új versenytárs).
    // A közhangulatból a kormányzás idejével járó fáradás (lásd az elégedettség képletét) itt nem számít még egyszer: azt a kopás (wear) képviseli.
    let s = 0, sb = 0; const B = (c.base ??= seedBase(c)), PS = partySystem(c.id), strain0 = (c.satisfaction + 9 * clamp((w.day - c.govSince) / 2200, 0, 1) - 50) / 50, strain = strain0 < 0 ? strain0 * blame(c) : strain0;
    // a vezető kormánypárt mozgását okonként is vezetjük: a következő választás eredménye így visszakövethető (lásd electionWhy)
    // (minden tag a pártok támogatottsággal súlyozott átlagához viszonyítva számít: ami minden pártot egyformán ér, az az arányokat nem változtatja)
    const lead = leadOf(c), s0 = lead?.support ?? 0, T: number[][] = [], mean = [0, 0, 0, 0, 0, 0, 0]; if (c.acc && c.acc[7] !== c.govNo) delete c.acc;
    for (const p of c.parties) { const b = (B[p.id] ??= p.support), la = p.la ?? 0, t = [p.inGov ? 0.055 * strain : -0.022 * strain, p.inGov ? -WEAR * wear(c) : 0, p.inGov ? 0.012 * md : 0, lightAppeal(c, p) - la, PS.pull * dlog(Math.max(0.004, b) / Math.max(0.004, p.support)), r.n(0, PS.noise), la];
      T.push(t); for (let k = 0; k < 7; k++) mean[k] += p.support * t[k];
      p.support = Math.max(0.004, p.support * dexp(t[0] + t[1] + t[2] + t[3] + t[4] + t[5] + t[6])); s += p.support; }
    // c.acc: [0–5] a hat tag, [6] a kezdő támogatottság, [7] a kormány sorszáma, [8] a pártelnök személyes megítélése, [9] új párt megjelenése (a 8–9. régi mentésben hiányozhat)
    if (lead) { const A = (c.acc ??= [0, 0, 0, 0, 0, 0, s0, c.govNo, 0, 0]), t = T[c.parties.indexOf(lead)]; for (let k = 0; k < 6; k++) A[k] += t[k] - mean[k]; A[8] = (A[8] ?? 0) + t[6] - mean[6]; }
    for (const p of c.parties) { p.support /= s; B[p.id] += PS.realign * (p.support - B[p.id]); sb += B[p.id]; } for (const p of c.parties) B[p.id] /= sb;
    if (Object.keys(B).length > c.parties.length) for (const k of Object.keys(B)) if (!c.parties.some((p) => p.id === k)) delete B[k];
    stepRenewal(w, c, rn); // a pártrendszer megújulása: hiteltelenség, betöltetlen irányzatok, új párt megjelenése (src/polity/renewal.ts)
    noteXr(c);
    if (c.id === 'USA' && usIdle(w)) { breakdown(w, c, r); continue; } // helyreállt rend, újraindulásra váró mély modell: az alapító választást az tartja meg
    if (c.inst.electoral.kind !== 'none' && c.inst.lower.elected && w.day >= c.nextElection) elect(w, c, r, wt);
    else if (breakdown(w, c, r)) { /* katonai hatalomátvétel vagy a polgári kormányzás összeomlása */ }
    else if (c.inst.rules && earlyAbroad(w, c, r, wt)) { /* országmodul: az előrehozott választás a saját szabály szerint */ }
    else if (!c.inst.rules && c.inst.system === 'parliamentary' && c.stability < 0.6 && c.nextElection - w.day > 400 && r.f() < 0.006 * (1 - c.stability) * (c.parties.filter((p) => p.inGov).length > 2 ? 2 : 1)) { c.nextElection = w.day + 75; if (wt > 0.36) news(w, { topic: 'world', w: wt - 0.04, title: `Kormányválság ${inCountry(NM(c.id))}: előrehozott választás jön`, body: 'A koalíció nem tudott megegyezni a költségvetésről.', country: c.id, tone: -0.3 }); }
  }
}
/**
 * Stabilizációs program a tartósan magas inflációjú országokban (a nem játszott országok modellje).
 *
 * A gazdasági modellben a magas infláció önfenntartó: ahol a jegybank hitele elveszett, a várakozások a tényleges áremelkedést követik, és az infláció csak hosszú, mély
 * visszaeséssel törhető le. Program nélkül a 30–200%-os inflációval induló országok egy-két évtizedig ugyanabban a válságban maradtak, ezért minden játszmában ugyanarra a
 * politikai pályára kerültek. Az ilyen helyzetek jellemzően kétféleképp alakulnak: hiteles programmal néhány év alatt rendeződnek, vagy a kísérlet elbukik, és maradnak.
 *
 * A program elindulása és sorsa az ország állapotából következik:
 *  – szükség: mennyivel haladja meg az infláció a tartósan elviselhető szintet (15%, illetve a cél + 6 pont);
 *  – felhatalmazás: a hivatalba lépés utáni két évben könnyebb belevágni; ingatag kormányzás mellett nehezebb;
 *  – hitel: a program a közbizalommal arányos hitelt kap, ez horgonyozza le a várakozásokat (a modellben a jegybank hitelének alsó korlátja, amely két év alatt épül fel);
 *  – ár: az elején visszaesés. Ha a közhangulat a program alatt tovább romlik, mély a visszaesés, a kormányzás ingatag vagy választás közeleg, a kormány feladhatja: ilyenkor az árak újra megugranak, a hitel
 *    elvész, és a következő kísérletre tovább kell várni. Két év érdemi eredmény nélkül ugyanígy a program végét jelenti; négy év után a program lezárul (sikerrel, ha az
 *    infláció legalább 40%-kal csökkent).
 * Az esemény országszintű, személyt és pártot nem nevez meg. A c.lever mezői: stab (kezdőnap), stab0 és stabS (az induló infláció és elégedettség), stabEnd (az utolsó program vége), stabBad (elbukott).
 */
function stabilize(w: World, c: Country): void {
  const e = c.eco, L = c.lever, floor = Math.max(0.15, e.target + 0.06), need = clamp((e.infl - floor) / 0.25, 0, 1);
  if (!L.stab && need <= 0) return;
  const r = rngOf(w, 'stab'), nm = NM(c.id), tell = (k: string, t: string, why: string[], fx: string[], tone: number): void => {
    if (c.pol) logEv(w, c, { k, t, why, fx }, 0.45, tone); else news(w, { topic: 'world', w: 0.3, title: t, body: `Okok: ${why.join('; ')}. Következmények: ${fx.join('; ')}. (Szimulált esemény.)`, country: c.id, tone }); };
  if (L.stab) {
    const m = (w.day - L.stab) / 30.4, F = clamp(0.3 + 0.5 * e.trust, 0.3, 0.75) * clamp(0.5 + m / 24, 0.5, 1); if (e.cred < F) e.cred = F;
    const from = L.stab0 ?? e.infl, vote = c.inst.lower.elected && c.nextElection > w.day && c.nextElection - w.day < 270 && c.satisfaction < 40, stalled = (m >= 24 && e.infl > 0.75 * from) || (m >= 48 && e.infl > 0.6 * from);
    // a program ára az, amit a program maga okoz: a közhangulat romlása az induláshoz képest és a visszaesés (a már induláskor rossz hangulat a program oka, nem a következménye)
    const drop = clamp(((L.stabS ?? c.satisfaction) - c.satisfaction) / 12, 0, 1), slump = clamp(-e.growth / 0.04, 0, 1), mood = Math.max(drop, 0.6 * slump), shaky = clamp((0.4 - c.stability) / 0.3, 0, 1), quit = 0.004 + 0.03 * mood + 0.012 * shaky + (vote ? 0.02 : 0);
    if (e.infl <= Math.max(0.12, e.target + 0.04) || (m >= 48 && !stalled)) {
      delete L.stab; delete L.stab0; delete L.stabS; delete L.stabBad; L.stabEnd = w.day;
      tell('stabok', `Sikeres stabilizáció ${inCountry(nm)}: az infláció ${pct(from, 0)}-ról ${pct(e.infl, 0)}-ra csökkent`, ['a kormányzat a kezdeti visszaesés ellenére kitartott a program mellett', `a program ${Math.round(m)} hónapja tart`], ['a jegybank hitele helyreállt', 'az áremelkedés már nem rontja a közhangulatot'], 0.4);
    } else if (stalled || (m > 4 && r.f() < quit)) {
      const why = stalled ? [`${m >= 48 ? 'négy' : 'két'} év alatt sem hozott érdemi eredményt (az infláció ${pct(from, 0)}-ról ${pct(e.infl, 0)}-ra változott)`] : [...(drop > 0.3 ? [`a program alatt romlott a közhangulat (elégedettség: ${Math.round(c.satisfaction)}/100, induláskor ${Math.round(L.stabS ?? c.satisfaction)}/100)`] : []), ...(slump > 0.5 ? [`mély visszaesés (növekedés: ${pct(e.growth, 1)})`] : []), ...(shaky > 0.3 ? [`ingatag kormányzás (stabilitás: ${Math.round(100 * c.stability)}/100)`] : []), ...(vote ? ['közeledő választás'] : [])];
      if (!why.length) why.push('a program politikai ára nőtt, a támogatása elfogyott');
      addShock(w, 'infl', 0.3 * Math.max(0, from - e.infl), 8, c.id, 'stabilizáció'); e.cred = Math.min(e.cred, 0.2);
      delete L.stab; delete L.stab0; delete L.stabS; L.stabEnd = w.day; L.stabBad = 1;
      tell('stabfail', `Megbukott a stabilizációs program ${inCountry(nm)}`, why, ['a kormányzat feladja a szigort, az árak újra megugranak', 'a következő kísérletnek kisebb a hitele: tovább kell rá várni'], -0.4);
    }
    return;
  }
  if (w.day - (L.stabEnd ?? -1e6) < (L.stabBad ? 1500 : 900)) return;
  const fresh = w.day - c.govSince < 730, h = (0.008 + 0.03 * need) * (fresh ? 2.2 : 1) * clamp(0.4 + c.stability, 0.4, 1.2);
  if (r.f() >= h) return;
  // a program két eszköze: a várakozások horgonya (a hitel alsó korlátja, lásd fent) és az árak közvetlen fékezése (árfolyamhorgony, jövedelempolitika), amely a közbizalommal arányos
  L.stab = w.day; L.stab0 = e.infl; L.stabS = c.satisfaction; addShock(w, 'demand', -0.012 * (0.5 + need), 10, c.id, 'stabilizáció'); addShock(w, 'infl', -0.5 * (e.infl - floor) * clamp(0.4 + e.trust, 0.4, 1), 18, c.id, 'stabilizáció');
  tell('stab', `Stabilizációs program ${inCountry(nm)}`, [`az infláció ${pct(e.infl, 0)}: tartósan a kezelhető szint (${pct(floor, 0)}) felett van`, fresh ? 'a hivatalba lépés, illetve a választás utáni két évben van felhatalmazás a megszorításra' : 'a tartós áremelkedés nyomása',
    `a program hitele a közbizalomtól függ (${Math.round(100 * e.trust)}/100)`], ['szigorú pénz- és költségvetési politika: az elején visszaesés', 'ha a kormányzat kitart mellette, az infláció néhány év alatt letörhet'], -0.1);
}
/** az állampárt hatalma csak mély, tartós válságban inog meg */
export const opening = (c: Country): boolean => c.satisfaction < 24 && c.stability < 0.32;
function elect(w: World, c: Country, r: Rng, wt: number): void {
  // egypárti rendszer: nincs valódi verseny, amíg tartós válság ki nem kényszeríti a nyitást
  if (c.inst.system === 'oneparty') { c.lastElection = w.day; c.nextElection = w.day + Math.round(c.inst.lower.termMonths * 30.44); if (!opening(c)) return; openOneParty(w, c, r); return; }
  // diktatúrában a választás nem valódi verseny: a hatalom nem ezen dől el
  if (noContest(c)) { c.lastElection = w.day; c.nextElection = c.inst.rules ? nextRegular(c, w.day) : w.day + Math.round(c.inst.lower.termMonths * 30.44); return; }
  // ha a választás előtt egyik párt sem volt kormányon (megnyitás, hatalomátvétel vagy pártokon kívüli vezetés után), nincs kormánypárt, amelynek a támogatottsága bontható volna: ezt a sor kimondja
  const whyEl = (pendingWhy = electionWhy(c, leadOf(c), w.day) ?? (leadOf(c) ? undefined : ['a választás előtt egyik párt sem volt kormányon (pártokon kívüli, ideiglenes vagy katonai vezetés)', 'nincs kormánypárt, amelynek a támogatottsága okokra bontható volna: a választás a pártok első megmérettetése az új helyzetben']));
  const before: Record<string, number> = Object.fromEntries(c.parties.map((p) => [p.id, p.support])), seats0: Record<string, number> = Object.fromEntries(c.parties.map((p) => [p.id, p.seats])), wasGov = c.parties.filter((p) => p.inGov).map((p) => p.id), outGov = govOf(w, c), tl = tilt(c), sat0 = c.satisfaction;
  const e = c.inst.electoral, seats = c.inst.lower.seats, k = seatPower(e.kind), was = c.parties.filter((p) => p.inGov).sort((a, b) => b.seats - a.seats)[0]?.id;
  // (új párt nem a választás napján, sorsolásra jelenik meg: a pártrendszer megújulása az ország állapotából következik, lásd src/polity/renewal.ts)
  const raw = c.parties.map((p) => p.support * dexp(r.n(0, 0.05))), fairTop = c.parties.reduce<[string | undefined, number]>((a, p, i) => (!isResidual(p) && raw[i] > a[1] ? [p.id, raw[i]] : a), [undefined, -1])[0];
  const v = c.parties.map((p, i) => ({ id: p.id, votes: dpow(Math.max(0.001, raw[i] * (p.inGov ? tl : 1)), k) * dexp(p.bias ?? 0) * 1e6 })), th = v.reduce((a, x) => a + x.votes, 0) * (k > 1.2 ? 0 : e.threshold), ok = v.filter((x) => x.votes >= th), m = largestRemainder(ok.length ? ok : v, seats); for (const p of c.parties) { p.seats = m.get(p.id) ?? 0; p.inGov = false; }
  // a győztes a legerősebb párt: a gyűjtősor szavazata és mandátuma számít, de nem párt, ezért választást nem nyer
  const o = [...c.parties].sort((a, b) => b.seats - a.seats), top = o.find((p) => !isResidual(p)) ?? o[0], R = c.inst.rules, shares: [string, number][] = c.parties.map((p) => [p.id, p.support] as [string, number]);
  if (R?.head.by === 'college') { electCollege(w, c, r, wt, o, was, shares); afterElectionRenewal(w, c, r); return; }
  // elnöki rendszerben a végrehajtó hatalomról az elnökválasztás dönt: többség híján a két legerősebb jelölt között a többi párt szavazói (polity/regime.ts: presidentialVote);
  // az egyenlőtlen feltételek a hatalom jelöltjét az elnökválasztáson ugyanúgy segítik, mint a törvényhozási választáson
  const pv = c.inst.system === 'presidential' && !R ? presidentialVote(c, new Map(c.parties.map((p, i) => [p.id, raw[i] * (wasGov.includes(p.id) ? tl : 1)]))) : undefined;
  const fairWin = pv ? presidentialVote(c, new Map(c.parties.map((p, i) => [p.id, raw[i]])))?.win.id : fairTop;
  { const ids = pv ? lightCoalition(c, o, seats, false, pv.win) : lightCoalition(c, o, seats, c.inst.system === 'presidential' || !!R?.gov.minority); for (const p of c.parties) p.inGov = ids.has(p.id); }
  const pvWhy = pv ? `elnökválasztás: ${pv.win.short} jelöltje nyert ${pv.round2 ? `a második fordulóban (${pct(pv.share, 0)})${pv.from.length ? `; mögé álltak a következő pártok szavazói: ${pv.from.map((p) => p.short).join(', ')}` : ''}` : `az első fordulóban (${pct(pv.share, 0)})`}` : '';
  // ahol a kormányt nem a parlament adja (uralkodói kormányzás), a választás a kamara összetételét változtatja meg, a kormányt nem (polity/court.ts: palaceGov)
  const lead = o.find((p) => p.inGov) ?? top, change = !palaceGov(w, c, wasGov) && lead.id !== was; c.lastElection = w.day; c.nextElection = R ? nextRegular(c, w.day) : w.day + Math.round(c.inst.lower.termMonths * 30.44) - r.int(0, 25);
  // egyenlőtlen feltételek mellett elvesztett választás: a hatalom nem mindig adja át a kormányzást (az esély az állapotból jön, lásd polity/regime.ts: annul)
  if (change && annul(w, c, outGov)) { for (const p of c.parties) { p.seats = seats0[p.id] ?? 0; p.inGov = wasGov.includes(p.id); } return; }
  c.lastContest = w.day; // K16: valódi verseny volt, és az eredménye érvényben maradt
  if (change) { c.lever.mood = 0; c.govSince = w.day; c.govNo++; delete c.leaderQ; delete c.leaderActing; delete c.leaderDoubt; c.leader = hogOf(w, c, lead.id, pv ? [pvWhy, `a törvényhozásban ${lead.short} ${lead.seats} helyet szerzett a ${seats} közül`] : [`kormányváltás a választás után: ${lead.short} a kormány vezető pártja (${lead.seats} hely a ${seats} közül)`]); c.policyStance = { fiscal: clamp(c.policyStance.fiscal * 0.2 + r.n(0, 0.6), -1, 1), reform: clamp(c.policyStance.reform * 0.2 + r.n(0, 0.6), -1, 1) }; c.satisfaction = clamp(c.satisfaction + 7, 5, 90); const kk = relKey(w.focus, c.id); if (c.id !== w.focus) w.rel[kk] = clamp((w.rel[kk] ?? 0) * 0.5 + r.n(0, 12), -100, 100); }
  const up = R ? upperAfterLower(c, shares) : '';
  record(w, c.id, { day: w.day, kind: 'lower', sim: true, seats: seatRows(c), gov: c.parties.filter((p) => p.inGov).map((p) => p.short).join(' – '), leader: c.leader, ...(whyEl || pv?.round2 ? { why: [...(whyEl ?? []), ...(pv?.round2 ? [pvWhy] : [])] } : {}) }); delete c.acc;
  if (wt > 0.3 || R) news(w, { topic: 'world', w: R ? Math.max(wt, 0.36) : wt, title: say(w.nation, r, change ? [`Kormányváltás ${inCountry(NM(c.id))}`, `Új többség ${inCountry(NM(c.id))}: ${top.short} az élen`] : [`Hivatalban maradhat a kormány ${inCountry(NM(c.id))}`, `Megerősítették a vezetést ${inCountry(NM(c.id))}`]), body: `${R ? top.short : top.name} a legerősebb párt ${top.seats} képviselői hellyel a ${seats} közül. Az ország gazdasága ${pct(c.eco.growth)}-kal ${c.eco.growth >= 0 ? 'nő' : 'változik'}, az infláció ${pct(c.eco.infl)}.${change && c.leader ? ` Az új kormányfő (kitalált szereplő) ${c.leader}.` : ''}${up}`, country: c.id, tone: 0 });
  if (change && R) spill(w, c, r);
  afterElection(w, c, r, { change, stolen: !change && tl > 1.12 && !!fairWin && !wasGov.includes(fairWin), before, wasGov, sat: sat0 });
  afterElectionRenewal(w, c, r);
}
/** Az euró bevezetése feltételekhez kötve. */
function organisations(w: World, r: Rng): void {
  // az uniós bővítés lépcsős, tanácsi döntésekhez kötött folyamat: src/diplomacy/enlarge.ts
  for (const c of Object.values(w.countries)) if (c.orgs.includes('EU') && !c.orgs.includes('EMU') && !['DNK', 'SWE'].includes(c.id) && c.eco.debt < 0.72 && c.eco.deficit < 0.031 && Math.abs(c.eco.infl - 0.021) < 0.012 && r.f() < (c.id === w.focus ? 0.05 * clamp((w.nation.policy.euro - 5) / 5, 0, 1) : 0.004)) { c.orgs.push('EMU'); addShock(w, 'premium', -0.004, 40, c.id); addShock(w, 'confidence', 0.02, 12, c.id); news(w, { topic: 'economy', w: c.id === w.focus ? 0.95 : 0.6, title: `${cap(NM(c.id))} bevezeti az eurót`, body: `Az infláció ${pct(c.eco.infl)}, a hiány ${pct(c.eco.deficit)}, az adósság ${pct(c.eco.debt, 0)}: az ország teljesítette a feltételeket.`, country: c.id, tone: 0.5 }); }
}

// --- országmodulok: választások a világ minden pontján, a saját naptáruk szerint ---
/** az alsóházzal együtt megújuló felsőház (teljes vagy lépcsőzetes megújulás a választás napján) */
function upperAfterLower(c: Country, shares: [string, number][]): string {
  const R = c.inst.rules?.upper; if (!R || (R.mode !== 'with_lower' && R.mode !== 'staggered') || !renewUpper(c, shares)) return '';
  const [g, t] = upperBalance(c, c.parties.filter((p) => p.inGov).map((p) => p.id));
  return ` ${cap(theW(c.inst.upper!.name))} ${R.mode === 'staggered' ? 'megújuló helyei után' : 'új összetételében'} a kormányoldalnak ${g} helye van a ${t} közül.`;
}
/** Elnöki rendszer rögzített naptárral: a félidős választás nem cserél elnököt; elnökválasztási évben a győztes a beiktatás napjától vezeti az országot. */
function electCollege(w: World, c: Country, r: Rng, wt: number, o: Country['parties'], was: string | undefined, shares: [string, number][]): void {
  const R = c.inst.rules!, seats = c.inst.lower.seats, presYear = c.headUntil != null && c.headUntil - w.day < 270, inc = c.parties.find((p) => p.id === was) ?? o[0];
  c.lastElection = w.day; c.lastContest = w.day; c.nextElection = nextRegular(c, w.day);
  if (!presYear) { // félidő: az elnök pártja marad a végrehajtó hatalomban
    inc.inGov = true; const up = upperAfterLower(c, shares), maj = inc.seats * 2 > seats;
    record(w, c.id, { day: w.day, kind: 'lower', sim: true, seats: seatRows(c), gov: inc.short, leader: c.leader, note: 'félidős választás' });
    news(w, { topic: 'world', w: Math.max(wt, 0.36), title: `Félidős választás ${inCountry(NM(c.id))}: ${maj ? 'az elnök pártja többségben' : 'ellenzéki többség az elnökkel szemben'}`, body: `${o[0].short} a legerősebb ${o[0].seats} képviselői hellyel a ${seats} közül. Az elnök személye nem változik.${up}`, country: c.id, tone: 0 }); return;
  }
  // elnökválasztás: a modell a pártok országos szavazatarányából, kis szórással számol
  const cand = o.filter((p) => !isResidual(p)).map((p) => ({ p, v: p.support * dexp(r.n(0, 0.06)) })).sort((a, b) => b.v - a.v), win = cand[0]?.p ?? o[0], sum = cand.reduce((a, x) => a + x.v, 0) || 1;
  const canRun = R.head.maxTerms === 0 || (c.headTerms ?? 1) < R.head.maxTerms, same = win.id === inc.id && canRun && r.bool(renominate(c, inc)), old = c.headUntil!;
  win.inGov = true; c.headParty = win.id; c.headTerms = same ? (c.headTerms ?? 1) + 1 : 1; c.headUntil = addMonths(old, c.inst.head.termMonths);
  if (!same) { c.govSince = old; c.govNo++; delete c.leaderQ; delete c.leaderActing; delete c.leaderDoubt; delete c.headQ; delete c.headActing; delete c.headDoubt; c.leader = hogOf(w, c, win.id, [win.id !== inc.id ? `elnökválasztás: ${win.short} jelöltje nyert` : canRun ? `elnökválasztás: ${win.short} új jelölttel nyert, a hivatalban lévő elnök nem indult újra` : `elnökválasztás: ${win.short} új jelölttel nyert, a hivatalban lévő elnök a megbízatások korlátja miatt nem indulhatott`], true); c.head = c.leader; if (win.id !== inc.id) { c.policyStance = { fiscal: clamp(c.policyStance.fiscal * 0.2 + r.n(0, 0.6), -1, 1), reform: clamp(c.policyStance.reform * 0.2 + r.n(0, 0.6), -1, 1) }; c.satisfaction = clamp(c.satisfaction + 7, 5, 90); const kk = relKey(w.focus, c.id); if (c.id !== w.focus) w.rel[kk] = clamp((w.rel[kk] ?? 0) * 0.5 + r.n(0, 12), -100, 100); spill(w, c, r); } }
  const up = upperAfterLower(c, shares), t = ymd(old);
  record(w, c.id, { day: w.day, kind: 'lower', sim: true, seats: seatRows(c), gov: win.short, leader: c.leader, ...(pendingWhy ? { why: pendingWhy } : {}) }); delete c.acc;
  record(w, c.id, { day: w.day, kind: 'head', sim: true, shares: cand.slice(0, 4).map((x) => [x.p.short, x.v / sum]), leader: c.leader, note: `${win.short} jelöltje; hivatalba lép: ${t.y}. ${t.m}. ${t.d}.` });
  news(w, { topic: 'world', w: Math.max(wt, 0.5), title: same ? `Újraválasztották az elnököt ${inCountry(NM(c.id))}` : `Elnökválasztás ${inCountry(NM(c.id))}: ${win.short} jelöltje nyert`, body: `${same ? 'A hivatalban lévő elnök' : `${c.leader} (kitalált szereplő)`} ${t.y} januárjában kezdi meg a megbízatását. A képviselőházban ${o[0].short} a legerősebb ${o[0].seats} hellyel a ${seats} közül.${same && c.leaderQ ? ' (Szimulált esemény.)' : ''}${up}`, country: c.id, tone: 0 });
}
/** Államfőválasztás egy másik országban: közvetlen (két forduló) vagy választógyűlés. A hivatalban lévő, újraválasztható államfő az elégedettségtől függő eséllyel marad. */
function electHead(w: World, c: Country, r: Rng, wt: number): void {
  const R = c.inst.rules!, H = R.head, title = c.inst.head.title, old = c.headUntil!, gov = c.parties.filter((p) => p.inGov), cand = c.parties.filter((p) => !isResidual(p));
  const eligible = H.maxTerms === 0 || (c.headTerms ?? 1) < H.maxTerms, stay = eligible && !!c.head && r.bool(clamp(0.4 + (c.satisfaction - 50) / 70, 0.12, 0.75));
  let party = c.headParty ?? '', note = '', sh: [string, number][] = [];
  if (!stay) {
    if (H.by === 'direct') { const l = cand.map((p) => ({ p, v: p.support * dexp(r.n(0, 0.12) + nomineeAppeal(c, p)) })).sort((a, b) => b.v - a.v), sum = l.reduce((a, x) => a + x.v, 0) || 1; sh = l.slice(0, 5).map((x) => [x.p.short, x.v / sum]); let win = l[0]?.p; if (l.length > 1 && l[0].v / sum <= 0.5) { let a = l[0].v, b = l[1].v; for (const x of l.slice(2)) { const k = x.p.inGov === l[0].p.inGov ? 0.68 : 0.32; a += x.v * 0.8 * k; b += x.v * 0.8 * (1 - k); } const t = a / (a + b) + r.n(0, 0.012); win = t >= 0.5 ? l[0].p : l[1].p; note = `második forduló: ${pct(Math.max(t, 1 - t))}`; } else note = 'az első fordulóban eldőlt'; party = win?.id ?? ''; }
    else { const g = [...gov].sort((a, b) => b.seats - a.seats)[0] ?? cand[0]; party = g?.id ?? ''; note = `${H.body ?? 'a választógyűlés'} választotta`; }
    delete c.headQ; delete c.headActing; delete c.headDoubt; c.head = headOf(w, c, party, H.neutral, [`${title}választás: ${note}`, eligible ? `a hivatalban lévő ${title} nem kapott újabb megbízatást (elégedettség: ${Math.round(c.satisfaction)}/100)` : `a hivatalban lévő ${title} a megbízatások korlátja miatt nem indulhatott`]); c.headParty = party; c.headTerms = 1;
  } else { c.headTerms = (c.headTerms ?? 1) + 1; note = 'újraválasztották'; }
  c.headUntil = addMonths(old, c.inst.head.termMonths);
  const P = c.parties.find((p) => p.id === party), t = ymd(old);
  record(w, c.id, { day: w.day, kind: 'head', sim: true, shares: sh.length ? sh : undefined, leader: c.head, note: `${note}${P && !stay ? `; ${P.short} jelöltje` : ''}; hivatalba lép: ${t.y}. ${t.m}. ${t.d}.` });
  news(w, { topic: 'world', w: Math.max(wt, 0.36), title: stay ? `Újraválasztották ${theW(rag(title, 't'))} ${inCountry(NM(c.id))}` : `Új ${title} ${inCountry(NM(c.id))}`, body: stay ? `${cap(theW(title))} újabb megbízatást kapott.${c.headQ ? ' (Szimulált esemény.)' : ''}` : `${c.head} (kitalált szereplő)${P ? `, ${theW(P.short)} jelöltje` : ''} lesz ${theW(title)}: ${note}. A megbízatás ${t.y}. ${t.m}. ${t.d}-án kezdődik.`, country: c.id, tone: 0 });
  // az államfő feloszlathatja az alsóházat, ha a kormány más oldalon áll (félelnöki rendszer)
  if (!stay && H.dissolves && P && !P.inGov && c.nextElection - old > 200 && r.bool(0.8)) { c.nextElection = snapDay(R, old + 3, 30); news(w, { topic: 'world', w: Math.max(wt, 0.36), title: `Feloszlatás várható ${inCountry(NM(c.id))}: az új elnök többséget keres`, body: `${R.gov.dissolveText ?? 'Az államfő feloszlatja az alsóházat.'} A választás az elnök hivatalba lépése után lesz.`, country: c.id, tone: -0.1 }); }
}
/** előrehozott választás más országban: a kormányfő kedvező helyzetben (ahol megteheti), vagy kormányválság */
function earlyAbroad(w: World, c: Country, r: Rng, wt: number): boolean {
  const R = c.inst.rules!, left = c.nextElection - w.day, since = w.day - c.lastElection, term = c.inst.lower.termMonths * 30.44; if (R.cal.early === 'none' || left < 200 || since < 300) return false;
  const gov = c.parties.filter((p) => p.inGov), crisis = c.stability < 0.6 && r.f() < 0.006 * (1 - c.stability) * (gov.length > 2 ? 2 : 1);
  const lead = [...gov].sort((a, b) => b.support - a.support)[0], chance = R.cal.early === 'pm' && since > 0.55 * term && !!lead && c.satisfaction > 54 && r.f() < 0.06;
  if (!crisis && !chance) return false;
  c.nextElection = snapDay(R, w.day);
  news(w, { topic: 'world', w: Math.max(wt - 0.04, 0.34), title: crisis ? `Kormányválság ${inCountry(NM(c.id))}: előrehozott választás jön` : `Előrehozott választás ${inCountry(NM(c.id))}`, body: crisis ? 'A kormánytöbbség felbomlott.' : R.gov.dissolveText ?? 'A kormányfő a ciklus vége előtt kér új felhatalmazást.', country: c.id, tone: crisis ? -0.3 : 0 });
  return true;
}
/** Kormányváltás továbbgyűrűzése: a legfontosabb kereskedelmi partnerek üzleti bizalma megrezzen, a kétoldalú viszony újrarendeződik. */
function spill(w: World, c: Country, r: Rng): void {
  for (const [id, share] of c.partners.slice(0, 5)) { const q = w.countries[id]; if (!q || share < 0.04) continue; addShock(w, 'confidence', (r.bool(0.5) ? 1 : -1) * Math.min(0.012, 0.08 * share), 5, id); if (id !== w.focus) { const k = relKey(c.id, id); w.rel[k] = clamp((w.rel[k] ?? 0) * 0.7 + r.n(0, 6), -100, 100); } }
}
/** Napi lépés: a modullal rendelkező országok a szabály szerinti napon választanak alsóházat, felsőházat és államfőt, a játszott országtól függetlenül. */
export function stepElections(w: World): void {
  let r: Rng | null = null;
  // az archívum kezdő sorai: az első napon, amíg a kezdő összetétel még érintetlen
  // (minden országnak: a később, az első választáskor készülő kezdő sor már a választás utáni összetételt mutatná)
  for (const id in w.countries) if (!w.archive?.[id]) (w.archive ??= {})[id] = [startRow(w.countries[id], w.start)];
  for (const c of Object.values(w.countries)) {
    const R = c.inst.rules; if (!R || isNation(w, c.id) || (c.id === 'USA' && (usOn(w) || usIdle(w)))) continue; // a mély modell amerikai választásait a src/usa viszi, a felfüggesztés utáni elsőt is
    const head = R.head.by !== 'hereditary' && R.head.by !== 'college' && c.headUntil != null && w.day === headDay(R, c.headUntil), lower = w.day === c.nextElection && c.inst.lower.elected, upper = c.upper?.next === w.day;
    if (!head && !lower && !upper) continue;
    r ??= rngOf(w, 'elections'); const wt = weightOf(w, c.id);
    if (lower) elect(w, c, r, wt);
    if (head) electHead(w, c, r, wt);
    if (upper) { const sh = c.parties.map((p) => [p.id, p.support * dexp(r!.n(0, 0.05))] as [string, number]); renewUpper(c, sh); c.upper!.next = nextUpper(R, w.day) ?? undefined; const [g, t] = upperBalance(c, c.parties.filter((p) => p.inGov).map((p) => p.id)); record(w, c.id, { day: w.day, kind: 'upper', sim: true, seats: upperRows(c), note: 'részleges megújulás' }); news(w, { topic: 'world', w: Math.max(wt - 0.06, 0.32), title: `Felsőházi választás ${inCountry(NM(c.id))}`, body: `${cap(theW(c.inst.upper!.name))} megújuló helyei után a kormányoldalnak ${g} helye van a ${t} közül.`, country: c.id, tone: 0 }); }
    if (lower && c.upper && (R.upper?.mode === 'with_lower' || R.upper?.mode === 'staggered')) record(w, c.id, { day: w.day, kind: 'upper', sim: true, seats: upperRows(c), note: R.upper.mode === 'staggered' ? 'részleges megújulás' : undefined });
  }
}

/** A hatalom erőszakos átvételének két ága; igaz, ha bekövetkezett. */
function breakdown(w: World, c: Country, r: Rng): boolean {
  // katonai hatalomátvétel autoriter rendszerben: a következményeket, az okokat és az új vezetőt a hatalmi kör modellje adja (polity/court.ts); demokráciában és hibrid rendszerben a kockázat a fragile szerint alakul
  if (c.stability < 0.22 && (c.pol?.regime ?? 4) >= 3 && r.f() < 0.012 * (0.4 - c.stability) * 5 * coupFactor(c) * armyFactor(c)) { militaryCoup(w, c, r); return true; }
  return fragileCoup(w, c); // a polgári kormányzás összeomlása gyenge intézményű, válságban lévő demokráciában vagy hibrid rendszerben (polity/regime.ts: fragile)
}
/** A polgári kormányzás összeomlása (katonai hatalomátvétel) választási demokráciában vagy hibrid rendszerben: az esély az állapotból következik (polity/regime.ts: fragile), a saját véletlenfolyamán. */
function fragileCoup(w: World, c: Country): boolean {
  const f = fragile(w, c); if (f.h <= 0) return false; const r = rngOf(w, 'fragile');
  if (r.f() >= Math.min(FRAGILE_MAX, f.h * armyFactor(c))) return false;
  militaryCoup(w, c, r, f.why, 'coup:frag'); return true;
}
