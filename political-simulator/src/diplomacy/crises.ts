/**
 * Gazdasági válságok és a továbbterjedésük.
 *
 * Államadósság-válság: az átütemezés (a gazdasági modell eseménye) a kereskedelmi partnereket a kereslet kiesésén át,
 * a sérülékeny (eladósodott, drágán finanszírozott) országokat a kockázati felár emelkedésén át éri el; a közös valuta és a közelség erősíti a hatást.
 * Uniós tagállamnál a Tanács egyhangúlag dönt mentőcsomagról; máshol a Nemzetközi Valutaalap programja jön, kiigazítási feltételekkel.
 * Világgazdasági visszaesés és energiaár-válság: a világ állapotának küszöbértékeiből következik, nem sorsolásból.
 */
import type { Country, Crisis, Dossier, World } from '../world/types.ts';
import { addShock } from '../game/context.ts';
import { isNation } from '../usa/util.ts';
import { clamp } from '../core/dmath.ts';
import { pct } from '../i18n/hungarian.ts';
import { NM, bump, dist, euList, intlOf, isEU, names, share, tellI, uidI } from './state.ts';
import { ENERGY } from './seed.ts';
import { openDossier, tallyText, type Tally } from './council.ts';

/**
 * Küszöbértékek, a gazdasági modell saját eloszlásához hangolva (40 éves futásokon a világ GDP-vel súlyozott növekedésének középértéke 2,2–2,3%,
 * alsó 5 százaléka 1,6–1,8%; az energiaár-mutató felső 5 százaléka 0,45–0,7): visszaesés, ha a növekedés három hónapig az alsó sávban van.
 */
export const REC_IN = 0.0165, REC_OUT = 0.021, EN_IN = 0.7, EN_OUT = 0.35;
/** Egy válság rövid megnevezése. */
export const crisisName = (c: Crisis): string => (c.kind === 'debt' ? `adósságválság (${NM(c.c ?? '')})` : c.kind === 'recession' ? 'világgazdasági visszaesés' : c.kind === 'energy' ? 'energiaár-válság' : `kereskedelmi háború (${NM(c.c ?? '')} – ${NM(c.b ?? '')})`);
/** Egy ország pénzügyi sérülékenysége (0–1,4): magas adósság és drága finanszírozás. */
export const vulnerable = (c: Country): number => clamp((c.eco.debt - 0.6) * 0.8, 0, 0.8) + clamp((c.eco.interest - 0.03) * 8, 0, 0.6);

/** Átütemezés történt egy országban: a válság továbbterjed, és megindul a nemzetközi válságkezelés. */
export function onDefault(w: World, c: Country): void {
  const I = intlOf(w), sz = clamp(c.eco.gdp / 1500, 0.15, 1.5), hit: [string, number][] = [];
  I.crises.push({ id: uidI(I, 'cr'), kind: 'debt', c: c.id, day: w.day });
  for (const q of Object.values(w.countries)) {
    if (q.id === c.id) continue;
    const prox = c.orgs.includes('EMU') && q.orgs.includes('EMU') ? 1 : dist(q.id, c.id) < 2500 ? 0.6 : 0.2, v = 0.004 * vulnerable(q) * prox * sz, tr = share(w, q.id, c.id) * clamp(q.eco.expo, 0.05, 1.2);
    if (v > 0.0003) { addShock(w, 'premium', v, 14, q.id); addShock(w, 'confidence', -2 * v, 8, q.id); }
    if (tr > 0.004) addShock(w, 'trade', -0.35 * tr, 12, q.id);
    if (v + 0.1 * tr > 0.0006) hit.push([q.id, v + 0.1 * tr]);
  }
  hit.sort((a, b) => b[1] - a[1]);
  const rescue = isEU(c) && euList(w).length >= 6 ? openDossier(w, { kind: 'rescue', title: `pénzügyi mentőcsomag: ${NM(c.id)}`, on: c.id, days: 21 }) : null;
  if (!rescue && c.stability > 0.2 && !isNation(w, c.id)) { addShock(w, 'premium', -0.003, 30, c.id); c.policyStance = { ...c.policyStance, fiscal: clamp(Math.max(c.policyStance.fiscal, 0.6), -1, 1) }; }
  tellI(w, 'crisis', `Továbbgyűrűzik az adósságválság: ${NM(c.id)}`, `${hit.length ? `A leginkább érintett országok: ${names(hit.slice(0, 4).map((x) => x[0]))}; náluk a kockázati felár emelkedik, a kivitelük csökken.` : 'A közvetlen átterjedés korlátozott: a partnerek kitettsége kicsi.'} ${rescue ? 'Az uniós tagállamok mentőcsomagról tárgyalnak; a döntéshez egyhangúság kell.' : isNation(w, c.id) ? '' : 'Az ország a Nemzetközi Valutaalaphoz fordult; a hitelprogram költségvetési kiigazítást ír elő.'}`, { c: [c.id, ...hit.slice(0, 3).map((x) => x[0])], tone: -0.6 });
}
/** A Tanács döntése egy tagállam mentőcsomagjáról. */
export function rescueOutcome(w: World, d: Dossier, t: Tally): void {
  const c = w.countries[d.on!]; if (!c) return; const M = euList(w);
  if (t.ok) {
    addShock(w, 'premium', -0.006, 30, c.id); addShock(w, 'confidence', 0.05, 9, c.id); if (!isNation(w, c.id)) c.policyStance = { ...c.policyStance, fiscal: clamp(Math.max(c.policyStance.fiscal, 0.6), -1, 1) };
    for (const m of M) if (m.id !== c.id) { addShock(w, 'deficit', 0.0004, 12, m.id); if (m.orgs.includes('EMU') && vulnerable(m) > 0.15) addShock(w, 'premium', -0.001, 12, m.id); }
    tellI(w, 'eu', `Uniós mentőcsomag: ${NM(c.id)}`, `${tallyText(w, d, t)} A hitel fejében az ország költségvetési kiigazítást vállal.`, { c: ['EU', c.id], tone: 0.3 });
  } else {
    for (const m of M) if (m.id !== c.id && vulnerable(m) > 0.2) { addShock(w, 'premium', 0.002, 12, m.id); addShock(w, 'confidence', -0.01, 6, m.id); }
    for (const v of t.against) bump(w, v, c.id, -8);
    tellI(w, 'eu', `Vétó a Tanácsban: nincs uniós mentőcsomag (${NM(c.id)})`, `${tallyText(w, d, t)} A piacok a többi eladósodott tagállam felárát is megemelték.`, { c: ['EU', c.id, ...t.against], tone: -0.6 });
  }
}
/** A Tanács döntése az energiaválság közös kezeléséről (közös beszerzés, árplafon). */
export function energyOutcome(w: World, d: Dossier, t: Tally): void {
  if (t.ok) { for (const m of euList(w)) { const v = 0.05 * Math.max(0, m.eco.energy.importDep); if (v > 0.003) addShock(w, 'energy', -v, 12, m.id); } }
  tellI(w, 'eu', t.ok ? 'Közös uniós fellépés az energiaárak ellen' : 'Nem lett többsége a közös energiaválság-kezelésnek', `${tallyText(w, d, t)} ${t.ok ? 'A közös beszerzés és az árplafon a behozatalra utalt tagállamok számláját csökkenti.' : 'A tagállamok külön-külön intézkednek.'}`, { c: ['EU'], tone: t.ok ? 0.3 : -0.3 });
}

/** Havi lépés: a világgazdaság és az energiapiac figyelése, a válságok megnyitása és lezárása. */
export function stepCrises(w: World): void {
  const I = intlOf(w), G = w.global, cs = Object.values(w.countries), m = I.m;
  let g = 0, s = 0; for (const c of cs) { g += c.eco.gdp; s += c.eco.gdp * c.eco.growth; } const gw = g ? s / g : 0.03;
  m.gw = Math.round(gw * 1e5) / 1e5; m.low = gw < REC_IN ? m.low + 1 : 0; m.high = gw > REC_OUT ? m.high + 1 : 0;
  const rec = I.crises.find((x) => x.kind === 'recession' && !x.end);
  if (!rec && m.low >= 3) {
    I.crises.push({ id: uidI(I, 'cr'), kind: 'recession', day: w.day }); G.energy = clamp(G.energy - 0.08, -0.55, 2.2); I.next['G20!'] = w.day + 35;
    tellI(w, 'crisis', 'Világgazdasági visszaesés', `A világgazdaság növekedése három hónapja ${pct(Math.max(0, gw), 1)} körül van, jóval a szokásos ütem alatt. A kereslet esése a kereskedelmi kapcsolatokon át országról országra terjed; a kormányok hajlamosabbak a piacvédő lépésekre, a kereskedelmi tárgyalások lelassulnak.`, { w: 0.7, tone: -0.7 });
  } else if (rec && m.high >= 3) { rec.end = w.day; tellI(w, 'crisis', 'Véget ért a világgazdasági visszaesés', `A világgazdaság növekedése ismét ${pct(gw, 1)}. A visszaesés ${Math.round((w.day - rec.day) / 30.4)} hónapig tartott.`, { w: 0.55, tone: 0.5 }); }
  m.en = G.energy > EN_IN ? (m.en ?? 0) + 1 : 0;
  const en = I.crises.find((x) => x.kind === 'energy' && !x.end);
  if (!en && (m.en ?? 0) >= 2) {
    I.crises.push({ id: uidI(I, 'cr'), kind: 'energy', day: w.day });
    for (const id of ENERGY) if (w.countries[id]) { addShock(w, 'demand', 0.003, 12, id); addShock(w, 'deficit', -0.003, 12, id); }
    if (euList(w).length >= 6) openDossier(w, { kind: 'energy', title: 'közös fellépés az energiaárak ellen', days: 35 });
    tellI(w, 'crisis', 'Energiaár-válság', 'A világpiaci energiaár tartósan a szokásos szint közel kétszerese. A behozatalra utalt országokban nő az infláció és romlik a külső egyensúly, a nagy exportőrök bevétele megugrik.', { w: 0.68, tone: -0.6, topic: 'economy' });
  } else if (en && G.energy < EN_OUT) { en.end = w.day; tellI(w, 'crisis', 'Enyhült az energiaár-válság', 'A világpiaci energiaár visszatért a szokásos sáv közelébe.', { w: 0.45, tone: 0.4, topic: 'economy' }); }
  for (const x of I.crises) if (x.kind === 'debt' && !x.end && w.day - x.day > 540) x.end = w.day;
  if (I.crises.length > 80) I.crises = I.crises.filter((x) => !x.end || w.day - x.end < 5500);
}
