/**
 * Összekapcsolás a Global Political Simulator 2.0 világával.
 *
 * Ez a fájl az integrációs felület. Három dolgot tud, és semmi mást:
 *   1. contextFromGps – a GPS világállapotából egy ország környezetét (Ctx) képezi a zenei intézmények számára;
 *   2. feedbackToGps – a zenei intézmények éves, országonkénti összesítőjét (Feedback) a GPS gazdasági modelljébe vezeti vissza;
 *   3. linkedTick – a két világot napról napra együtt lépteti, közös naptárral és közös mentéssel.
 *
 * A GPS forrását nem módosítja: csak annak nyilvános belépési pontjait hívja (newGame, tick, addShock, relation), és csak olvas a világállapotból.
 * A zenei szimuláció (src/sim) semmit sem tud a GPS-ről: a környezetet a Ctx-en keresztül kapja, ezért önállóan is ugyanúgy működik
 * (ott a saját környezeti modellje, a stepOwnContext tölti ki ugyanezeket a mezőket).
 *
 * Az átszámítási szabályok modellfeltevések; mindegyik itt, egy helyen olvasható.
 */
import { newGame } from '../../../political-simulator/src/game/newgame.ts';
import { tick as gpsTick } from '../../../political-simulator/src/game/tick.ts';
import { addShock } from '../../../political-simulator/src/game/context.ts';
import { relation as gpsRelation } from '../../../political-simulator/src/world/diplomacy.ts';
import { D, I } from '../../../political-simulator/src/polity/dims.ts';
import { SCENARIOS } from '../../../political-simulator/src/institutions/modules/hungary.ts';
import type { Country, World } from '../../../political-simulator/src/world/types.ts';
import { clamp, ymd } from '../engine/index.ts';
import { econOf, relKey } from '../sim/context.ts';
import { chron } from '../sim/core.ts';
import { newWorld, type NewGame as ZmNewGame } from '../sim/newgame.ts';
import { tick as zmTick } from '../sim/tick.ts';
import type { Ctx, MWorld } from '../sim/types.ts';

export const LINK_FORMAT = 1;
/** A politikai szimuláció választható kezdőpontjai (a GPS magyar forgatókönyvei). */
export const LINK_SCENARIOS: { id: string; label: string; start: string }[] = SCENARIOS.map((s) => ({ id: s.id, label: s.label, start: s.start }));
/** Az összekapcsolás kezdőnapján rögzített viszonyítási alap országonként: ehhez képest számolódnak az indexek. */
export interface LinkBase { prices: number; young: number; culture: number; university: number; fb?: [number, number, number] }
/** Egy visszahatás naplósora: mit adott át a zenei világ a politikainak. */
export interface LinkEcho { day: number; iso: string; human: number; trust: number; confidence: number }
/** A közös mentés: a két világállapot egymás mellett, a kapcsolat saját adataival. */
export interface Linked { format: number; zm: MWorld; gps: World; base: Record<string, LinkBase>; echo: LinkEcho[] }
export interface LinkOpts extends Omit<ZmNewGame, 'year'> { /** a GPS kezdőpontja (forgatókönyv-azonosító), alapértelmezés: a legfrissebb magyar kezdőpont */ scenario?: string; /** a GPS kiemelt országa */ country?: string }

const r3 = (x: number): number => Math.round(x * 1000) / 1000;
/** A kormányon lévő pártok mandátummal súlyozott politikai profilja (a GPS 11 dimenziójában); profil híján semleges. */
function govProfile(c: Country): number[] {
  const G = c.parties.filter((p) => p.inGov && p.ideo), v = new Array(11).fill(0.5), w = G.reduce((a, p) => a + Math.max(1, p.seats), 0); if (!G.length) return v;
  for (let k = 0; k < v.length; k++) v[k] = G.reduce((a, p) => a + Math.max(1, p.seats) * (p.ideo!.v[k] ?? 0.5), 0) / w;
  return v;
}
/**
 * GPS → zenei világ: egy ország környezete. Szabályok (modellfeltevések):
 *  - kormány: a GPS kormányának sorszáma és hivatalba lépése;
 *  - a kormány viszonya a kultúrához és a felsőoktatáshoz: a kormánypártok profiljából (a piacpárti gazdaságpolitika kevesebb állami kiadást,
 *    a nemzeti irány több kulturális támogatást jelent); kulturális nyitottság: a szabadságpárti, progresszív és jogállami irányból;
 *  - infláció, növekedés, árszint: közvetlenül a GPS gazdasági modelljéből;
 *  - költségvetési keretek: a kiemelt országban a GPS két szakpolitikai változójából (kulturális támogatás, felsőoktatás és kutatás),
 *    a többi országban a kormány irányából és a konjunktúrából (ugyanazzal a képlettel, mint az önálló módban);
 *  - felsőoktatási autonómia: az állami intézmények autonómiája és a civil szféra mozgástere; kulturális szabadság: sajtó, civil szféra, jogok;
 *  - nemzetközi nyitottság: a kulturális szabadság és az ország átlagos viszonya a többi akadémiai országgal;
 *  - demográfia: a fiatal korosztály létszáma a kezdőnaphoz képest.
 */
export function contextFromGps(w: World, iso: string, prev: Ctx, base: LinkBase, others: readonly string[]): Ctx {
  const c = w.countries[iso]; if (!c) return prev;
  const g = govProfile(c), ind = c.pol?.i, n = iso === w.focus ? w.nation : null, e = c.eco;
  const cult = clamp(-1.2 * (g[D.econ] - 0.5) + 0.6 * (g[D.nat] - 0.5), -1, 1), edu = clamp(-1.4 * (g[D.econ] - 0.5) - 0.4 * (g[D.pop] - 0.5), -1, 1), lib = clamp(0.5 * (1 - g[D.auth]) + 0.3 * (1 - g[D.soc]) + 0.2 * g[D.law], 0.05, 0.95);
  const freedom = ind ? clamp((ind[I.press] + ind[I.civil] + ind[I.rights]) / 3, 0.02, 0.98) : prev.freedom, auton = ind ? clamp(0.6 * ind[I.auton] + 0.4 * ind[I.civil], 0.02, 0.98) : prev.auton;
  const rel = others.filter((o) => o !== iso && w.countries[o]).map((o) => gpsRelation(w, iso, o)), meanRel = rel.length ? rel.reduce((a, b) => a + b, 0) / rel.length : 20, open = clamp(0.2 + 0.5 * freedom + 0.003 * meanRel, 0.02, 0.98);
  const lag = Math.max(0, e.infl - 0.04) * 1.4;
  const tC = n && base.culture > 0 ? clamp((n.policy.culture ?? base.culture) / base.culture + 1.2 * (e.growth - 0.02) - lag, 0.4, 1.8) : clamp(1 + 0.22 * cult + 2.2 * (e.growth - 0.02) - lag, 0.5, 1.5);
  const tE = n && base.university > 0 ? clamp((n.policy.university ?? base.university) / base.university + 1.0 * (e.growth - 0.02) - lag, 0.4, 1.8) : clamp(1 + 0.18 * edu + 1.8 * (e.growth - 0.02) - lag, 0.55, 1.45);
  return {
    ...prev, iso, src: 'gps', gov: c.govNo, govSince: c.govSince, cult: r3(cult), edu: r3(edu), lib: r3(lib), infl: e.infl, growth: e.growth, price: prev.price * (1 + e.infl / 12),
    cultB: prev.cultB + (tC - prev.cultB) / 12, eduB: prev.eduB + (tE - prev.eduB) / 12, auton: r3(auton), freedom: r3(freedom), open: r3(prev.open + (open - prev.open) / 6),
    youth: base.young > 0 ? clamp((c.demo.pop * c.demo.y) / base.young, 0.4, 1.8) : prev.youth,
  };
}
const baseOf = (w: World, iso: string): LinkBase => { const c = w.countries[iso], n = iso === w.focus ? w.nation : null; return { prices: c.eco.prices, young: c.demo.pop * c.demo.y, culture: n?.policy.culture ?? 0, university: n?.policy.university ?? 0 }; };
/** Havi lépés: a zenei világ minden olyan országa, amely a GPS világában is létezik, onnan kapja a környezetét; a változásokról krónikabejegyzés készül. */
export function applyGpsContext(L: Linked): void {
  const m = L.zm, w = L.gps, isos = Object.keys(m.ctx);
  for (const iso of isos) {
    if (!w.countries[iso]) continue; const prev = m.ctx[iso], base = (L.base[iso] ??= baseOf(w, iso)), next = contextFromGps(w, iso, prev, base, isos), name = econOf(iso).name;
    if (prev.src === 'gps' && next.gov !== prev.gov) chron(m, 'ctx', `${name}: kormányváltás a politikai szimulációban${w.countries[iso].leader ? ` (kormányfő: ${w.countries[iso].leader})` : ''}. Az új kormány ${next.cult > 0.2 ? 'bővítené' : next.cult < -0.2 ? 'szűkítené' : 'szinten tartaná'} a kulturális kiadásokat${next.lib < 0.35 ? ', és szorosabb felügyeletet akar az egyetemek felett' : next.lib > 0.7 ? ', és az egyetemi önállóság híve' : ''}.`, { w: 0.6 });
    if (prev.src === 'gps' && Math.abs(next.auton - prev.auton) >= 0.04) chron(m, 'ctx', `${name}: ${next.auton < prev.auton ? 'szűkül' : 'bővül'} a felsőoktatási autonómia (a politikai szimuláció intézményi mutatói szerint ${Math.round(prev.auton * 100)} → ${Math.round(next.auton * 100)}).`, { w: 0.6 });
    m.ctx[iso] = next;
  }
  for (let a = 0; a < isos.length; a++) for (let b = a + 1; b < isos.length; b++) if (w.countries[isos[a]] && w.countries[isos[b]]) m.rel[relKey(isos[a], isos[b])] = Math.round(gpsRelation(w, isos[a], isos[b]) * 10) / 10;
}
/**
 * Zenei világ → GPS: az országos összesítő változása a kezdőnaphoz képest három gazdasági hatásként jelenik meg a GPS modelljében.
 * Az oktatási színvonal a humán tőkét, a kulturális élet élénksége a társadalmi bizalmat, a nemzetközi presztízs a befektetői és
 * nemzetközi megítélést mozdítja. A hatás szándékosan kicsi: egy ország zenei felsőoktatása a kulturális életnek fontos, a gazdaságnak
 * csekély tényezője. A hatások kétéves felezési idővel csengenek le, és évente megújulnak.
 */
export function feedbackToGps(L: Linked): void {
  const m = L.zm, w = L.gps;
  for (const [iso, fb] of Object.entries(m.feedback)) {
    const base = L.base[iso]; if (!w.countries[iso] || !base) continue; if (!base.fb) { base.fb = [fb.culture, fb.edu, fb.prestige]; continue; }
    const e: LinkEcho = { day: m.day, iso, human: r3(0.05 * (fb.edu - base.fb[1])), trust: r3(0.04 * (fb.culture - base.fb[0])), confidence: r3(0.03 * (fb.prestige - base.fb[2])) };
    if (e.human) addShock(w, 'human', e.human, 24, iso, 'zeneakadémia'); if (e.trust) addShock(w, 'trust', e.trust, 24, iso, 'zeneakadémia'); if (e.confidence) addShock(w, 'confidence', e.confidence, 24, iso, 'zeneakadémia');
    L.echo.push(e); if (L.echo.length > 400) L.echo.splice(0, 100);
  }
}
/**
 * Közös világ létrehozása. A politikai világ a választott kezdőponton indul, megfigyelő módban (magától él); a zenei világ az azt megelőző
 * tanévkezdéskor, és a saját környezeti modelljével lép előre a politikai világ kezdőnapjáig. Onnantól a két világ együtt halad.
 */
export function linkWorlds(o: LinkOpts = {}): Linked {
  const seed = o.seed ?? 'kozos', gps = newGame({ seed: seed + '/gps', mode: 'observer', country: o.country ?? 'HUN', ...(o.scenario ? { scenario: o.scenario } : {}) }), t = ymd(gps.day);
  const zm = newWorld({ ...o, seed: seed + '/zm', year: t.m >= 9 ? t.y : t.y - 1 }); zm.settings.pause = false;
  while (zm.day < gps.day) zmTick(zm);
  const L: Linked = { format: LINK_FORMAT, zm, gps, base: {}, echo: [] };
  applyGpsContext(L); chron(zm, 'ctx', `A zenei világ összekapcsolódott a politikai szimulációval (${gps.scenario}): az országok kormánya, gazdasága és intézményi mutatói mostantól onnan származnak.`, { w: 0.7 });
  return L;
}
/** Egy nap a közös világban: előbb a politikai világ lép, a hónap első napján frissül a környezet, majd a zenei világ lép; november közepén a visszahatás. */
export function linkedTick(L: Linked): void {
  if (L.gps.day <= L.zm.day) gpsTick(L.gps);
  const t = ymd(L.zm.day + 1); if (t.d === 1) applyGpsContext(L);
  zmTick(L.zm);
  if (t.m === 11 && t.d === 16) feedbackToGps(L);
}
/** A közös mentés ellenőrzése betöltéskor. */
export function isLinked(x: unknown): x is Linked { const l = x as Linked; return !!l && l.format === LINK_FORMAT && !!l.zm?.insts && !!l.gps?.countries; }
