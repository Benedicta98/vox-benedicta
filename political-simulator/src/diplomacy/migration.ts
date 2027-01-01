/**
 * Migrációs és demográfiai folyamatok: a válságok miatti elvándorlás, a célországok, a visszatérés.
 *
 * Kiváltó okok (éves arányban a népességhez): háború a megtámadott országban (az első években a legnagyobb), az állam összeomlása,
 * erőszakos hatalomváltás, mély visszaesés, tartósan magas munkanélküliség, adósságválság. A célországokat a közelség, a jövedelemkülönbség,
 * a méret és a kétoldalú viszony súlyozza. Az áramlás megmarad: amennyien elmennek, annyian érkeznek meg; a népesség és a korösszetétel
 * mindkét oldalon azonnal változik. A fogadó országban rövid távon költség és feszültség, hosszabb távon munkaerő-többlet keletkezik.
 * A játszott országba érkezők száma nem sorsolás: a tényleges áramlásból indul a kormány döntési helyzete.
 */
import type { Country, CountryId, Demography, Dossier, World } from '../world/types.ts';
import { relation } from '../world/diplomacy.ts';
import { addShock, mediaPush } from '../game/context.ts';
import { clamp, dexp, dpow } from '../core/dmath.ts';
import { startThread } from '../events/threads.ts';
import { isNation } from '../usa/util.ts';
import { NM, bump, dist, euList, intlOf, isEU, names, pcOf, tellI } from './state.ts';
import { openDossier, tallyText, type Tally } from './council.ts';

/** Egy célország befogadási korlátja: a válság elől érkezők éves aránya a népességéhez (a modell feltevése). */
export const CAP_IN = 0.01;
/** A népesség azonnali változása x millió fővel (a vándorlók többsége munkaképes korú). */
export function shiftPop(d: Demography, x: number): void {
  const Y = Math.max(1e-9, d.y * d.pop + 0.2 * x), W = Math.max(1e-9, d.w * d.pop + 0.75 * x), O = Math.max(1e-9, d.o * d.pop + 0.05 * x), pop = Y + W + O;
  d.pop = pop; d.y = Y / pop; d.w = W / pop; d.o = O / pop;
}
/** A külföldön élő, a válság elől távozottak aránya a mai népességhez. */
export function awayShare(w: World, c: Country): number { const aw = w.intl?.away[c.id]; if (!aw) return 0; let s = 0; for (const d in aw) s += aw[d]; return s / Math.max(1e-6, c.demo.pop); }
/**
 * Az elvándorlás éves aránya egy országból, a helyzetéből számolva.
 * A tartós válság kimerül: aki tehette, már elment, ezért a már távozottak arányával az újabb elvándorlás csökken (a háború elől menekülőkre ez nem vonatkozik).
 */
export function pushRate(w: World, c: Country): number {
  let war = 0, r = 0; const e = c.eco;
  for (const x of w.wars) if (x.intensity > 0) { const yrs = (w.day - x.since) / 365; if (x.b === c.id) war += 0.022 * x.intensity * (dexp(-yrs / 2.5) + 0.15); else if (x.a === c.id) war += 0.003 * x.intensity; }
  if (c.stability < 0.2) r += 0.06 * (0.2 - c.stability);
  const coup = c.lever.coup; if (coup !== undefined && w.day >= coup && w.day - coup < 365) r += 0.002;
  if (e.growth < -0.03) r += 0.04 * (-e.growth - 0.03);
  if (e.unemp > e.nairu + 0.04) r += 0.03 * (e.unemp - e.nairu - 0.04);
  if (w.intl?.crises.some((x) => x.kind === 'debt' && x.c === c.id && w.day - x.day < 730)) r += 0.0015;
  r *= dexp(-awayShare(w, c) / 0.08);
  const j = w.intl?.eu.cand[c.id]; if (j?.st === 3 && w.day - j.since < 1825) r += 0.002; // a csatlakozás utáni években megnyílik a szabad munkavállalás
  return Math.min(war + r, 0.06);
}
/** A célországok és a súlyuk (összegük 1): közelség, jövedelemkülönbség, méret, viszony; a legfeljebb nyolc legvonzóbb. */
/** a célországok kiindulási országtól független adatai egy havi lépésen belül (népesség szerinti vonzerő, egy főre jutó jövedelem) */
type Pull = Map<CountryId, { size: number; pc: number }>;
export function destinations(w: World, c: Country, P: Pull = new Map()): [CountryId, number][] {
  const pc = pcOf(c), euOnly = w.intl?.eu.cand[c.id]?.st === 3 && pushRate(w, c) < 0.004, l: [CountryId, number][] = [];
  const foe = new Set<CountryId>(); for (const x of w.wars) if (x.intensity > 0) { if (x.a === c.id) foe.add(x.b); if (x.b === c.id) foe.add(x.a); }
  for (const q of Object.values(w.countries)) {
    if (q.id === c.id || q.stability < 0.3 || q.demo.pop < 0.05 || (euOnly && !isEU(q)) || foe.has(q.id)) continue;
    let p = P.get(q.id); if (!p) P.set(q.id, p = { size: dpow(q.demo.pop, 0.4), pc: pcOf(q) });
    const open = isNation(w, q.id) ? 1 + 0.5 * clamp(w.nation.effect.border ?? 0, -1, 1) : 1;
    l.push([q.id, p.size * dexp(-dist(c.id, q.id) / 1200) * dpow(clamp(p.pc / Math.max(1e-6, pc), 0.3, 6), 0.6) * clamp(1 + relation(w, c.id, q.id) / 150, 0.4, 1.6) * open]);
  }
  l.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)); const top = l.slice(0, 8), s = top.reduce((a, x) => a + x[1], 0);
  return s > 0 ? top.map((x) => [x[0], x[1] / s] as [CountryId, number]) : [];
}

/** A Tanács döntése a szolidaritási mechanizmusról (a menedékkérők elosztása a tagállamok között). */
export function migrationOutcome(w: World, d: Dossier, t: Tally): void {
  const I = intlOf(w), front = frontline(w);
  if (t.ok) { I.eu.solid = w.day + 730; for (const v of t.against) for (const f of front) bump(w, v, f, -4); }
  else for (const f of front) { const c = w.countries[f]; if (!isNation(w, f)) c.satisfaction = clamp(c.satisfaction - 2, 5, 90); for (const v of t.against) bump(w, v, f, -5); }
  tellI(w, 'eu', t.ok ? 'Elfogadták az uniós szolidaritási mechanizmust' : 'Elbukott az uniós szolidaritási mechanizmus', `${tallyText(w, d, t)} ${t.ok ? 'Két évig a kívülről érkezők egy részét népességarányosan osztják el a tagállamok között.' : `A legtöbb érkezőt fogadó tagállamok (${names(front)}) magukra maradnak.`}`, { c: ['EU', ...front], tone: t.ok ? 0.2 : -0.4 });
}
/** Az elmúlt évben kívülről a legtöbb érkezőt fogadó három tagállam. */
export function frontline(w: World): CountryId[] {
  const I = intlOf(w), s: Record<string, number> = {};
  for (const k in I.flow) { const [o, d] = k.split('>'); if (isEU(w.countries[d]) && !isEU(w.countries[o])) s[d] = (s[d] ?? 0) + I.flow[k] / (1000 * w.countries[d].demo.pop); }
  return Object.entries(s).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 3).map((x) => x[0]);
}

/** Havi lépés. */
export function stepMigration(w: World): void {
  const I = intlOf(w), n = w.nation, net: Record<CountryId, number> = {};
  for (const k in I.flow) { I.flow[k] = Math.round(I.flow[k] * (11 / 12) * 1000) / 1000; if (I.flow[k] < 0.05) delete I.flow[k]; }
  const move = (o: CountryId, d: CountryId, x: number): void => { if (!(x > 0)) return; net[o] = (net[o] ?? 0) - x; net[d] = (net[d] ?? 0) + x; const k = o + '>' + d; I.flow[k] = Math.round(((I.flow[k] ?? 0) + x * 1000) * 1000) / 1000; };
  const EU = euList(w), solid = (I.eu.solid ?? 0) > w.day && EU.length >= 6, popEU = EU.reduce((s, c) => s + c.demo.pop, 0);
  // 1. elvándorlás a válság sújtotta országokból; egy célország évente legfeljebb a népessége 1 százalékának megfelelő érkezőt fogad be (a többiek otthon maradnak)
  const plan: [CountryId, CountryId, number][] = [], inbound: Record<CountryId, number> = {}, pull: Pull = new Map();
  for (const c of Object.values(w.countries).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const rate = pushRate(w, c); if (rate < 0.0003) continue;
    const out = c.demo.pop * rate / 12, D = destinations(w, c, pull); let pool = 0;
    for (const [d, wt] of D) {
      let x = out * wt; if (solid && isEU(w.countries[d]) && !isEU(c)) { pool += 0.4 * x; x *= 0.6; } // szolidaritási mechanizmus: az érkezők 40 százalékát népességarányosan osztják el
      plan.push([c.id, d, x]);
    }
    if (pool > 0) for (const m of EU) plan.push([c.id, m.id, pool * m.demo.pop / popEU]);
  }
  for (const [, d, x] of plan) inbound[d] = (inbound[d] ?? 0) + x;
  for (const [o, d, x0] of plan) { const capD = w.countries[d].demo.pop * CAP_IN / 12, x = inbound[d] > capD ? x0 * capD / inbound[d] : x0, aw = (I.away[o] ??= {}); move(o, d, x); aw[d] = (aw[d] ?? 0) + x; }
  // 2. visszatérés, ha a kiváltó ok megszűnt; a kint maradók lassan letelepednek
  for (const o of Object.keys(I.away).sort()) {
    const O = w.countries[o], aw = I.away[o]; if (!O) { delete I.away[o]; continue; }
    const back = pushRate(w, O) < 0.001 && O.stability > 0.4;
    // a visszatérők havonta a kint élők 2 százaléka, de évente legfeljebb az otthoni népesség 1 százaléka (a befogadás korlátjával azonos modellfeltevés)
    let all = 0; if (back) for (const d in aw) if (w.countries[d]) all += aw[d] * 0.02; const capO = O.demo.pop * CAP_IN / 12, f = all > capO ? capO / all : 1;
    for (const d of Object.keys(aw).sort()) { if (back && w.countries[d]) { const x = aw[d] * 0.02 * f; move(d, o, x); aw[d] -= x; } aw[d] *= 0.997; if (aw[d] < 0.0005) delete aw[d]; }
    if (!Object.keys(aw).length) delete I.away[o];
  }
  // 3. a népesség azonnal változik; a fogadó országban költség és feszültség, később munkaerő-többlet
  for (const id of Object.keys(net).sort()) {
    const c = w.countries[id], x = clamp(net[id], -0.02 * c.demo.pop, 0.05 * c.demo.pop), yr = (x * 12) / c.demo.pop; shiftPop(c.demo, x);
    I.migr[id] = Math.round(((I.migr[id] ?? 0) + (yr - (I.migr[id] ?? 0)) * 0.5) * 1e6) / 1e6;
    if (yr > 0.0005) { addShock(w, 'deficit', 0.0625 * yr, 3, id); addShock(w, 'supply', 0.008 * yr, 60, id); if (isNation(w, id)) mediaPush(n, 'safety', clamp(8 * yr, 0, 0.05)); else c.satisfaction = clamp(c.satisfaction - clamp(150 * yr / 12, 0, 0.6), 5, 90); }
    else if (yr < -0.0005) addShock(w, 'supply', 0.006 * yr, 60, id);
  }
  for (const id of Object.keys(I.migr)) if (net[id] === undefined) { I.migr[id] = Math.round(I.migr[id] * 0.5 * 1e6) / 1e6; if (Math.abs(I.migr[id]) < 2e-5) delete I.migr[id]; }
  if (n.effect.border) { n.effect.border *= 0.97; if (Math.abs(n.effect.border) < 0.02) delete n.effect.border; }
  // 4. a játszott ország: ha az elmúlt évben sokan érkeztek, a kormánynak döntenie kell (a szám a tényleges áramlás)
  let inK = 0, top: [string, number] = ['', 0]; for (const k in I.flow) { const [o, d] = k.split('>'); if (d === w.focus) { inK += I.flow[k]; if (I.flow[k] > top[1]) top = [o, I.flow[k]]; } }
  const me = w.countries[w.focus];
  if (isNation(w, w.focus) && inK > Math.max(6, 0.8 * me.demo.pop) && w.day - (n.effect['last:refugees'] ?? -9999) > 540 && !n.threads.some((t) => t.kind === 'refugees' && !t.over)) { const t = startThread(w, 'refugees', { data: { n: Math.max(1, Math.round(inK)), from: top[0], real: 1 } }); if (t) t.country = top[0]; }
  // 5. uniós szolidaritási mechanizmus: ha egy év alatt a népesség 0,2 százalékánál többen érkeznek kívülről
  if (EU.length >= 6 && !solid && w.day - (I.eu.last.migration ?? -9999) > 1095) {
    let ext = 0; for (const k in I.flow) { const [o, d] = k.split('>'); if (isEU(w.countries[d]) && !isEU(w.countries[o])) ext += I.flow[k]; }
    if (ext > 2 * popEU) { const f = frontline(w); if (openDossier(w, { kind: 'migration', title: 'szolidaritási mechanizmus a menedékkérők elosztására', days: 42 })) tellI(w, 'migr', 'Menekültügyi nyomás az Unió határain', `Az elmúlt évben mintegy ${Math.round(ext)} ezer ember érkezett kívülről az Unióba; a legtöbben ide: ${names(f)}. A Tanács minősített többséggel dönt az elosztásról.`, { c: ['EU', ...f], tone: -0.3 }); }
  }
}
/** A legnagyobb áramlások az elmúlt évben (ezer fő), a felülethez. */
export function topFlows(w: World, n = 12): { from: CountryId; to: CountryId; k: number }[] {
  return Object.entries(w.intl?.flow ?? {}).map(([k, v]) => { const [from, to] = k.split('>'); return { from, to, k: v }; }).sort((a, b) => b.k - a.k).slice(0, n);
}
export { NM };
