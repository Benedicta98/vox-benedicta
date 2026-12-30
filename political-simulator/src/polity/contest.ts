/**
 * A kormányoldal és az intézmények viszonya nem egyenletes sodródás, hanem vitatott, kimenetelében nyitott politikai küzdelmek sora.
 *
 * Korábban a mutatók minden hónapban ugyanazzal a képlettel közeledtek ahhoz a szinthez, amelyet a kormányoldal elkötelezettsége kijelölt. Ebből két hiba
 * következett: ugyanaz az ország minden játszmában ugyanazt az utat járta be (a kiinduló adatokból a pálya előre kiszámítható volt), és a változás mindenütt
 * lassú és egyenletes volt, holott a dokumentált múltban az intézmények az országok többségében alig mozdulnak, néhányban viszont néhány év alatt nagyot.
 *
 * Most a szándék (a régi képlet szerinti havi elmozdulás) csak a hajlamot adja:
 *  – átalakítás nélkül a mutatók csak lassan szivárognak a kormányoldal szándéka felé (IDLE);
 *  – a kormányoldal időnként átalakításba kezd egy területen (igazságszolgáltatás, nyilvánosság, választási szabályok, a végrehajtó hatalom ellensúlyai): az esély a szándék
 *    erejével arányos, gyenge szándék mellett egy cikluson belül többnyire el sem indul; hogy melyik területen, az is a szándék erejével arányos esély, nem előre eldöntött sorrend;
 *  – az átalakítás sorsa az erőviszonyokon múlik (mandátumarány, a kormányzás ideje, az intézmények ellenállása, uniós tagság, tiltakozó mozgósítás), de nem dől el előre:
 *    elbukhat a bíróságon, a koalíción belül vagy az utcán. A bukásnak ára van (erősödő mozgósítás, a kormány megítélése romlik), és a kormány azon a területen évekig
 *    nem próbálkozik újra (más területen igen);
 *  – ha sikerül, az érintett mutatók néhány év alatt gyorsan változnak (BOOST), amíg az átalakítás tart, vagy amíg a kormány meg nem bukik.
 * Ugyanez érvényes a helyreállításra: a reformot vétószereplők, alkotmányos küszöbök és koalíciós viták akaszthatják meg. Ami viszont a kormány magatartásán múlik
 * (a sajtó, a civil szervezetek és az ellenzék zaklatása, a jogok tiszteletben tartása, a választások lebonyolítása), ahhoz nem kell reform: az a kormányváltás után
 * magától, gyorsan rendeződik (SOFT).
 *
 * Hatalomféltő átalakítás. A dokumentált múltban (V-Dem, 2000–2025; a játék indexével) a választási demokráciákban és a hibrid rendszerekben országonként és évtizedenként
 * 0,3–0,4 nagy romlás (öt éven belül legalább 0,1) és 0,2–0,3 nagy javulás történt, és ezek többsége nem abból fakadt, hogy más elvi alapállású párt került kormányra:
 * hivatalban lévő kormányok tágították a saját mozgásterüket. Ezért a kormányoldal a kiinduló szinthez mért szándék nélkül is belefoghat egy terület átalakításába. Az esély az
 * állapotból jön (regime.ts): annál nagyobb, minél gyengébben elkötelezett a kormányoldal a korlátok iránt, minél nagyobb az ereje, minél gyengébb az intézményi ellenállás,
 * minél inkább fenyegeti a bukás vagy válság, és minél több a leépíthető; erősen elkötelezett kormányoldalnál gyakorlatilag nulla. Ha sikerül, a terület mutatói a meglévő
 * szintjükkel arányosan esnek (RATE; annál kevésbé, minél elkötelezettebb a kormányoldal a korlátok iránt), és a siker felbátorít: a következő években nagyobb eséllyel jön újabb terület (MOM). A bukás lezárja a területet és megtöri a lendületet.
 *
 * Reformlendület. Ennek tükörképe: az a kormányoldal, amely a fennállónál erősebb korlátokat fogad el, a kiinduló szinthez mért szándék nélkül is reformba kezdhet. Az esély
 * szintén az állapotból jön: a kormányoldal elkötelezettsége, az, hogy mennyivel marad el a fennálló szint attól, amit elfogad, a reformot követelő mozgósítás, az uniós
 * csatlakozási folyamat, és az, hogy új kormányról van-e szó. Ha sikerül, a terület mutatói a kormányoldal által elfogadott szint felé zárkóznak (RATE_UP); a vétószereplők
 * megakaszthatják, ahogy bármely más reformot.
 *
 * Minden indulás és minden bukás naplózott esemény okokkal (számokkal) és következményekkel. A szöveg országszintű: személyt nem nevez meg, valós szereplőnek nem tulajdonít szándékot.
 * A játszott országban a mechanizmus nem működik: ott a törvényhozás a játék része, a mutatók a régi, folyamatos képlet szerint követik a kormányoldalt.
 * Saját véletlenfolyam (`contest`): a régi mentések betölthetők, a folytatásuk ettől a ponttól az új szabály szerint alakul.
 */
import type { Country, Polity, World } from '../world/types.ts';
import type { Rng } from '../core/rng.ts';
import { clamp } from '../core/dmath.ts';
import { rngOf } from '../game/context.ts';
import { inCountry, pct } from '../i18n/hungarian.ts';
import { NM } from '../diplomacy/state.ts';
import { I, NI } from './dims.ts';

/** átalakítás nélkül a szándék ennyied része érvényesül; az átalakítás területén ennyiszerese */
export const IDLE = 0.2, BOOST = 5;
/** havi szándék (a terület mutatóinak összege), amely mellett az átalakítás elindulásának havi esélye a legnagyobb (H0) */
const FULL = 0.004, H0 = 0.1;
/** hatalomféltő átalakítás: a terület mutatóinak havi arányos esése (az erőviszonyoktól függő mélységgel szorozva), és a siker utáni lendület szorzója és ideje (nap) */
export const RATE = 0.03, MOM = 7, MOM_DAYS = 1100;
/** reformlendület: a terület mutatói havonta a kormányoldal által elfogadott szinttől való elmaradásuk ekkora részével emelkednek (a többség nagyságától függő mélységgel szorozva) */
export const RATE_UP = 0.05;
/** a kormány magatartásán múló mutatók: a helyreállításukhoz nem kell reform */
export const SOFT = new Set<number>([I.press, I.civil, I.opp, I.rights, I.elect]);
interface Area { key: string; ks: number[]; down: string; up: string; downFx: string; upFx: string }
export const AREAS: Area[] = [
  { key: 'just', ks: [I.courts, I.checks], down: 'a bíróságok és az alkotmányos ellensúlyok átalakítása', up: 'igazságügyi reform: a bíróságok függetlenségének és az ellensúlyoknak a megerősítése', downFx: 'gyengül a bíróságok függetlensége és a végrehajtó hatalom ellenőrzése', upFx: 'erősödik a bíróságok függetlensége és a végrehajtó hatalom ellenőrzése' },
  { key: 'media', ks: [I.press, I.civil], down: 'a sajtó és a civil szervezetek mozgásterének szűkítése', up: 'a sajtószabadság és a civil szervezetek mozgásterének helyreállítása', downFx: 'szűkül a nyilvánosság és a civil szervezetek tere', upFx: 'tágul a nyilvánosság és a civil szervezetek tere' },
  { key: 'vote', ks: [I.elect, I.opp], down: 'a választási szabályok és az ellenzék jogainak átírása', up: 'választási reform: tisztább verseny és erősebb ellenzéki jogok', downFx: 'a választási verseny a hivatalban lévők felé billen', upFx: 'kiegyenlítettebb választási verseny' },
  { key: 'exec', ks: [I.parl, I.auton, I.rights], down: 'a végrehajtó hatalom megerősítése a törvényhozással és a független szervekkel szemben', up: 'a törvényhozás és a független intézmények megerősítése', downFx: 'gyengül a törvényhozás és a független szervek súlya', upFx: 'erősödik a törvényhozás és a független szervek súlya' },
];
const AOF = new Array<number>(NI).fill(-1); AREAS.forEach((a, i) => { for (const k of a.ks) AOF[k] = i; });
const p100 = (x: number): string => `${Math.round(100 * x)}/100`;
export interface ContestIn { /** a régi képlet szerinti havi elmozdulás mutatónként (véletlen tag nélkül) */ base: number[]; /** a kormányoldal neve, mandátumaránya, ereje (0,15…1,5), az ellenállás (0…0,85) */ names: string; share: number; power: number; resist: number;
  /** a kormányoldal elkötelezettsége (a két mérce átlaga) és az uniós tagság fékező hatása */ commit: number; eu: number; /** a kitalált kormányfő irányvonalából eredő ok, ha az átalakítás irányába mutat */ hog?: string; hd?: number;
  /** a hatalomféltő átalakítás havi esélye (az állapotból számolva; 0, ha nem jön szóba) és az okai */ opp?: number; oppWhy?: string[];
  /** a reformlendület havi esélye, az okai, és a kormányoldal által elfogadott szint mutatónként */ ref?: number; refWhy?: string[]; tgt?: number[] }
export interface ContestOut { /** a szándékból mutatónként ennyi érvényesül */ mult: number[]; /** a hatalomféltő átalakítás (≤ 0), illetve a reformlendület (≥ 0) közvetlen havi hatása mutatónként */ extra: number[] }

/**
 * Havi lépés: a futó átalakítás nyilvántartása, új átalakítás indulása vagy bukása. Visszaadja, hogy a szándékból mutatónként mennyi érvényesül ebben a hónapban,
 * és a hatalomféltő átalakítás közvetlen hatását. `log` a rezsimmodul naplózója (körkörös import nélkül adjuk át).
 */
export function contest(w: World, c: Country, o: ContestIn, log: (e: { k: string; t: string; why: string[]; fx: string[] }, weight: number, tone: number) => void): ContestOut {
  const P = c.pol as Polity, gn = c.govNo, day = w.day, mult = new Array<number>(NI).fill(IDLE), extra = new Array<number>(NI).fill(0), out = { mult, extra };
  // amit egy kormány a saját hatalma védelmében maga épített le, azt nem ő állítja helyre: azon a területen, amíg hivatalban van, a helyreállítás szünetel (kormányváltáskor megszűnik).
  // Enélkül ugyanaz a kormány felváltva szűkített és lazított, a rezsimbesorolás pedig egy–két évente oda-vissza váltott.
  if (P.cs && P.cs.gn !== gn) delete P.cs; const own = new Set<number>(); if (P.cs) for (const a of P.cs.a) for (const k of AREAS[a].ks) own.add(k);
  for (const k of SOFT) if (o.base[k] > 0) mult[k] = 1;
  for (const k of own) if (o.base[k] > 0) mult[k] = 0;
  if (P.cg && (P.cg.gn !== gn || day >= P.cg.until)) { if (P.cg.o && P.cg.gn === gn) P.cm = { gn, until: day + MOM_DAYS, o: P.cg.o }; delete P.cg; }
  if (P.cb && P.cb.gn !== gn) delete P.cb; if (P.cm && (P.cm.gn !== gn || day >= P.cm.until)) delete P.cm;
  // a futó átalakítás hatása: a szándék felgyorsul a területen; a hatalomféltő átalakítás a szinttel arányosan visz le, annál mélyebbre, minél nagyobb az erőfölény;
  // a reformlendület a kormányoldal által elfogadott szint felé zárkóztat, annál gyorsabban, minél nagyobb a többség
  const gapUp = (k: number): number => Math.max(0, (o.tgt?.[k] ?? 0) - P.i[k]);
  // a hatalomféltő átalakítás mélysége a kormányoldal elkötelezettségétől is függ: aki a korlátokat nagyrészt elfogadja, az a saját hatalma védelmében is csak keveset bont le
  // (enélkül a korlátok iránt 90/100-ban elkötelezett kormányoldal ritka kísérlete ugyanakkorát vitt le, mint a korlátokat elutasítóé)
  const will = clamp(0.25 + 1.6 * (1 - o.commit / 0.92), 0.25, 1);
  const run = (): ContestOut => { const g = P.cg!, depth = clamp(0.6 + o.power - o.resist, 0.4, 1.4) * will, up = clamp(0.45 + 0.55 * (o.share / 0.6), 0.45, 1.1);
    for (const k of AREAS[g.a].ks) { if (o.base[k] * g.dir > 0) mult[k] = BOOST; if (g.o === 1) extra[k] = -RATE * depth * P.i[k]; else if (g.o === 2) extra[k] = RATE_UP * up * gapUp(k); } return out; };
  if (P.cg) return run();
  const blocked = (i: number, dir: number): boolean => (P.cb?.u[i + (dir < 0 ? '-' : '+')] ?? 0) > day || (dir > 0 && !!P.cs?.a.includes(i));
  // a szándék területenként (az a terület, ahol ez a kormány ebben az irányban nemrég elbukott, egy ideig nem jön szóba)
  const S = AREAS.map((A, i) => { let s = 0; for (const k of A.ks) s += o.base[k]; return blocked(i, s < 0 ? -1 : 1) ? 0 : s; });
  let top = 0, tot = 0; for (const s of S) { top = Math.max(top, Math.abs(s)); tot += Math.abs(s); }
  // a hatalomféltő átalakítás vonzereje területenként: ahol több a leépíthető
  const L = AREAS.map((A, i) => { const l = A.ks.reduce((s, k) => s + P.i[k], 0) / A.ks.length; return blocked(i, -1) || l < 0.08 ? 0 : l; }), lt = L.reduce((x, y) => x + y, 0);
  // a reformlendület vonzereje területenként: ahol a fennálló szint a legtöbbel marad el attól, amit a kormányoldal elfogad
  const U = AREAS.map((A, i) => (blocked(i, 1) ? 0 : A.ks.reduce((s, k) => s + gapUp(k), 0) / A.ks.length)), ut = U.reduce((x, y) => x + y, 0);
  const hGap = top > 0 ? H0 * clamp(top / FULL, 0, 1) : 0, hOpp = lt > 0 ? (o.opp ?? 0) * (P.cm?.o === 1 ? MOM : 1) : 0, hRef = ut > 0 ? (o.ref ?? 0) * (P.cm?.o === 2 ? MOM : 1) : 0;
  if (!(hGap + hOpp + hRef > 0)) return out;
  const r: Rng = rngOf(w, 'contest'), u0 = r.f(); if (!(u0 < hGap + hOpp + hRef)) return out;
  const kind = u0 < hGap ? 0 : u0 < hGap + hOpp ? 1 : 2, self = kind > 0, W = kind === 1 ? L : kind === 2 ? U : S.map(Math.abs), wt = kind === 1 ? lt : kind === 2 ? ut : tot;
  // melyik területen kezd bele: a szándék erejével (illetve a leépíthető szinttel) arányos eséllyel, nem mindig a legerősebbel (ugyanabból a helyzetből más-más úton indulhat el egy kormány)
  let a = -1, u = r.f() * wt; for (let i = 0; i < W.length; i++) { if (!W[i]) continue; a = i; u -= W[i]; if (u < 0) break; }
  const dir = kind === 1 || (kind === 0 && S[a] < 0) ? -1 : 1;
  const A = AREAS[a], lvl = A.ks.reduce((s, k) => s + P.i[k], 0) / A.ks.length, sup = A.ks.some((k) => k === I.courts || k === I.elect || k === I.checks) && o.share < 0.6;
  // az esély az erőviszonyokból: leépítésnél a kormányoldal ereje az intézmények ellenállásával szemben; helyreállításnál a többség nagysága és a mozgósítás a vétószereplőkkel szemben
  const ps = dir < 0 ? clamp(0.62 + 0.5 * (o.power - 0.6) - 1.0 * (o.resist - 0.4), 0.1, 0.95) : clamp(0.5 + 0.7 * (o.share - 0.5) + 0.25 * P.mob - (sup ? 0.15 : 0), 0.1, 0.95);
  const why = kind === 1 ? [...(o.oppWhy ?? []), ...(P.cm?.o === 1 ? ['a korábbi átalakítás sikere felbátorította'] : [])]
    : kind === 2 ? [...(o.refWhy ?? []), ...(P.cm?.o === 2 ? ['a korábbi reform sikere lendületet adott'] : [])]
    : dir < 0 ? [`a kormányoldal (${o.names}) kevesebb korlátot fogad el, mint amennyi fennáll: elkötelezettsége ${p100(o.commit)}, a terület mostani szintje ${p100(lvl)}`, `mandátumaránya ${pct(o.share, 0)}`]
    : [`a kormányoldal (${o.names}) erősebb korlátokat akar a fennállónál: elkötelezettsége ${p100(o.commit)}, a terület mostani szintje ${p100(lvl)}`, `mandátumaránya ${pct(o.share, 0)}`];
  if (o.hog && (o.hd ?? 0) * dir > 0) why.push(o.hog);
  if (r.f() < ps) {
    P.cg = { gn, a, dir, from: day, until: day + 30 * r.int(8, 24), ...(self ? { o: kind as 1 | 2 } : dir > 0 ? { o: 2 as const } : {}) };
    if (kind === 1) { const cs = (P.cs ??= { gn, a: [] }); if (!cs.a.includes(a)) cs.a.push(a); }
    why.push(dir < 0 ? `az intézményi ellenállás nem volt elég a megállításához (${p100(o.resist)})` : sup ? 'a szükséges többséget megszerezte hozzá' : 'a többsége elég hozzá');
    log({ k: dir < 0 ? 'drive-' : 'drive+', t: `${dir < 0 ? 'Átalakítás' : 'Reform'} ${inCountry(NM(c.id))}: ${dir < 0 ? A.down : A.up}`, why, fx: [dir < 0 ? A.downFx : A.upFx, 'a változás a következő egy-két évben megy végbe, ha a kormány addig hivatalban marad'] }, 0.5, dir < 0 ? -0.3 : 0.3);
    return run();
  }
  (P.cb ??= { gn, u: {} }).u[a + (dir < 0 ? '-' : '+')] = day + 30 * r.int(24, 54); delete P.cm;
  // a bukás oka: az a tényező, amelyik a legtöbbet nyomott a latban
  const R = (P.i[I.courts] + P.i[I.parl] + P.i[I.checks] + P.i[I.press] + P.i[I.civil]) / 5;
  const cause = dir < 0
    ? ([[0.55 * R, `az intézmények ellenállása: a bíróságok, a törvényhozás és a nyilvánosság megakasztotta (${p100(R)})`], [o.eu, 'az uniós tagsággal járó kötelezettségek és eljárások'], [0.25 * P.mob, `tiltakozó mozgósítás (${p100(P.mob)})`], [0.6 * clamp(0.6 - o.share, 0, 0.6), o.share < 0.5 ? `a kormányoldal kisebbségben van a törvényhozásban (${pct(o.share, 0)})` : `szűk többség (${pct(o.share, 0)})`]] as [number, string][]).sort((x, y) => y[0] - x[0])[0][1]
    : sup ? `a szükséges minősített többség hiánya (${pct(o.share, 0)})` : o.share < 0.52 ? `szűk, megosztott többség (${pct(o.share, 0)})` : 'a korábbi rendszerben kinevezett tisztségviselők és a régi szabályok ellenállása';
  if (dir < 0) { P.mob = clamp(P.mob + 0.1 * (0.3 + P.i[I.civil]), 0, 1); c.lever.mood = (c.lever.mood ?? 0) - 0.6; }
  log({ k: 'stall', t: `Elakadt ${inCountry(NM(c.id))}: ${dir < 0 ? A.down : A.up}`, why: [...why, cause], fx: [dir < 0 ? 'a kormány megítélése romlik, a tiltakozó mozgósítás erősödik' : 'a reform lekerül a napirendről', 'a kormányoldal ezen a területen évekig nem próbálkozik újra'] }, 0.45, dir < 0 ? 0.1 : -0.1);
  return out;
}
