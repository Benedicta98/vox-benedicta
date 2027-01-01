/**
 * Dokumentált kiinduló tények a nemzetközi kapcsolatokhoz (data/intl/seed.json): a kezdőnapon már érvényes szankciós rendszerek,
 * hatályos vagy aláírt megállapodások, az uniós tagjelöltek állapota, a soros elnökségek, a csúcstalálkozók ismert házigazdái és időpontjai,
 * az együttműködési formátumok. Minden tétel forrással szerepel az adatfájlban; a bizonytalan tételek jele: u.
 * Ami a kezdőnap után történt, az nem töltődik be: azt a szimuláció alakítja.
 * A dokumentált megállapodások és szankciók gazdasági hatását a kiinduló kereskedelmi adatok már tartalmazzák, ezért betöltéskor nem keletkezik sokk.
 */
import type { CountryId, Intl, Pact, Sanction, World } from '../world/types.ts';
import { dayOf, iso, parseDay, ymd } from '../core/calendar.ts';
import { clamp } from '../core/dmath.ts';
import { rngOf } from '../game/context.ts';
import seedJson from '../../data/intl/seed.json' with { type: 'json' };
import histJson from '../../data/hu/history/world.json' with { type: 'json' };
import bordersJson from '../../data/intl/borders.json' with { type: 'json' };

export interface SeedFormat { id: string; hu: string; since: number; m: CountryId[]; council?: boolean; u?: boolean; src: string[] }
interface SeedSanction { by: string; on: CountryId; lvl: number; since: string; until?: string; why: Sanction['why']; ref?: CountryId; needs?: 'war'; hold?: boolean; renew?: string[]; fixed?: [string, string, number][]; u?: boolean; src: string[]; note?: string }
interface SeedPact { name: string; a?: string; b?: string; bs?: CountryId[]; multi?: CountryId[]; force?: string; signed?: string; st?: 'signed' | 'talks'; prog?: number; joined?: Record<CountryId, string>; until?: string; u?: boolean; note?: string; src: string[] }
interface SeedCand { id: CountryId; applied: string; candidate?: string; talks?: string; prog?: number; asOf?: string; frozen?: boolean; u?: boolean; note?: string; src: string[] }
interface Seed {
  version: string; note: string; energy: { ids: CountryId[]; unsure: CountryId[]; src: string[]; note: string }; formats: SeedFormat[]; p5: CountryId[]; g7order: CountryId[];
  presidency: { list: [string, CountryId][]; src: string[]; note: string }; hosts: Record<string, Record<string, CountryId>>; dates: Record<string, Record<string, string>>; skip: Record<string, number[]>; unsureDates: string[];
  bricsOrder: CountryId[]; brics: { id: CountryId; since: string; u?: boolean }[]; natoNext: CountryId; summitSrc: Record<string, string[]>;
  sanctions: SeedSanction[]; pacts: SeedPact[]; candidates: SeedCand[]; shy: { ids: CountryId[]; note: string }; norec: Record<CountryId, { ids: CountryId[]; u?: boolean; note: string }>; rivals: { u?: boolean; note: string; list: [CountryId, CountryId, string, number, string][] }; mff: { periods: [number, number][]; agreed: number; src: string[]; note: string };
}
export const SEED = seedJson as unknown as Seed;
/** Dokumentált csatlakozási napok (Wikidata, a történelmi kezdőpontok adatfájlja): [szervezet, ország, tag ettől a naptól]. */
const JOINED = (histJson as unknown as { membership: [string, string, string | null, string | null][] }).membership;
/** A legnagyobb nettó kőolaj- és földgázexportőrök: az ellenük hozott ágazati szankció megmozdítja a világpiaci energiaárat. */
export const ENERGY = new Set<CountryId>(SEED.energy.ids);
/** Együttműködési formátumok. council: a tagok az EU Tanácsában egyeztetik az álláspontjukat. */
export const FORMATS: SeedFormat[] = SEED.formats;
/** A Biztonsági Tanács állandó tagjai. */
export const P5: CountryId[] = SEED.p5;
/** Gazdag európai országok, amelyek korábban elutasították vagy visszavonták a csatlakozást. */
export const SHY = new Set<CountryId>(SEED.shy.ids);
/** Tagállamok, amelyek a megadott jelöltet nem ismerik el államként (dokumentált állapot; bizonytalan jelöléssel). */
export const noRec = (cand: CountryId, member: CountryId): boolean => !!SEED.norec?.[cand]?.ids.includes(member);
const BORDERS = (bordersJson as unknown as { pairs: Record<CountryId, CountryId[]> }).pairs;
/** Van-e a két országnak közös szárazföldi határa (a világtérkép közös határíveiből számított adat). */
export const landNb = (a: CountryId, b: CountryId): boolean => !!BORDERS[a]?.includes(b);
export const landNbs = (a: CountryId): CountryId[] => BORDERS[a] ?? [];
/** Tartós szembenállás a két ország között a kiinduló adatok szerint (a felület jelöléséhez). */
export const rivalDoc = (a: CountryId, b: CountryId): string | undefined => SEED.rivals?.list.find((x) => (x[0] === a && x[1] === b) || (x[0] === b && x[1] === a))?.[4];
/** A kétoldalú kereskedelem célszorzója szankciós szintenként (0: nincs, 1: célzott, 2: ágazati, 3: átfogó). A modell feltevése. */
export const SANC_MULT = [1, 0.92, 0.6, 0.3];

/** Az EU Tanácsának dokumentált soros elnöke a megadott napon (félévenként vált); a rögzített beosztáson kívül nincs adat. */
export function presidencyDoc(day: number): CountryId | null {
  const t = ymd(day), key = `${t.y}-${t.m <= 6 ? '01' : '07'}`; return SEED.presidency.list.find((x) => x[0] === key)?.[1] ?? null;
}
/** A rögzített beosztás utáni sorrend: a modell feltevése szerint a legutóbbi teljes kör ismétlődik. */
export function presidencySim(day: number, members: CountryId[]): CountryId | null {
  const L = SEED.presidency.list, last = L[L.length - 1][0], t = ymd(day), half = (t.y - +last.slice(0, 4)) * 2 + (t.m <= 6 ? 0 : 1) - (last.endsWith('07') ? 1 : 0);
  const order = [...new Set(L.slice(-27).map((x) => x[1]))].filter((id) => members.includes(id)); for (const m of [...members].sort()) if (!order.includes(m)) order.push(m);
  return order.length ? order[(((half - 1) % order.length) + order.length) % order.length] : null;
}
/** Egy csúcstalálkozó dokumentált házigazdája, időpontja, illetve az, hogy az adott évben dokumentáltan elmarad-e. */
export const hostDoc = (f: string, year: number): CountryId | undefined => SEED.hosts[f]?.[String(year)];
export const dateDoc = (f: string, year: number): number | undefined => { const d = SEED.dates[f]?.[String(year)]; return d ? parseDay(d) : undefined; };
export const skipDoc = (f: string, year: number): boolean => !!SEED.skip[f]?.includes(year);
/** A többéves pénzügyi keret időszaka az adott évben: a dokumentált időszakok, utánuk hétévenként folytatva. */
export function mffAt(y: number): [number, number] {
  const P = SEED.mff.periods; for (const p of P) if (y >= p[0] && y <= p[1]) return [p[0], p[1]];
  const last = P[P.length - 1]; if (y < P[0][0]) return [y, P[0][0] - 1];
  const k = Math.floor((y - last[1] - 1) / 7); return [last[1] + 1 + 7 * k, last[1] + 7 + 7 * k];
}

/** A tartós szembenállások hatása a kiinduló viszonyokra; `pick`: mely országpárokra. A játszott ország párjai kimaradnak (a mély modellel játszott Egyesült Államokét a newgame.ts pótolja, mert az a világ számára háttérország). */
export function seedRivals(w: World, pick: (a: CountryId, b: CountryId) => boolean): void {
  const d0 = iso(w.start); for (const [a, b, since, v] of SEED.rivals?.list ?? []) if (since <= d0 && w.countries[a] && w.countries[b] && pick(a, b)) { const key = a < b ? a + '|' + b : b + '|' + a; w.rel[key] = clamp((w.rel[key] ?? 0) - v, -100, 100); }
}
/** A kezdőnapon érvényes dokumentált tételek betöltése egy frissen létrehozott állapotba. */
export function seedIntl(w: World, I: Intl): void {
  const d0 = iso(w.start), eu = (id: string): boolean => !!w.countries[id]?.orgs.includes('EU'), nEU = Object.values(w.countries).filter((c) => c.orgs.includes('EU')).length;
  const has = (id: string): boolean => (id === 'EU' ? nEU >= 6 : !!w.countries[id]);
  let k = 0; const r0 = rngOf(w, 'intl0');
  for (const s of SEED.sanctions) {
    if (s.since > d0 || (s.until && s.until <= d0) || !has(s.by) || !w.countries[s.on] || (s.by !== 'EU' && eu(s.by))) continue;
    // a háborúhoz kötött rendszer csak akkor töltődik be, ha a háború a játék kezdőnapján is tart
    if (s.needs === 'war' && !w.wars.some((x) => x.intensity > 0 && x.a === s.on && (!s.ref || x.b === s.ref))) continue;
    const x: Sanction = { id: 'sa' + I.seq++, by: s.by, on: s.on, lvl: s.lvl, since: parseDay(s.since), why: s.why, review: 0, doc: true, base: s.lvl };
    if (s.ref) x.ref = s.ref; if (s.hold) x.hold = true; if (s.u) x.u = true;
    const fx = s.fixed?.filter((f) => f[0] <= d0).pop(), t = ymd(w.start);
    if (fx) { x.review = parseDay(fx[1]); x.period = fx[2]; }
    else if (s.renew) x.review = s.renew.map((md) => parseDay(`${t.y}-${md}`)).concat(s.renew.map((md) => parseDay(`${t.y + 1}-${md}`))).filter((d) => d > w.start + 20).sort((a, b) => a - b)[0];
    else x.review = w.start + 120 + ((k++ * 53) % 240);
    I.sanctions.push(x);
    // a hatályos szankció a rossz viszony dokumentált jele: a kiinduló viszony ennek megfelelően alacsonyabb (uniós rendszernél tagállamonként kisebb mértékben)
    for (const m of s.by === 'EU' ? Object.keys(w.countries).filter(eu) : [s.by]) { if (m === s.on) continue; const key = m < s.on ? m + '|' + s.on : s.on + '|' + m; w.rel[key] = clamp((w.rel[key] ?? 0) - (s.by === 'EU' ? 8 : 12) * s.lvl, -100, 100); }
  }
  // tartós szembenállások: csak a kiinduló viszonyt állítják be (bizonytalan jelölésű általános ismeret), a folytatás a szimuláció eredménye
  seedRivals(w, (a, b) => w.focus !== a && w.focus !== b);
  for (const p of SEED.pacts) {
    const day = p.force ?? p.signed; if (!day || day > d0 || (p.until && p.until <= d0)) continue;
    const add = (a: string, b: string, multi?: CountryId[], from = day): void => {
      const x: Pact = { id: 'pa' + I.seq++, kind: 'fta', name: p.name, a, b, st: 'force', day: parseDay(from), prog: 1, doc: true }; if (multi) x.multi = multi; if (p.u) x.u = true; if (p.note) x.note = p.note;
      if (p.st === 'signed') { x.st = 'signed'; x.force = w.start + r0.int(120, 600); } // az aláírás dokumentált, a hatálybalépés napja a szimuláció eredménye
      else if (p.st === 'talks') { x.st = 'talks'; x.prog = Math.min(0.97, (p.prog ?? 0.5) - r0.range(0, 0.08)); } // a tárgyalások hátralévő ideje a szimuláció eredménye
      else x.force = parseDay(from);
      I.pacts.push(x);
    };
    if (p.multi) { const m = p.multi.filter((id) => w.countries[id] && (p.joined?.[id] ?? day) <= d0); if (m.length >= 2) add(m[0], m[1], m); }
    else for (const b of p.bs ?? [p.b!]) { if (!has(p.a!) || !has(b) || (p.a === 'EU' && eu(b)) || (p.joined?.[b] ?? day) > d0) continue; add(p.a!, b, undefined, p.joined?.[b] ?? day); }
  }
  for (const c of SEED.candidates) {
    if (!w.countries[c.id] || eu(c.id) || c.applied > d0 || nEU < 6) continue;
    const st = c.talks && c.talks <= d0 ? 2 : c.candidate && c.candidate <= d0 ? 1 : 0, since = parseDay(st === 2 ? c.talks! : st === 1 ? c.candidate! : c.applied);
    // az előrehaladás a rögzítés napjára (asOf) vonatkozik: korábbi kezdőnapnál időarányosan kisebb
    const asOf = c.asOf ? parseDay(c.asOf) : w.start, prog = st === 2 ? (c.prog ?? 0) * clamp((w.start - since) / Math.max(1, asOf - since), 0, 1) : 0;
    I.eu.cand[c.id] = { st, since, prog: Math.round(prog * 1000) / 1000, doc: true, ...(c.frozen && (c.id !== 'TUR' || d0 >= '2018-06-26') ? { wait: w.start + 1095 } : {}), ...(c.u ? { u: true } : {}) };
  }
  // Történelmi kezdőpont: a mai tagállamok korábbi csatlakozási folyamatának dátumai nincsenek a gyűjtésben, csak a belépés dokumentált napja.
  // A kiinduló állapot ebből visszaszámolt becslés (bizonytalan adatként jelölve): hat éven belüli belépésnél a tárgyalások már folynak,
  // nyolc éven belül az ország tagjelölt, tíz éven belül kérelmező. A belépés napja nem előre rögzített: a folyamat a játékban dől el.
  if (nEU >= 6) for (const [org, id, from] of JOINED) {
    if (org !== 'EU' || !from || from <= d0 || !w.countries[id] || eu(id) || I.eu.cand[id]) continue;
    const T = (parseDay(from) - w.start) / 365.25; if (T > 10) continue;
    I.eu.cand[id] = T <= 6 ? { st: 2, since: w.start - Math.round(365 * clamp(6 - T, 0.3, 5)), prog: Math.round(clamp(1 - T / 6.5, 0.08, 0.97) * 1000) / 1000, doc: true, u: true } : { st: T <= 8 ? 1 : 0, since: w.start - 400, prog: 0, doc: true, u: true };
  }
  // a többéves pénzügyi keret: a kezdőnapon futó időszak elfogadott, a következőről a játékban születik döntés
  const [from, to] = mffAt(ymd(w.start).y); I.eu.mff = { from, to, size: 1.1, round: 0, done: true };
  void dayOf;
}
