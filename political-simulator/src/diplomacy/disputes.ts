/**
 * Kétoldalú diplomáciai viták a világ bármely két országa között.
 *
 * A vita oka a két ország helyzetéből adódik (a súrlódás mértéke nem sorsolás): nagy kétoldalú kereskedelem magas munkanélküliség mellett,
 * energiafüggés drága energia idején, nagy vándorlási áramlás, rossz viszony feszült világhelyzetben, ingatag szomszéd.
 * A véletlen csak azt dönti el, hogy a meglévő súrlódásból mikor lesz nyílt vita.
 * Fokozatok: 1 jegyzékváltás, 2 a nagykövet hazarendelése, 3 gazdasági ellenlépések (ez már a kereskedelmet is visszafogja).
 * Ha a játszott ország érintett, a kormánya dönt a válaszról (döntési helyzet); a többi vitát a felek viszonya, külpolitikai iránya,
 * a közös szervezetek és az együttműködési formátumok közvetítése alakítja.
 */
import type { Country, CountryId, Dispute, World } from '../world/types.ts';
import { relation } from '../world/diplomacy.ts';
import { clamp, dexp } from '../core/dmath.ts';
import type { Rng } from '../core/rng.ts';
import { startThread } from '../events/threads.ts';
import { isNation } from '../usa/util.ts';
import { NM, bigOnes, bump, dist, fp, intlOf, isEU, share, sideOf, tellI, uidI } from './state.ts';
import { ENERGY, FORMATS, landNb, landNbs } from './seed.ts';

/** Mekkora eséllyel lesz a világ összes súrlódásából egy hónapban nyílt vita (hangolt érték: évente nagyjából 4–8 új vita a világban). */
const HAZARD = 0.007;
export const STAGE = ['', 'jegyzékváltás', 'a nagykövet hazarendelése', 'gazdasági ellenlépések'];
export interface Friction { v: number; topic: string; what: string }
const flow = (w: World, a: CountryId, b: CountryId): number => w.intl?.flow[a + '>' + b] ?? 0;

/** A világ összes GDP-je (naponta egyszer számolva). A gyorsítótár világonként külön él: két játszma nem hathat egymásra. */
const gdpCache = new WeakMap<World, { day: number; all: number }>();
function worldGdp(w: World): number { let h = gdpCache.get(w); if (!h || h.day !== w.day) { let all = 0; for (const c of Object.values(w.countries)) all += c.eco.gdp; h = { day: w.day, all }; gdpCache.set(w, h); } return h.all; }
/** Szomszédok-e: közös szárazföldi határ, vagy egymáshoz nagyon közeli fővárosok (tengeri szomszédság). */
export const nextTo = (a: CountryId, b: CountryId): boolean => landNb(a, b) || dist(a, b) < 600;
/**
 * A súrlódás mértéke és legerősebb forrása két ország között, a világ pillanatnyi állapotából.
 * Kereskedelmi vita ott érik, ahol a kétoldalú forgalom mindkét félnek számít és mindkét gazdaság jelentős;
 * szomszédsági vita ott, ahol közös a határ, és legalább az egyik ország ingatag vagy a viszony rossz.
 */
export function friction(w: World, A: Country, B: Country): Friction {
  const G = w.global, R = relation(w, A.id, B.id), near = dist(A.id, B.id), nb = nextTo(A.id, B.id);
  const rec = !!w.intl?.crises.some((x) => x.kind === 'recession' && !x.end);
  const sA = share(w, A.id, B.id) * clamp(A.eco.expo, 0.05, 1.2), sB = share(w, B.id, A.id) * clamp(B.eco.expo, 0.05, 1.2), tb = Math.sqrt(sA * sB), press = Math.max(0, A.eco.unemp - A.eco.nairu - 0.015) + Math.max(0, B.eco.unemp - B.eco.nairu - 0.015);
  const sz = clamp(Math.sqrt(Math.min(A.eco.gdp, B.eco.gdp) / (0.004 * worldGdp(w))), 0.08, 1);
  const c: [number, string, string][] = [];
  c.push([6 * tb * sz * (1 + 30 * press) * (rec ? 1.6 : 1), 'kereskedelem', 'a védővámok és az állami támogatások']);
  for (const [E, M] of [[A, B], [B, A]]) if (ENERGY.has(E.id) && M.eco.energy.importDep > 0.35) c.push([0.5 * Math.max(0, G.energy) * M.eco.energy.importDep * dexp(-near / 3500) * sz, 'energia', 'a szállítási díjak és az energiaárak']);
  const mg = Math.max(flow(w, A.id, B.id) / (1000 * B.demo.pop), flow(w, B.id, A.id) / (1000 * A.demo.pop)); if (mg > 0.0008) c.push([60 * mg, 'vándorlás', 'a határátlépések és a visszafogadás']);
  if (R < -8) c.push([(-R / 100) * (0.5 + G.tension) * (nb ? 1 : 0.35 * sz), 'biztonság', nb ? 'a határ menti csapatmozgások' : 'a katonai jelenlét és a fegyverszállítások']);
  if (nb) { const st = Math.min(A.stability, B.stability), water = G.temp > 1.45 && landNb(A.id, B.id); c.push([0.06 + 0.5 * Math.max(0, 0.5 - st), water ? 'vízhasználat' : 'szomszédság', water ? 'egy közös folyó vízhasználata' : st < 0.4 ? 'a határ menti kisebbség jogai' : 'a határforgalom korlátozása']); }
  c.sort((x, y) => y[0] - x[0]);
  const both = (o: string): boolean => A.orgs.includes(o) && B.orgs.includes(o), sum = c.reduce((s, x) => s + x[0], 0);
  return { v: sum * clamp(1 - R / 80, 0.15, 2) * (both('EU') || both('NATO') ? 0.6 : 1), topic: c[0][1], what: c[0][2] };
}
const openOf = (w: World, a: CountryId, b: CountryId): Dispute | undefined => w.intl?.disputes.find((d) => !d.over && ((d.a === a && d.b === b) || (d.a === b && d.b === a)));
export const disputeOf = (w: World, id: string): Dispute | undefined => w.intl?.disputes.find((d) => d.id === id);

/** A megbékélés esélye a felek viszonyából, külpolitikai irányából, a közös szervezetekből és a közvetítésből. */
export function calm(w: World, d: Dispute): number {
  const A = w.countries[d.a], B = w.countries[d.b], I = intlOf(w), both = (o: string): boolean => A.orgs.includes(o) && B.orgs.includes(o);
  let med = 0; for (const f of FORMATS) { const g = I.groups[f.id]; if (g?.on && f.m.includes(d.a) && f.m.includes(d.b)) med = Math.max(med, 0.15 * g.act); }
  return clamp(0.35 + 0.004 * relation(w, d.a, d.b) + 0.15 * (fp(w, d.a) + fp(w, d.b)) + (both('EU') || both('NATO') ? 0.2 : 0) + med - 0.1 * (d.st - 1) - 0.15 * w.global.tension, 0.05, 0.9);
}
/** Kereskedelmi ügyben az uniós tagállam mögött az Unió közös kereskedelempolitikája áll: a vita felei ilyenkor az Unió és a harmadik ország. */
export function tradeSides(w: World, d: Dispute): [string, string] {
  return d.topic === 'kereskedelem' && isEU(w.countries[d.a]) !== isEU(w.countries[d.b]) ? [sideOf(w, d.a), sideOf(w, d.b)] : [d.a, d.b];
}
const sameSides = (c: { c?: string; b?: string }, x: [string, string]): boolean => (c.c === x[0] && c.b === x[1]) || (c.c === x[1] && c.b === x[0]);
const big2 = (w: World, d: Dispute): boolean => { const top = bigOnes(w, 12).map((c) => c.id), S = tradeSides(w, d); return (S[0] === 'EU' || top.includes(d.a)) && (S[1] === 'EU' || top.includes(d.b)); };

/** A vita lezárása. */
export function settle(w: World, d: Dispute, how: string, up = 7): void {
  const I = intlOf(w); d.over = w.day; d.how = how; delete d.wait; bump(w, d.a, d.b, up);
  for (const c of I.crises) if (c.kind === 'tradewar' && !c.end && sameSides(c, tradeSides(w, d))) c.end = w.day;
  for (const s of I.sanctions) if (!s.ended && s.why === 'dispute' && ((s.by === d.a && s.on === d.b) || (s.by === d.b && s.on === d.a))) s.ended = w.day;
  tellI(w, 'dispute', `Rendeződött a vita: ${NM(d.a)} és ${NM(d.b)}`, `${how} A vita tárgya ${d.what} volt, és ${Math.max(1, Math.round((w.day - d.day) / 30.4))} hónapig tartott.`, { c: [d.a, d.b], pair: true, tone: 0.4 });
}
/** A vita eggyel magasabb fokozatba lép. */
export function escalate(w: World, d: Dispute): void {
  const I = intlOf(w); if (d.st >= 3) return; d.st++; bump(w, d.a, d.b, d.st === 2 ? -8 : -10);
  const S = tradeSides(w, d), euSide = S[0] === 'EU' || S[1] === 'EU';
  if (d.st === 3 && big2(w, d) && !I.crises.some((c) => c.kind === 'tradewar' && !c.end && sameSides(c, S))) {
    I.crises.push({ id: uidI(I, 'cr'), kind: 'tradewar', c: S[0], b: S[1], day: w.day });
    tellI(w, 'crisis', `Kereskedelmi háború: ${NM(S[0])} és ${NM(S[1])}`, `A két nagy gazdaság kölcsönös vámokat és kiviteli korlátozásokat vezetett be; a vita tárgya ${d.what}${euSide ? ` (a vita ${NM(isEU(w.countries[d.a]) ? d.a : d.b)} ügyéből indult)` : ''}. A lépések mindkét fél kivitelét visszafogják, és a világkereskedelmet is lassítják.`, { c: [S[0], S[1], d.a, d.b], w: 0.62, tone: -0.6 });
  } else tellI(w, 'dispute', d.st === 2 ? `${NM(d.a)} hazarendelte nagykövetét: mélyül a vita (${NM(d.b)})` : `Gazdasági ellenlépések: ${NM(d.a)} és ${NM(d.b)}`, d.st === 2 ? `A jegyzékváltás nem hozott megoldást; a vita tárgya ${d.what}.` : `A felek korlátozzák egymás áruinak és szolgáltatásainak forgalmát; a vita tárgya ${d.what}. A kétoldalú kereskedelem visszaesik.${euSide ? ' A tagállam ügyében az Unió közös kereskedelempolitikája lép, ezért a korlátozások kisebb mértékben a többi tagállam forgalmát is érintik.' : ''}`, { c: [d.a, d.b], pair: true, tone: -0.5 });
}

/** Új vita megnyitása (a játszott ország esetén a kormánya döntési helyzetet kap). */
export function openDispute(w: World, a: CountryId, b: CountryId, f: Friction, r: Rng): Dispute {
  const I = intlOf(w), d: Dispute = { id: uidI(I, 'di'), a, b, topic: f.topic, what: f.what, st: 1, day: w.day, next: w.day + r.int(25, 50) };
  I.disputes.push(d); bump(w, a, b, -5);
  tellI(w, 'dispute', `Diplomáciai vita: ${NM(a)} és ${NM(b)}`, `A két kormány jegyzéket váltott; a vita tárgya ${f.what}.`, { c: [a, b], pair: true, tone: -0.3, quiet: isNation(w, a) || isNation(w, b) });
  if (isNation(w, a) || isNation(w, b)) { d.wait = true; startThread(w, 'dispute', { data: { id: d.id } }); }
  return d;
}

/** Havi lépés: a futó viták sorsa és új viták a súrlódásból. */
export function stepDisputes(w: World, r: Rng): void {
  const I = intlOf(w);
  for (const d of I.disputes) {
    if (d.over) continue; const A = w.countries[d.a], B = w.countries[d.b]; if (!A || !B) { d.over = w.day; continue; }
    if (w.wars.some((x) => x.intensity > 0 && ((x.a === d.a && x.b === d.b) || (x.a === d.b && x.b === d.a)))) { d.over = w.day; d.how = 'A vita fegyveres konfliktussá vált.'; delete d.wait; continue; }
    // a játszott ország vitáját a kormány döntési helyzete viszi, amíg az tart
    if (d.wait) { if (w.nation.threads.some((t) => t.kind === 'dispute' && t.data.id === d.id && !t.over)) continue; delete d.wait; d.next = w.day + 30; }
    if (d.next > w.day) continue;
    const c = calm(w, d), esc = clamp(0.08 + 0.3 * Math.max(0, -relation(w, d.a, d.b) / 100) + 0.12 * w.global.tension, 0.03, 0.4), u = r.f(); // a legtöbb vita csendben rendeződik; elmérgesedni ott szokott, ahol a viszony eleve rossz
    const tired = d.st >= 3 ? Math.min(0.3, 0.06 * (w.day - d.day) / 365) : 0; // a tartós gazdasági ellenlépések mindkét félnek egyre többe kerülnek
    if (u < 0.6 * c + tired) settle(w, d, d.st >= 3 ? 'A felek visszavonták a korlátozásokat, és vegyes bizottságot állítottak fel.' : 'A két külügyminisztérium megegyezett a nyitott kérdésekről.');
    else if (u > 1 - esc && d.st < 3) { escalate(w, d); d.next = w.day + r.int(30, 70); }
    else if (w.day - d.day > 540 && d.st < 3) { d.over = w.day; d.how = 'A vita megoldás nélkül elcsendesedett.'; }
    else d.next = w.day + r.int(30, 60);
  }
  // új viták: szárazföldi szomszédok, a legfontosabb kereskedelmi partnerek és a legnagyobb gazdaságok egymás közt (törpeállamok nélkül)
  if (I.disputes.filter((d) => !d.over).length < 12) {
    const ok = (c: Country | undefined): c is Country => !!c && (c.demo.pop >= 0.4 || c.id === w.focus);
    const cs = Object.values(w.countries).filter(ok).sort((x, y) => (x.id < y.id ? -1 : 1)), top = bigOnes(w, 12).map((c) => c.id), seen = new Set<string>(), cand: [CountryId, CountryId, Friction][] = [];
    for (const A of cs) for (const b of [...landNbs(A.id), ...A.partners.slice(0, 4).map((x) => x[0]), ...(top.includes(A.id) ? top : [])]) {
      const B = w.countries[b]; if (!ok(B) || b === A.id) continue; const k = A.id < b ? A.id + '|' + b : b + '|' + A.id; if (seen.has(k)) continue; seen.add(k);
      if (openOf(w, A.id, b) || I.disputes.some((d) => d.over && w.day - d.over < 730 && ((d.a === A.id && d.b === b) || (d.a === b && d.b === A.id))) || w.wars.some((x) => x.intensity > 0 && [x.a, x.b].includes(A.id) && [x.a, x.b].includes(b))) continue;
      const f = friction(w, A, B); if (f.v > 0.06) cand.push([A.id, b, f]);
    }
    const tot = cand.reduce((s, x) => s + x[2].v, 0);
    // a súrlódás összege adja meg, mekkora eséllyel tör ki a hónapban vita; hogy hol, azt a párok súrlódása súlyozza
    I.m.fr = Math.round(tot * 100) / 100;
    for (let i = 0; i < 2; i++) if (cand.length && r.f() < clamp(HAZARD * tot, 0, 0.4)) { const x = r.weighted(cand, (q) => q[2].v * q[2].v)!; if (!openOf(w, x[0], x[1]) && I.disputes.filter((d) => !d.over).length < 12) openDispute(w, x[0], x[1], x[2], r); }
  }
  if (I.disputes.length > 160) I.disputes = I.disputes.filter((d) => !d.over || w.day - d.over < 2200);
}
