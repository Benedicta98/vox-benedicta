/**
 * Szankciók: uniós rendszerek (egyhangú tanácsi döntés; a háború miatti rendszert hathavonta, a többit évente kell megújítani) és nemzeti rendszerek.
 *
 * A kiváltó ok mindig a világ állapota: fegyveres támadás (a háborút indító ország ellen), erőszakos hatalomváltás, vagy elmérgesedett vita.
 * A hatás a kereskedelmi szorzókon fut át (trade.ts): a célország és a küldők kivitele egyaránt csökken, a nagy energiaexportőr elleni
 * ágazati szankció a világpiaci energiaárat is megemeli. A megújítás nem automatikus: ha egyetlen tagállam nemet mond, az uniós rendszer lejár.
 * A szintek (1 célzott, 2 ágazati, 3 átfogó) a modell besorolásai, nem jogi kategóriák.
 */
import type { Country, CountryId, Dossier, Sanction, World } from '../world/types.ts';
import { relation } from '../world/diplomacy.ts';
import { noContest } from '../polity/regime.ts';
import { hostOf } from '../polity/host.ts';
import { addShock, isPlayerPm } from '../game/context.ts';
import { clamp, dexp } from '../core/dmath.ts';
import type { Rng } from '../core/rng.ts';
import { isNation } from '../usa/util.ts';
import { NM, bigOnes, bump, dist, euList, fp, intlOf, isEU, link, names, relS, share, tellI, uidI } from './state.ts';
import { ENERGY } from './seed.ts';
import { openDossier, positions, tallyText, type Tally } from './council.ts';
import { sendersOf } from './trade.ts';

export const LVL = ['', 'célzott', 'ágazati', 'átfogó'];
const active = (w: World, by: string, on: CountryId): Sanction | undefined => w.intl?.sanctions.find((s) => !s.ended && s.by === by && s.on === on);
const warOf = (w: World, s: Sanction) => w.wars.find((x) => x.intensity > 0 && x.a === s.on && (!s.ref || x.b === s.ref));
/**
 * K16: visszatért-e az ország a polgári kormányzáshoz a megadott nap óta: valódi versennyel tartott, érvényben maradt választás, vagy a hatalom átadása (polity/regime.ts: openUp, „restore”).
 * A verseny nélküli szavazás is a legutóbbi választás napját írja (world/diplomacy.ts: elect), ezért a naptári adat önmagában nem elég: a hatalomátvétel miatti szankciók így az első
 * látszatválasztáskor megszűntek. Régi mentésben a verseny napja még hiányzik: ott a legutóbbi választás számít, ha az országban most van valódi verseny.
 */
function votedAgain(w: World, T: Country, day: number): boolean {
  return (isNation(w, T.id) && !hostOf(w) /* nyitott varratnál itt is csak a valódi versennyel tartott választás számít */ ? T.lastElection : T.lastContest ?? (noContest(T) || T.pol?.tr ? -1e9 : T.lastElection)) > day;
}
const civilAgain = (w: World, T: Country, day: number): boolean => votedAgain(w, T, day) || (T.pol?.last?.restore ?? -1e9) > day;
/** Fennáll-e még a szankció oka. */
export function causeAlive(w: World, s: Sanction): boolean {
  if (s.hold) return true; const T = w.countries[s.on]; if (!T) return false;
  if (s.why === 'war') return !!warOf(w, s);
  if (s.why === 'coup') return !civilAgain(w, T, s.since) && w.day - s.since < 3650;
  return !!w.intl?.disputes.some((d) => !d.over && d.st >= 3 && ((d.a === s.by && d.b === s.on) || (d.b === s.by && d.a === s.on)));
}
/** A tagállamok átlagos álláspontja egy lehetséges ügyben: a javaslat csak akkor kerül a Tanács elé, ha van mögötte támogatás. */
function support(w: World, x: Partial<Dossier> & { kind: Dossier['kind'] }): number {
  const p = positions(w, { id: '', rule: 'unan', title: '', day: w.day, due: w.day, tries: 0, ...x } as Dossier), v = Object.values(p); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : -1;
}
/** Egy nem uniós ország hajlandósága nemzeti szankcióra a támadó ellen. */
export function nationalScore(w: World, c: Country, on: CountryId, victim?: CountryId): number {
  const V = victim ? w.countries[victim] : undefined, ally = !!V && ['NATO', 'ANZUS', 'G-7'].some((o) => c.orgs.includes(o) && V.orgs.includes(o));
  return 0.2 + (V ? 0.6 * relation(w, c.id, V.id) / 100 : 0) - 0.6 * relation(w, c.id, on) / 100 - 3 * share(w, c.id, on) * clamp(c.eco.expo, 0.05, 1.2) + 0.3 * fp(w, c.id) + (ally ? 0.4 : 0);
}

/** Új rendszer bevezetése vagy a meglévő szigorítása; a hatások a kereskedelmi szorzókon és az energiaáron jelennek meg. */
export function impose(w: World, x: { by: string; on: CountryId; lvl: number; why: Sanction['why']; ref?: CountryId; exempt?: CountryId[]; text?: string }): Sanction {
  const I = intlOf(w), old = active(w, x.by, x.on), was = old?.lvl ?? 0;
  const s: Sanction = old ?? { id: uidI(I, 'sa'), by: x.by, on: x.on, lvl: x.lvl, since: w.day, why: x.why, review: w.day + (x.by === 'EU' ? 183 : 365) };
  if (!old) { if (x.ref) s.ref = x.ref; if (x.by === 'EU' && x.why !== 'war') { s.period = 365; s.review = w.day + 365; } I.sanctions.push(s); } else { s.lvl = Math.max(s.lvl, x.lvl); s.review = w.day + (x.by === 'EU' ? s.period ?? 183 : 365); }
  if (x.exempt?.length) s.exempt = x.exempt; else delete s.exempt;
  const S = sendersOf(w, s), top = S.map((id) => w.countries[id]).sort((a, b) => b.eco.gdp - a.eco.gdp).slice(0, 8), up = s.lvl - was;
  for (const m of top) bump(w, m.id, x.on, -(2 + 3 * up));
  if (ENERGY.has(x.on) && s.lvl >= 2 && up > 0) {
    let g = 0, all = 0; for (const c of Object.values(w.countries)) { all += c.eco.gdp; if (S.includes(c.id)) g += c.eco.gdp; }
    w.global.energy = clamp(w.global.energy + 0.3 * (up / 3) * clamp(4 * (g / all), 0.15, 1), -0.55, 2.2);
    for (const id of S) { const m = w.countries[id], v = 0.04 * Math.max(0, m.eco.energy.importDep) * dexp(-dist(id, x.on) / 1800) * up; if (v > 0.002) addShock(w, 'energy', v, 18, id); }
  }
  const who = x.by === 'EU' ? 'Az Európai Unió' : NM(x.by);
  tellI(w, 'sanction', old ? `${who} szigorítja a szankciókat: ${NM(x.on)}` : `${who} ${LVL[s.lvl]} szankciókat vezet be: ${NM(x.on)}`, x.text ?? `${x.why === 'war' ? `Az ok a fegyveres támadás${x.ref ? ` (${NM(x.ref)} ellen)` : ''}.` : x.why === 'coup' ? 'Az ok az erőszakos hatalomváltás.' : 'Az ok az elmérgesedett kétoldalú vita.'} A korlátozások a két fél kereskedelmét fokozatosan visszafogják.`, { c: [x.by, x.on, ...(x.ref ? [x.ref] : [])], tone: -0.5, pair: x.by !== 'EU' });
  return s;
}
/** Egy rendszer megszüntetése. */
export function lift(w: World, s: Sanction, title: string, body: string): void {
  s.ended = w.day; delete s.hold;
  for (const m of sendersOf(w, s).slice(0, 8)) bump(w, m, s.on, 4);
  if (ENERGY.has(s.on) && s.lvl >= 2) w.global.energy = clamp(w.global.energy - 0.06, -0.55, 2.2);
  tellI(w, 'sanction', title, body, { c: [s.by, s.on], tone: 0.2 });
}

/** A Tanács döntése új uniós szankcióról vagy szigorításról. */
export function sanctionOutcome(w: World, d: Dossier, t: Tally): void {
  const I = intlOf(w), on = d.on!, why: Sanction['why'] = d.ref ? 'war' : 'coup';
  if (t.ok) { impose(w, { by: 'EU', on, lvl: d.lvl ?? 2, why, ref: d.ref, exempt: (d.lvl ?? 2) >= 2 ? t.deals : [], text: `${tallyText(w, d, t)}${t.deals.length ? ' A mentességet kapó tagállamokra enyhébb szabályok vonatkoznak.' : ''}` }); delete I.eu.last['fail:' + on]; }
  else {
    I.eu.last['fail:' + on] = (I.eu.last['fail:' + on] ?? 0) + 1;
    for (const v of t.against) { bump(w, v, on, 5); if (d.ref) bump(w, v, d.ref, -6); }
    tellI(w, 'eu', `Vétó a Tanácsban: nem lesz uniós szankció (${NM(on)})`, tallyText(w, d, t), { c: ['EU', on, ...t.against], tone: -0.4 });
  }
}
/** Vita nélküli, egyhangú döntés, amelyben a játszott ország kormánya nem kapott külön döntési helyzetet: a krónikába kerül, hír nem lesz belőle. */
const routine = (w: World, t: Tally): boolean => !t.against.length && !t.deals.length && t.you === undefined;
/** A Tanács döntése egy uniós rendszer meghosszabbításáról: egyetlen nem szavazat elég ahhoz, hogy lejárjon. */
export function renewOutcome(w: World, d: Dossier, t: Tally): void {
  const s = intlOf(w).sanctions.find((x) => x.id === d.ref); if (!s || s.ended) return;
  if (t.ok) { const per = s.period ?? 183, eased = !causeAlive(w, s) && s.lvl > 1; if (eased) s.lvl--; s.review = Math.max(s.review, w.day) + per; if (s.review - w.day > per + 60) s.review = w.day + per; const again = (s.rn ?? 0) >= 1, plain = !t.against.length && !eased; s.rn = (s.rn ?? 0) + 1; // az engedményért tartózkodó tagállam a szavazás szokásos része, a tanácsi napló rögzíti
    // a változatlan szintű, ellenszavazat nélküli meghosszabbítás az első alkalom után nem hír (a nemzetközi naplóban megmarad): ugyanaz a cím félévente ismétlődne, amíg a rendszer érvényben van
    tellI(w, 'eu', eased ? `Enyhébb formában hosszabbították meg az uniós szankciókat: ${NM(s.on)}` : `Meghosszabbították az uniós szankciókat: ${NM(s.on)}`, `${tallyText(w, d, t)}${eased ? ` A kiváltó ok megszűnt, ezért a korlátozások ${LVL[s.lvl]} szintre csökkennek.` : ''}`, { c: ['EU', s.on], w: routine(w, t) ? 0.3 : undefined, quiet: again && plain }); }
  else { for (const v of t.against) { bump(w, v, s.on, 5); if (s.ref) bump(w, v, s.ref, -6); } lift(w, s, `Lejártak az uniós szankciók: ${NM(s.on)}`, `A meghosszabbításhoz egyhangúság kellett volna. ${tallyText(w, d, t)}`); }
}

/** Havi lépés: kiváltó okok figyelése, felülvizsgálat, megszüntetés. */
export function stepSanctions(w: World, r: Rng): void {
  void r; const I = intlOf(w), EU = euList(w), hasEU = EU.length >= 6, last = I.eu.last;
  const big = bigOnes(w, 16).filter((c) => !isEU(c) && !(c.id === w.focus && isPlayerPm(w)));
  // 1. fegyveres támadás
  for (const x of w.wars) {
    if (x.intensity <= 0 || !w.countries[x.a] || !w.countries[x.b]) continue;
    if (hasEU && !isEU(w.countries[x.a]) && w.day - (last['prop:' + x.a] ?? -9999) >= 183 && (last['fail:' + x.a] ?? 0) < 3) {
      const s = active(w, 'EU', x.a);
      if (!s) { const l2 = support(w, { kind: 'sanction', on: x.a, ref: x.b, lvl: 2 }), lvl = l2 > 0.15 && !last['fail:' + x.a] ? 2 : support(w, { kind: 'sanction', on: x.a, ref: x.b, lvl: 1 }) > 0.08 ? 1 : 0; if (lvl && openDossier(w, { kind: 'sanction', title: `${LVL[lvl]} szankciók ${NM(x.a)} ellen`, on: x.a, ref: x.b, lvl, days: 21 })) last['prop:' + x.a] = w.day; }
      else if (s.why === 'war' && s.lvl < 3 && w.day - s.since > 270 && w.day - (last['prop:' + x.a] ?? -9999) >= 365 && support(w, { kind: 'sanction', on: x.a, ref: x.b, lvl: s.lvl + 1 }) > 0.2 && openDossier(w, { kind: 'sanction', title: `a szankciók szigorítása ${NM(x.a)} ellen`, on: x.a, ref: x.b, lvl: s.lvl + 1, days: 21 })) last['prop:' + x.a] = w.day;
    }
    for (const c of big) {
      if (c.id === x.a || c.id === x.b || active(w, c.id, x.a) || I.sanctions.some((s) => s.by === c.id && s.on === x.a && s.ended && w.day - s.ended < 730)) continue;
      const sc = nationalScore(w, c, x.a, x.b); if (sc > 0.5) impose(w, { by: c.id, on: x.a, lvl: sc > 1 ? 3 : sc > 0.75 ? 2 : 1, why: 'war', ref: x.b });
    }
    // uniós pénzügyi támogatás a megtámadott, közeli és baráti országnak: évente egyszer kerül a Tanács elé
    if (hasEU && !isEU(w.countries[x.b]) && dist(x.b, 'BEL') < 3500 && relS(w, 'EU', x.b) > 15 && w.day - (last['aidp:' + x.b] ?? -9999) >= 365 && openDossier(w, { kind: 'aid', title: `pénzügyi támogatás: ${NM(x.b)}`, on: x.b, days: 28 })) last['aidp:' + x.b] = w.day;
  }
  // 2. erőszakos hatalomváltás
  for (const c of Object.values(w.countries)) {
    const cp = c.lever.coup; if (cp === undefined || w.day - cp > 31 || w.day < cp) continue;
    if (hasEU && !isEU(c) && !active(w, 'EU', c.id) && (dist(c.id, 'BEL') < 6500 || link(w, 'EU', c.id) > 0.004) && support(w, { kind: 'sanction', on: c.id, lvl: 1 }) > 0.05) openDossier(w, { kind: 'sanction', title: `célzott szankciók ${NM(c.id)} ellen`, on: c.id, lvl: 1, days: 21 });
    for (const b of big) if (b.orgs.includes('G-7') && b.id !== c.id && !active(w, b.id, c.id) && relation(w, b.id, c.id) < 35 && nationalScore(w, b, c.id) > 0.3 && (dist(b.id, c.id) < 6500 || share(w, b.id, c.id) > 0.004 || share(w, c.id, b.id) > 0.05)) impose(w, { by: b.id, on: c.id, lvl: 1, why: 'coup' });
  }
  // 3. felülvizsgálat
  for (const s of I.sanctions) {
    // az uniós rendszerről a lejárat előtti hónapban szavaz a Tanács, hogy a döntés a határnapra megszülessen
    if (s.ended || s.review - (s.by === 'EU' ? 31 : 0) > w.day) continue; const alive = causeAlive(w, s);
    if (s.by === 'EU') {
      if (!hasEU) { s.review = w.day + 183; continue; }
      if (!alive && support(w, { kind: 'renew', on: s.on, ref: s.id }) < 0) { lift(w, s, `Az Unió megszünteti a szankciókat: ${NM(s.on)}`, s.why === 'war' ? 'A harcok véget értek, a tagállamok nem kezdeményezték a meghosszabbítást.' : 'A kiváltó ok megszűnt, a tagállamok nem kezdeményezték a meghosszabbítást.'); continue; }
      openDossier(w, { kind: 'renew', title: `a szankciók meghosszabbítása: ${NM(s.on)}`, on: s.on, ref: s.id, lvl: s.lvl, days: Math.max(6, Math.min(18, s.review - w.day - 3)) });
    } else {
      const c = w.countries[s.by]; if (!c) { s.ended = w.day; continue; }
      if (s.why === 'dispute') { if (!alive) lift(w, s, `${NM(s.by)} feloldja a korlátozásokat: ${NM(s.on)}`, 'A vita lezárult.'); else s.review = w.day + 183; continue; }
      const sc = nationalScore(w, c, s.on, s.ref);
      if (alive && sc >= (s.doc ? -0.35 : -0.1)) { s.review = w.day + 365; continue; }
      // ha az ok megszűnt, a feloldás fokozatos: évente egy szinttel enyhül, hacsak a viszony gyorsan nem rendeződik
      if (!alive && s.lvl > 1 && relation(w, s.by, s.on) < 0) { s.lvl--; s.review = w.day + 365; tellI(w, 'sanction', `${NM(s.by)} enyhíti a szankciókat: ${NM(s.on)}`, `${s.why === 'war' ? 'A harcok véget értek' : 'A kiváltó ok megszűnt'}; a korlátozások ${LVL[s.lvl]} szintre csökkennek, a teljes feloldás a viszony rendeződésétől függ.`, { c: [s.by, s.on], pair: true, tone: 0.2 }); continue; }
      lift(w, s, `${NM(s.by)} feloldja a szankciókat: ${NM(s.on)}`, alive ? 'Az új kormány felülvizsgálta a korábbi döntést.' : s.why === 'war' ? 'A harcok véget értek.' : votedAgain(w, w.countries[s.on], s.since) ? 'Az országban visszatért a választott, polgári kormányzás.' : civilAgain(w, w.countries[s.on], s.since) ? 'A katonai vezetés átadta a hatalmat, választást írtak ki.' : 'Tíz év telt el a hatalomátvétel óta, a korlátozásokat nem újították meg.');
    }
  }
  if (I.sanctions.length > 120) I.sanctions = I.sanctions.filter((s) => !s.ended || s.base || w.day - s.ended < 3650);
}

/** A Tanács döntése pénzügyi támogatásról egy megtámadott országnak. */
export function aidOutcome(w: World, d: Dossier, t: Tally): void {
  const on = d.on!, C = w.countries[on]; if (!C) return;
  if (t.ok) { addShock(w, 'deficit', -0.012, 12, on); addShock(w, 'confidence', 0.03, 9, on); for (const m of euList(w)) { addShock(w, 'deficit', 0.0003, 12, m.id); } for (const m of euList(w).sort((a, b) => b.eco.gdp - a.eco.gdp).slice(0, 8)) bump(w, m.id, on, 3); tellI(w, 'eu', `Uniós támogatás: ${NM(on)}`, `${tallyText(w, d, t)} A támogatás az ország költségvetésének működését segíti.`, { c: ['EU', on], tone: 0.3 }); }
  else { addShock(w, 'confidence', -0.03, 6, on); for (const v of t.against) bump(w, v, on, -8); tellI(w, 'eu', `Vétó a Tanácsban: elakadt a támogatás (${NM(on)})`, `${tallyText(w, d, t)} A támogatók a közös költségvetésen kívüli megoldást keresnek.`, { c: ['EU', on, ...t.against], tone: -0.4 }); }
}
export { names };
