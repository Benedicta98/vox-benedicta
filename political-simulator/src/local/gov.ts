/**
 * Helyi kormányzás: a tízezer lakos feletti települések, a fővárosi kerületek és a főváros gazdálkodása a játékban.
 *
 * Ez szimulációs modell, nem hivatalos adat: a települések valódi költségvetése, adókulcsai és intézményi mutatói nincsenek betöltve.
 * Dokumentált bemenet: a lakónépesség (KSH), a település típusa, a vármegye gazdasági mutatója és a játék országos gazdasága.
 * Dokumentált szabályok, amelyeket a modell követ:
 *  - a helyi iparűzési adó felső határa az adóalap 2%-a (1990. évi C. törvény, 40. §);
 *  - a költségvetési rendeletben külső finanszírozású működési hiány nem tervezhető (2011. évi CLXXXIX. törvény, 111. § (4));
 *  - adósságot keletkeztető ügylethez a Kormány előzetes hozzájárulása kell (2011. évi CXCIV. törvény, 10. §).
 * Minden más (a bevételek szerkezete, a szükségletek, a minőségi mutatók mozgása, a fejlesztések ára és hatása, az elégedettség) modellfeltevés.
 */
import type { LocalState, Nation, TownGov, World } from '../world/types.ts';
import type { Rng } from '../core/rng.ts';
import { clamp } from '../core/dmath.ts';
import { ymd } from '../core/calendar.ts';
import { MAZ, ROWS, isMixed, type Settlement } from './data.ts';
import { news } from '../game/context.ts';
import { the } from '../i18n/hungarian.ts';

export type AreaId = 'ops' | 'infra' | 'transit' | 'space' | 'culture' | 'services' | 'dev';
export interface AreaDef { id: AreaId; name: string; hint: string; /** a mutató követési ideje években (0 = nincs saját mutató) */ tau: number }
/** A kiadási területek a helyi önkormányzati feladatok szerint (2011. évi CLXXXIX. törvény, 13. §). Az első hat területnek állapotmutatója van. */
export const AREAS: AreaDef[] = [
  { id: 'ops', name: 'Településüzemeltetés', hint: 'köztisztaság, közvilágítás, parkfenntartás, temetők, parkolás', tau: 1.5 },
  { id: 'infra', name: 'Helyi infrastruktúra', hint: 'helyi utak, járdák, csapadékvíz, közművek', tau: 8 },
  { id: 'transit', name: 'Tömegközlekedés', hint: 'helyi közösségi közlekedés', tau: 5 },
  { id: 'space', name: 'Közterületek', hint: 'terek, parkok, játszóterek megújítása', tau: 4 },
  { id: 'culture', name: 'Kulturális intézmények', hint: 'könyvtár, művelődési ház, múzeum, színház', tau: 4 },
  { id: 'services', name: 'Helyi közszolgáltatások', hint: 'óvoda, bölcsőde, szociális és egészségügyi alapellátás', tau: 2.5 },
  { id: 'dev', name: 'Városfejlesztés', hint: 'területelőkészítés, vállalkozói övezet, tervezés', tau: 0 },
];
export const NQ = 6, DEV = 6;
/** Településtípus: 0 főváros, 1 fővárosi kerület, 2 megyei jogú város, 3 város (és tízezer lakos feletti község). */
export type TownType = 0 | 1 | 2 | 3;
/** A szükséglet megoszlása a területek között (összeg 1) és az elégedettségben viselt súly, típusonként. Modellfeltevés. */
const NEED: number[][] = [
  [0.14, 0.14, 0.3, 0.07, 0.09, 0.2, 0.06],
  [0.24, 0.16, 0.02, 0.11, 0.08, 0.33, 0.06],
  [0.19, 0.16, 0.12, 0.08, 0.09, 0.3, 0.06],
  [0.21, 0.17, 0.05, 0.09, 0.08, 0.34, 0.06],
];
const WEIGHT: number[][] = [
  [0.18, 0.17, 0.27, 0.11, 0.08, 0.19],
  [0.25, 0.2, 0.03, 0.15, 0.09, 0.28],
  [0.21, 0.2, 0.13, 0.12, 0.09, 0.25],
  [0.23, 0.21, 0.06, 0.12, 0.09, 0.29],
];
/** Az egy lakosra jutó költségvetés a játék országos GDP-jének arányában, és a típus szorzója. Modellparaméter, nem mért adat. */
export const LOCAL_SHARE = 0.055, TYPE_FACTOR = [0.55, 0.6, 1.15, 0.9];
export const TAX_MAX = 2;

export interface ProjectDef { id: string; name: string; hint: string; /** ár az éves költségvetés arányában, időtartam hónapban */ cost: number; months: number; boost: Partial<Record<AreaId, number>>; biz?: number; /** fenntartási többlet az üzemeltetés szükségletében */ upkeep: number; minPop?: number; types?: TownType[] }
export const PROJECTS: ProjectDef[] = [
  { id: 'roads', name: 'Útfelújítási program', hint: 'Helyi utak és járdák felújítása több ütemben.', cost: 0.18, months: 24, boost: { infra: 0.1 }, upkeep: 0.003 },
  { id: 'sewer', name: 'Közmű- és csapadékvíz-rekonstrukció', hint: 'A föld alatti hálózat cseréje: drága, lassú, kevéssé látványos.', cost: 0.22, months: 30, boost: { infra: 0.13 }, upkeep: 0.003 },
  { id: 'fleet', name: 'Járműcsere a helyi közlekedésben', hint: 'Új buszok és jobb menetrend.', cost: 0.16, months: 18, boost: { transit: 0.12 }, upkeep: 0.006, types: [0, 2, 3] },
  { id: 'rail', name: 'Kötöttpályás vonal fejlesztése', hint: 'Nagyvárosi beruházás, évekig tart.', cost: 0.45, months: 48, boost: { transit: 0.2 }, biz: 0.03, upkeep: 0.012, minPop: 90000, types: [0, 2] },
  { id: 'square', name: 'Főtér és belváros megújítása', hint: 'Látványos, a belvárosi vállalkozásoknak is kedvez.', cost: 0.12, months: 18, boost: { space: 0.14 }, biz: 0.01, upkeep: 0.004 },
  { id: 'park', name: 'Új közpark', hint: 'Zöldfelület és játszóterek.', cost: 0.08, months: 12, boost: { space: 0.09 }, upkeep: 0.005 },
  { id: 'hall', name: 'Művelődési központ felújítása', hint: 'Könyvtár, közösségi terek, előadóterem.', cost: 0.1, months: 18, boost: { culture: 0.14 }, upkeep: 0.006 },
  { id: 'nursery', name: 'Óvoda- és bölcsődefejlesztés', hint: 'Több férőhely, felújított épületek.', cost: 0.1, months: 15, boost: { services: 0.08 }, upkeep: 0.008 },
  { id: 'clinic', name: 'Rendelőfelújítás', hint: 'Az alapellátás épületeinek korszerűsítése.', cost: 0.07, months: 12, boost: { services: 0.06 }, upkeep: 0.004 },
  { id: 'zone', name: 'Vállalkozói övezet', hint: 'Közművesített terület új munkahelyeknek; a hatása lassan érik be.', cost: 0.2, months: 30, boost: {}, biz: 0.08, upkeep: 0.004 },
  { id: 'housing', name: 'Önkormányzati bérlakásprogram', hint: 'Megfizethető lakások építése és felújítása.', cost: 0.25, months: 36, boost: { services: 0.05 }, biz: 0.02, upkeep: 0.01 },
];
export const PROJECT = new Map(PROJECTS.map((p) => [p.id, p]));
export type Finance = 'grant' | 'loan' | 'own';
export const FINANCE_HU: Record<Finance, string> = { grant: 'pályázati forrás', loan: 'fejlesztési hitel', own: 'saját forrás' };
/** A kész beruházás hatásának felezési ideje (év) és az újbóli megvalósítás várakozási ideje (év). */
const HALF = 20, AGAIN = 8, OWN_SHARE = 0.3;

export const CAPITAL_KEY = 'bp';
export const keyOf = (i: number): string => (i < 0 ? CAPITAL_KEY : String(i));
const BP_POP = ROWS.reduce((a, r) => a + (r.k === 1 ? r.p ?? 0 : 0), 0);
export const townType = (key: string): TownType => (key === CAPITAL_KEY ? 0 : ROWS[+key].k === 1 ? 1 : ROWS[+key].k === 2 ? 2 : 3);
export const townPop = (key: string): number => (key === CAPITAL_KEY ? BP_POP : ROWS[+key].p ?? ROWS[+key].v);
export const townName = (key: string): string => (key === CAPITAL_KEY ? 'Budapest' : ROWS[+key].n);
const regionOf = (n: Nation, key: string): Nation['regions'][number] | undefined => { const m = key === CAPITAL_KEY ? '01' : ROWS[+key].m; return n.regions.find((x) => x.id === 'HU-' + MAZ[m]); };
/** A gazdálkodást modellező települések: a vegyes választási rendszerűek (tízezer lakos fölött és a fővárosi kerületek) és a főváros. */
export const governedKeys = (): string[] => { const out: string[] = []; ROWS.forEach((r: Settlement, i) => { if (isMixed(r)) out.push(String(i)); }); out.push(CAPITAL_KEY); return out; };
export const govOf = (st: LocalState | undefined, i: number): TownGov | undefined => st?.gov?.[keyOf(i)];

/** Az éves költségvetés nagyságrendje (milliárd Ft): a lakosság, a típus és az országos GDP alapján. */
export function baseBudget(w: World, key: string): number {
  const c = w.countries[w.focus], gdpPc = (c.eco.gdp * w.nation.fxUsd) / Math.max(0.1, c.demo.pop); // ezer Ft / fő
  return (LOCAL_SHARE * gdpPc * TYPE_FACTOR[townType(key)] * townPop(key)) / 1e6;
}
/** A polgármester és a kormány viszonyának alapja: kormánypárti, ellenzéki párti vagy pártoktól független vezetés. */
export function relTarget(n: Nation, bloc: string): number {
  const gov = n.government?.parties ?? []; if (gov.includes(bloc)) return 0.5; if (n.parties.some((p) => p.id === bloc && p.active)) return -0.3; if (bloc === 'ELL') return gov.includes('FIDESZ') ? -0.3 : 0; return 0;
}
const mayorBloc = (st: LocalState, key: string): string => (key === CAPITAL_KEY ? st.capital?.bloc ?? '' : st.mayor[+key] ?? '');

export interface Budget {
  base: number; /** bevételek: állami feladatfinanszírozás, iparűzési adó, lakossági helyi adók, egyéb saját bevétel */ transfer: number; business: number; resident: number; other: number; revenue: number;
  /** adósságszolgálat (kamat és törlesztés) és a futó beruházások saját forrása */ service: number; ownShare: number; /** működésre fordítható összeg és területenkénti bontása */ spendable: number; areas: number[];
  /** területenként: a ráfordítás a szükséglet arányában */ x: number[]; debt: number;
}
const idxOf = (n: Nation, key: string): number => clamp(regionOf(n, key)?.gdpIdx ?? 1, 0.5, 2.4) ** 0.5;
const upkeepOf = (g: TownGov): number => Object.keys(g.done).reduce((a, id) => a + (PROJECT.get(id)?.upkeep ?? 0), 0);
/** A beruházások saját forrása erre az évre, a költségvetés arányában. */
const ownShareOf = (g: TownGov): number => g.proj.reduce((a, p) => { const d = PROJECT.get(p.id); return d ? a + ((p.fin === 'own' ? 1 : p.fin === 'grant' ? OWN_SHARE : 0) * d.cost * 12) / d.months : a; }, 0);
/** Az éves költségvetés a mostani döntésekkel. A működés nem lehet hiányos: a kiadás a bevételhez igazodik. */
export function budgetOf(w: World, key: string, g: TownGov): Budget {
  const n = w.nation, base = baseBudget(w, key), T = townType(key), need = NEED[T];
  const transfer = base * 0.47 * (1 + 0.12 * g.rel) * (g.cut ? 1 - g.cut : 1), business = base * 0.37 * (g.tax / TAX_MAX) * g.biz * idxOf(n, key), resident = base * 0.08 * g.res, other = base * 0.08, revenue = transfer + business + resident + other;
  const service = base * g.debt * (0.05 + 1 / 12), ownShare = base * ownShareOf(g), spendable = Math.max(base * 0.25, revenue - service - ownShare), up = upkeepOf(g);
  const areas = g.spend.map((s) => s * spendable), x = areas.map((a, k) => a / (base * (need[k] + (k === 0 ? up : 0))));
  return { base, transfer, business, resident, other, revenue, service, ownShare, spendable, areas, x, debt: base * g.debt };
}
const target = (x: number): number => { const y = Math.max(0, x) ** 0.8; return y / (1 + y); };
/** A kész beruházások mostani (lassan kopó) hatása egy területen, illetve a helyi gazdaságra. */
function boostOf(g: TownGov, year: number, k: number): number { let s = 0; for (const [id, y] of Object.entries(g.done)) { const d = PROJECT.get(id); if (!d) continue; const v = k < 0 ? d.biz ?? 0 : d.boost[AREAS[k].id] ?? 0; if (v) s += v * 0.5 ** ((year - y) / HALF); } return s; }
const bizTarget = (g: TownGov, x: number[], year: number): number => clamp(1 + 0.5 * (g.q[1] - 0.5) + 0.25 * (g.q[2] - 0.5) + 0.1 * (Math.min(x[DEV], 3) ** 0.5 - 1) + 0.1 * (TAX_MAX - g.tax) + boostOf(g, year, -1), 0.6, 1.6);
function satTarget(w: World, key: string, g: TownGov): number {
  const W = WEIGHT[townType(key)]; let s = 50; for (let k = 0; k < NQ; k++) s += 70 * W[k] * (g.q[k] - 0.5);
  return clamp(s + 12 * (g.biz - 1) - 9 * (g.res - 0.5) - 14 * Math.max(0, g.debt - 0.35) + 0.2 * ((w.nation.satisfaction ?? 50) - 50), 5, 95);
}
const defaults = (key: string): number[] => NEED[townType(key)].slice();
/** A településtípus szokásos kiadási megoszlása (a koalíciós ár viszonyítási alapja a hivatal vezette településen). */
export const defaultSpend = (key: string): number[] => norm(defaults(key));
const norm = (s: number[]): number[] => { const t = s.reduce((a, v) => a + Math.max(0, v), 0) || 1; return s.map((v) => Math.max(0, v) / t); };

/** Kiinduló állapot: a modell egyensúlya az alapértelmezett döntésekkel. Nem mért adat: a vármegye gazdasági mutatójából és a típusból következik. */
export function newTown(w: World, key: string): TownGov {
  const st = w.local!, y = ymd(w.day).y, g: TownGov = { tax: TAX_MAX, res: 0.5, spend: defaults(key), q: [0.5, 0.5, 0.5, 0.5, 0.5, 0.5], biz: 1, debt: 0, sat: 50, rel: relTarget(w.nation, mayorBloc(st, key)), proj: [], done: {}, wait: {}, hist: [], log: [], push: 0 };
  for (let it = 0; it < 6; it++) { const b = budgetOf(w, key, g); for (let k = 0; k < NQ; k++) g.q[k] = target(b.x[k]); g.biz = bizTarget(g, b.x, y); }
  g.sat = satTarget(w, key, g); return g;
}
/** Régi mentésben és új játékban egyaránt: a gazdálkodási állapot létrehozása, ha még nincs. */
export function ensureGov(w: World): boolean {
  const st = w.local; if (!st || w.nation.id !== 'HUN' || st.kind === 'none') return false; if (st.gov) return true;
  st.gov = {}; for (const key of governedKeys()) st.gov[key] = newTown(w, key); return true;
}
const note = (w: World, g: TownGov, text: string): void => { g.log.push({ day: w.day, text }); if (g.log.length > 14) g.log.shift(); };
const low = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);
/** Helyi hír az országos hírfolyamba (és így a híradóba): a főváros, a megyei jogú városok és a játékos által vezetett település ügyei. Szimulált esemény. */
function localNews(w: World, key: string, g: TownGov, title: string, body: string, tone: number): void { const T = townType(key); if (T !== 0 && T !== 2 && !g.you) return; news(w, { topic: 'local', w: T === 0 ? 0.5 : g.you ? 0.42 : 0.3, title, body, region: regionOf(w.nation, key)?.id, tone }); }
const kindOf = (key: string): string => ['A főváros', 'A kerület', 'A város', 'A város'][townType(key)];

export interface Outcome { ok: boolean; text: string }
/** Beruházás indítható-e most; ha nem, miért nem. */
export function projectBlock(w: World, key: string, g: TownGov, id: string): string {
  const d = PROJECT.get(id), y = ymd(w.day).y; if (!d) return 'Nincs ilyen beruházás.';
  if (d.types && !d.types.includes(townType(key))) return 'Ez a beruházás nem ennek a településtípusnak a feladata.'; if (d.minPop && townPop(key) < d.minPop) return 'Ehhez a település túl kicsi.';
  if (g.life?.fy && !g.life.fy.ok && g.life.fy.tries > 0) return 'Elfogadott idei költségvetés nélkül új beruházás nem indítható.';
  if (g.proj.some((p) => p.id === id)) return 'Már folyamatban van.'; if (g.proj.length >= 2) return 'Egyszerre legfeljebb két beruházás futhat.';
  if (g.done[id] !== undefined && y - g.done[id] < AGAIN) return `Legutóbb ${g.done[id]}-ben készült el; ${AGAIN} évig nem időszerű újra.`; if ((g.wait[id] ?? 0) > w.day) return 'A legutóbbi kérelmet elutasították; egy évig nem adható be újra.';
  return '';
}
/** A siker esélye a finanszírozás módja szerint: a pályázat a kormánnyal való viszonyon, a hitel a kormány hozzájárulásán és az adósságon múlik. */
export const financeChance = (g: TownGov, fin: Finance, extra = 0): number => (fin === 'own' ? 1 : fin === 'grant' ? clamp(0.4 + 0.4 * g.rel + extra, 0.06, 0.92) : clamp(0.55 + 0.4 * g.rel - 0.7 * g.debt + extra, 0.04, 0.92));
/** Beruházás indítása. A pályázat és a hitel elbukhat; a saját forrás évekre leköti a működési keretet. */
export function startProject(w: World, key: string, g: TownGov, id: string, fin: Finance, r: Rng, extra = 0): Outcome {
  const why = projectBlock(w, key, g, id); if (why) return { ok: false, text: why }; const d = PROJECT.get(id)!;
  if (fin === 'loan' && g.debt + d.cost > 0.9) return { ok: false, text: 'Ekkora adósság mellett újabb hitel nem vehető fel.' };
  if (!r.bool(financeChance(g, fin, extra))) { g.wait[id] = w.day + 365; const t = fin === 'grant' ? `${d.name}: a pályázat nem nyert.` : `${d.name}: a Kormány nem járult hozzá a hitelfelvételhez.`; note(w, g, t); if (fin === 'loan') localNews(w, key, g, `A Kormány nem járult hozzá ${townName(key)} hitelfelvételéhez`, `${kindOf(key)} fejlesztési hitelt kért erre: ${low(d.name)}. A kérelem egy év múlva nyújtható be újra.`, -0.15); return { ok: true, text: t }; }
  if (fin === 'loan') g.debt += d.cost; g.proj.push({ id, left: d.months, fin }); const t = `Elindult: ${d.name} (${FINANCE_HU[fin]}, ${Math.round(d.months / 12 * 10) / 10} év).`; note(w, g, t); return { ok: true, text: t };
}
/** A polgármesteri hivatal döntései, amikor nem a játékos vezeti a települést: évente egyszer, a költségvetés elfogadásakor. Pártsemleges szabályok. */
function aiBudget(w: World, key: string, g: TownGov, r: Rng): void {
  const need = defaults(key); let weak = 0; for (let k = 1; k < NQ; k++) if (g.q[k] < g.q[weak]) weak = k;
  const s = need.slice(); s[weak] *= 1.25; if (g.biz < 0.92) s[DEV] *= 1.5; g.spend = norm(s);
  if (g.debt > 0.45 && g.res < 0.9) { g.res = Math.min(1, g.res + 0.1); note(w, g, 'A testület megemelte a lakossági helyi adókat az adósság miatt.'); } else if (g.sat < 38 && g.debt < 0.15 && g.res > 0.2) { g.res = Math.max(0, g.res - 0.1); note(w, g, 'A testület csökkentette a lakossági helyi adókat.'); }
  if (g.biz < 0.85 && g.tax > 1.6) { g.tax = Math.round((g.tax - 0.2) * 10) / 10; note(w, g, `Az iparűzési adó kulcsa ${g.tax.toFixed(1).replace('.', ',')}%-ra csökkent.`); } else if (g.biz > 1.02 && g.tax < TAX_MAX && g.debt > 0.2) { g.tax = Math.min(TAX_MAX, Math.round((g.tax + 0.2) * 10) / 10); note(w, g, `Az iparűzési adó kulcsa ${g.tax.toFixed(1).replace('.', ',')}%-ra nőtt.`); }
  if (!g.proj.length && g.debt < 0.3 && r.bool(0.3)) {
    const area = AREAS[weak].id, cand = PROJECTS.filter((d) => !projectBlock(w, key, g, d.id) && (d.boost[area] || (g.biz < 0.95 && d.biz))), d = cand.length ? r.pick(cand) : undefined;
    if (d) startProject(w, key, g, d.id, g.rel > 0.15 ? 'grant' : g.debt < 0.15 ? 'loan' : 'own', r);
  }
}
/** Havi léptetés: a mutatók lassan követik a ráfordítást; a beruházások elkészülnek; januárban költségvetés készül. */
export function stepLocalGov(w: World, r: Rng): void {
  if (!ensureGov(w)) return; const st = w.local!, n = w.nation, t = ymd(w.day), dt = 1 / 12;
  for (const key of Object.keys(st.gov!)) {
    const g = st.gov![key], bloc = mayorBloc(st, key);
    if (t.m === 1) { g.hist.push(Math.round(g.sat)); if (g.hist.length > 40) g.hist.shift(); if (g.cut) delete g.cut; if (!g.you) aiBudget(w, key, g, r); }
    const b = budgetOf(w, key, g);
    for (let k = 0; k < NQ; k++) g.q[k] = clamp(g.q[k] + ((clamp(target(b.x[k]) + boostOf(g, t.y, k), 0, 1) - g.q[k]) * dt) / AREAS[k].tau, 0, 1);
    g.biz = clamp(g.biz + ((bizTarget(g, b.x, t.y) - g.biz) * dt) / 6, 0.5, 1.7);
    g.debt = Math.max(0, g.debt * (1 - dt / 12)); if (g.debt < 0.002) g.debt = 0;
    g.rel = clamp(g.rel + (relTarget(n, bloc) + (g.relBoost ?? 0) - g.rel) * dt, -1, 1); if (g.relBoost) { g.relBoost *= 1 - dt / 3; if (Math.abs(g.relBoost) < 0.01) delete g.relBoost; }
    g.sat = clamp(g.sat + ((satTarget(w, key, g) - g.sat) * dt) / 1.2 + r.n(0, 0.35), 5, 95);
    for (const p of g.proj) p.left--; const fin = g.proj.filter((p) => p.left <= 0); if (fin.length) { g.proj = g.proj.filter((p) => p.left > 0); for (const p of fin) { const d = PROJECT.get(p.id); g.done[p.id] = t.y; note(w, g, `Elkészült: ${d?.name ?? p.id}.`); g.sat = clamp(g.sat + 2, 5, 95); if (d) localNews(w, key, g, `${townName(key)}: elkészült ${the(low(d.name))} ${low(d.name)}`, `${d.hint} A beruházás ${p.fin === 'own' ? 'saját forrásból' : p.fin === 'loan' ? 'fejlesztési hitelből' : 'pályázati forrásból'} valósult meg.`, 0.2); } }
    // a helyi kormányzás visszahat az országos politikára: a pártjelölt polgármester megítélése a párt helyi támogatottságát kis mértékben mozdítja
    const P = n.parties.find((p) => p.id === bloc && p.active), ci = key === CAPITAL_KEY ? -1 : ROWS[+key].o, c = ci >= 0 ? n.cons[ci] : undefined, want = P && c ? 0.1 * clamp((g.sat - 50) / 30, -1, 1) * Math.min(1, townPop(key) / Math.max(1, c.electors * 1.25)) : 0;
    if (c && (g.pushTo ?? '') !== (P?.id ?? '')) { if (g.pushTo && g.push && c.base[g.pushTo] !== undefined) c.base[g.pushTo] -= g.push; g.push = 0; if (P) g.pushTo = P.id; else delete g.pushTo; }
    if (c && P && c.base[P.id] !== undefined) { const d = want - g.push; if (Math.abs(d) > 0.002) { c.base[P.id] += d; g.push = want; } }
  }
}
/** A hivatalban lévő polgármester előnye vagy hátránya a választáson a település állapota alapján (1 = semleges). */
export const incumbentFactor = (st: LocalState | undefined, i: number): number => { const g = govOf(st, i); return g ? clamp(1 + 0.012 * (g.sat - 50), 0.7, 1.35) : 1; };
export const areaName = (k: number): string => AREAS[k].name;
/** A település rövid minősítése a mutatókból, a felülethez. */
export const grade = (v: number): string => (v >= 0.66 ? 'kiváló' : v >= 0.56 ? 'jó' : v >= 0.45 ? 'közepes' : v >= 0.35 ? 'gyenge' : 'leromlott');
