/**
 * Magyarország történelmi kezdőpontjai (1990, 1994, 1998, 2002, 2006, 2010, 2014): ELŐKÉSZÍTETT, hiányos adatkészletek.
 * Minden tényadat a data/hu/history fájljaiból jön (építő: tools/data/hu-history.mjs), a forrásával együtt; új évet adat hozzáadásával lehet felvenni.
 * A kezdőnap után minden a szimuláció terméke. Amit a forrás nem igazol, az nincs betöltve, és a hiánylistán szerepel (docs/TORTENELMI_KEZDOPONTOK.md).
 */
import y1990 from '../../../data/hu/history/1990.json' with { type: 'json' };
import y1994 from '../../../data/hu/history/1994.json' with { type: 'json' };
import y1998 from '../../../data/hu/history/1998.json' with { type: 'json' };
import y2002 from '../../../data/hu/history/2002.json' with { type: 'json' };
import y2006 from '../../../data/hu/history/2006.json' with { type: 'json' };
import y2010 from '../../../data/hu/history/2010.json' with { type: 'json' };
import y2014 from '../../../data/hu/history/2014.json' with { type: 'json' };
import worldJson from '../../../data/hu/history/world.json' with { type: 'json' };
import type { Country, InstitutionSpec } from '../../world/types.ts';
import type { DatedChamber } from '../../world/build.ts';
import { HU, HIST_PEOPLE } from '../../people/db.ts';
import { GROUPS, HISTORIC } from '../../people/seed.ts';
import { HU_INST, SCENARIOS, type MacroSeed, type PartySeed, type Scenario } from './hungary.ts';

export interface HistOevk { id: string; region: string; no: number; seat: string | null; lon?: number; lat?: number; electors: number; turnout: number; round: number; by: string | null; name: string | null; win: string; inferred?: boolean; smc: Record<string, number>; list: Record<string, number> }
export interface HistCounty { id: string; name?: string; seats?: number; smc?: number; electors?: number; voted?: number; valid?: number; votes: Record<string, number>; round?: number }
export interface HistRules { law: string; seats: number; smc: number; regional?: number; national: number; threshold: number; joint2?: number; joint3?: number; kind: 'hu' | 'hu89'; thresholdNote?: string }
export interface HistOfficial { url: string; rows: { key: string; smc: number; regional: number; national: number; total: number }[]; total: number[]; note?: string }
export interface HistComputed { smc: Record<string, number>; regional: Record<string, number>; national: Record<string, number>; moved: number; nationalSeats: number; fragments: Record<string, number>; /** az egyéni ág töredékszavazatai országos listánként */ smcFragments: Record<string, number>; qualified: string[]; diff: string[]; thresholdBounds: { smallestSeated: number; largestUnseated: number }; missingRows?: number; inferredWinners?: string[] }
export interface HistMacro extends MacroSeed { fx: number; pop: number; old: number; young: number; exactYear: boolean }
export interface HistFile {
  status: string; year: number; retrieved: string; sources: { id: string; title: string; url: string }[];
  election: { round1: string; round2: string | null; round2Note?: string; electors: number; voted: number; valid: number; turnout: number; listValid: number; secondRound?: { held: number; electors: number; voted: number; turnout: number }; smcRounds?: { first: number; second: number; invalidFirst: number; vacant: number }; lists: { key: string; name?: string; votes: number; share: number; members: number }[]; official: HistOfficial; computed?: HistComputed };
  rules: HistRules; counties: HistCounty[]; oevk?: HistOevk[];
  scenario: { id: string; start: string; govSince: string; lastElection: string; presidentUntil: string; parties: (PartySeed & { foundedUnknown?: boolean })[]; gov: string[]; groups: Record<string, string>; /** a listák megosztása a kezdőpont pártjai között (közös listánál becslés) */ split: Record<string, Record<string, number>>; valid: number; turnout: number; macro: HistMacro; postal: Record<string, number>; cons: 'oevk' | 'h89' };
  government: { pm: { q: string; name: string; since: string }; parties: string[]; ministers: { q: string; name: string; title: string; since: string; party: string | null }[]; president: { q: string; name: string; since: string; until: string }; speaker: { q: string; name: string; since: string } | null; chairs: { party: string; q: string; name: string; since: string }[]; factions: Record<string, number>; documentedMps: number };
  macro: { year: number; source: string; url: string; updated: string; notes: string[] }; jointSmc?: { id: string; by: string; party: string; how: string }[]; notes: string[]; missing: string[];
}
/** A történelmi kezdőpont a közös kezdőpont-leírás kiegészítve az évhez tartozó adatfájllal és a készültség jelölésével. */
export interface HistScenario extends Scenario { hist: HistFile; /** rövid készültségi címke a kezdőképernyőn */ complete: string; /** mi valós (forrással igazolt) */ real: string[]; /** mi hiányzik vagy közelítés */ missing: string[] }

/** Az 1989. évi XXXIV. törvény szerinti intézményi keret: 386 képviselő, 176 egyéni választókerület, 152 területi és legalább 58 országos listás mandátum. A választási szabályokon kívüli mezők a mai modulból átvett modellfeltevések. */
export const HU89_INST: InstitutionSpec = { ...structuredClone(HU_INST), version: '1989.XXXIV', source: '1989. évi XXXIV. törvény (az NVI által közzétett, 2002-ben hatályos szöveg). Modellfeltevés: az államfő választása és vétója, a kormányfő megválasztása, a bizalmatlansági indítvány és az alkotmánymódosítás szabálya a mai modulból átvett érték, a korabeli alkotmányszöveggel nincs ellenőrizve.', lower: { name: 'Országgyűlés', seats: 386, termMonths: 48, elected: true }, electoral: { kind: 'hu89', formula: 'dhondt', threshold: 0.05, smcSeats: 176, listSeats: 210, winnerCompensation: false } };
/** A 2011. évi CCIII. törvény szabályai az elfogadását (2011. december 23.) követő első általános választástól érvényesek. Modellszabály: az e napon vagy utána tartott első választás már az új rendszerben zajlik. */
export const REFORM_FROM = '2012-01-01';

const MONTH = ['január', 'február', 'március', 'április', 'május', 'június', 'július', 'augusztus', 'szeptember', 'október', 'november', 'december'];
const FILES = [y1990, y1994, y1998, y2002, y2006, y2010, y2014] as unknown as HistFile[];
/** A területi listák mandátumszáma megyénként (a törvény 2. számú melléklete), az adatfájlból. */
export const REGIONAL_SEATS: Record<string, number> = Object.fromEntries((FILES[0].counties ?? []).map((c) => [c.id, c.seats ?? 0]));
/** A megyék korabeli megnevezése (a törvény melléklete szerint). */
export const COUNTY_NAMES: Record<string, string> = Object.fromEntries((FILES[0].counties ?? []).map((c) => [c.id, c.name ?? c.id]));
/** A kezdőnapot követő első országgyűlési választás a játék saját szabálya szerint: a negyedik év áprilisának második vasárnapja. */
const nextElection = (last: string): string => { const y = +last.slice(0, 4) + 4; let d = Math.floor(Date.UTC(y, 3, 1) / 864e5); while ((((d + 4) % 7) + 7) % 7) d++; return new Date((d + 7) * 864e5).toISOString().slice(0, 10); };
const COMMON_MISSING = ['a helyi önkormányzati réteg nincs betöltve (korabeli települési adat nincs); az első szimulált önkormányzati választás 2014-ben van', 'a külvilág a mai országokból és mai gazdasági adataikból áll (a korabeli államok, határok és gazdasági adatok nincsenek betöltve); a külföldi vezetők közül csak az szerepel névvel, akinek a hivatali ideje a kezdőnapra dokumentált', 'a nemzetközi szervezetek közül a külföldi országoknál csak az EU-, a NATO- és az eurótagság van betöltve a kezdőnap szerint; a többi szervezet tagsága nem szerepel', 'Magyarország NATO- és EU-csatlakozása a szimulációban nem történik meg (nincs rá mechanika); európai parlamenti választás csak akkor van, ha az ország a kezdőnapon már tag', 'a megyék gazdasági és népességszerkezeti mutatói mai KSH-adatok (korabeli megyei adat nincs betöltve)'];
function make(f: HistFile): HistScenario {
  const s = f.scenario, old = s.cons === 'h89', g = f.government, y = f.year, mo = MONTH[+s.start.slice(5, 7) - 1], c = f.election.computed;
  const chairs = g.chairs.length ? `${g.chairs.length} dokumentált pártelnök` : 'dokumentált pártelnök nincs';
  const real = [
    `hivatalos választási eredmény (NVI): országos, megyei és választókerületi szavazatok, mandátumok${c ? (c.diff.length ? ' – a listás kiosztás a hivatalossal egyezik, az egyéni összesítőben eltérés: ' + c.diff.join('; ') : ' – a számított kiosztás pártonként egyezik a hivatalossal') : ''}`,
    `kormányfő (${g.pm.name}), ${g.ministers.length} miniszter, államfő (${g.president.name})${g.speaker ? `, házelnök (${g.speaker.name})` : ''} – Wikidata`,
    `${Math.min(g.documentedMps, f.rules.seats)} / ${f.rules.seats} képviselő dokumentált frakcióval${old ? ' és egyéni választókerülettel' : ''}; ${chairs}`,
    `választási szabályok: ${f.rules.law}${old ? ' (386 mandátum: 176 egyéni két fordulóban, 152 területi listás, legalább 58 országos listás)' : ' (199 mandátum: 106 egyéni, 93 országos listás)'}`,
    `makroadatok: Világbank, ${f.macro.year}. év${s.macro.exactYear ? '' : ' (egyes mutatók a legközelebbi elérhető évből: becslés)'}`,
  ];
  const thr = old && y < 1994 ? ['az 1990-ben érvényes bejutási küszöb értéke megnyitott forrásból nem volt megerősíthető: a kezdőpont a törvény 2002-ben hatályos szövegének 5 százalékát használja (az 1990-es mandátumkiosztást ez nem érinti)'] : [];
  const void1 = old ? (f.counties ?? []).filter((x) => x.round === 2).map((x) => COUNTY_NAMES[x.id] ?? x.id) : [];
  const sup = [...(void1.length ? [`${void1.join(' és ')} megyében az első forduló érvénytelen volt: a hivatalos listás eredmény itt a második fordulóé, ehhez körzeti bontás nincs, ezért e megyék körzeti kiinduló arányai a megyei eredményhez igazított becslések`] : []), ...(old ? ['a kezdőnapi országos támogatottság a körzetenkénti hivatalos listás arányokból a modell részvételi súlyaival összegzett érték, ezért pártonként néhány tized százalékponttal eltérhet a hivatalos országos listás eredménytől'] : [])];
  const missing = [...f.missing.filter((m) => !/alapítás éve/.test(m)), ...thr, ...sup, ...(old ? ['az alkotmányos szabályok (az államfő választása és vétója, a bizalmatlansági indítvány, az alkotmánymódosítás) a mai modulból átvett modellfeltevések: a korabeli alkotmányszöveggel nincsenek ellenőrizve', 'a politikusokhoz nincs korabeli portré betöltve (akinek a mai adatbázisban van képe, annál mai fénykép jelenik meg)', 'a 2011 előtti 176 választókerület határai nincsenek betöltve: a térkép a mai körzethatárokat rajzolja, mindegyiken a hozzá legközelebbi korabeli körzet eredményével (közelítés)'] : ['az egyéni választókerületek a mai (2024-es) beosztás szerint szerepelnek; a 2014-es körzeti eredmény megyei szintről becsült']), ...COMMON_MISSING];
  return {
    id: s.id, label: `${y}. ${mo} – a(z) ${y}. évi választás után`.replace('a(z) 1', 'az 1').replace('a(z) 2', 'a 2'), en: `${y} – after the ${y} election (prepared, incomplete)`, mode: 'alt', start: s.start, electionDay: nextElection(s.lastElection), lastElection: s.lastElection, govSince: s.govSince, presidentUntil: s.presidentUntil, localLast: '',
    parties: s.parties, gov: s.gov, macro: s.macro, postal: s.postal, valid: s.valid, turnout: s.turnout,
    note: `Előkészítve, hiányos. Valós: a ${y}. évi hivatalos választási eredmény, a kormány és az államfő, a dokumentált képviselők. Hiányzik többek között: ${f.missing.length ? f.missing.slice(-2).join('; ') + '; ' : ''}helyi önkormányzatok, korabeli külvilág.`,
    hist: f, complete: `előkészítve, hiányos (${missing.length} ismert hiány)`, real, missing,
  };
}
export const HIST_SCENARIOS: HistScenario[] = FILES.map(make);
export const histScenario = (id?: string | null): HistScenario | undefined => HIST_SCENARIOS.find((s) => s.id === id);
/**
 * A magyar kezdőpontok közül az, amelyik a megadott napon hivatalban lévő kormányt írja le; parlamenti és kormányadata országazonosító szerint: ebből épül az ország sora akkor,
 * amikor nem ez a játszott ország. Így a játszott és a nem játszott Magyarország ugyanabból a választásból és ugyanazzal a kormánnyal indul.
 * A kiválasztás: azok a kezdőpontok jönnek szóba, amelyeknek a kormánya a napig hivatalba lépett; közülük a legkésőbbi választásé és kormányalakításé számít. Ha ugyanazt a kormányt
 * több kezdőpont is leírja, a legkésőbbi, amelyik nem későbbi a napnál; ha ilyen nincs (a kormány a kezdőpont napja előtt alakult, és addig nem változott), a legkorábbi későbbi.
 * Az első kormány hivatalba lépése előtt üres: ott az általános országadat marad.
 */
export function datedChambers(day: string): Record<string, DatedChamber> {
  const C = [...SCENARIOS, ...HIST_SCENARIOS].filter((s) => s.govSince <= day); if (!C.length) return {};
  const top = C.reduce((a, s) => (s.lastElection > a.lastElection || (s.lastElection === a.lastElection && s.govSince > a.govSince) ? s : a)), same = C.filter((s) => s.lastElection === top.lastElection && s.govSince === top.govSince);
  const sc = same.filter((s) => s.start <= day).sort((x, y) => (x.start < y.start ? 1 : -1))[0] ?? same.sort((x, y) => (x.start < y.start ? -1 : 1))[0];
  return { HUN: { seats: histScenario(sc.id)?.hist.rules.seats ?? HU_INST.lower.seats, lastElection: sc.lastElection, electionDay: sc.electionDay, govSince: sc.govSince, gov: sc.gov, polled: sc.id === 'hu-2026-01', parties: sc.parties } };
}
export const isHistoric = (id?: string | null): boolean => !!histScenario(id);
// a dokumentált személyek és a frakció → párt megfeleltetés bejegyzése (az 1990–2010-es kezdőpontok saját személylistát használnak)
for (const s of HIST_SCENARIOS) { GROUPS[s.id] = s.hist.scenario.groups; HISTORIC[s.id] = { people: s.hist.scenario.cons === 'h89' ? HIST_PEOPLE : HU.people, old: true }; }

/**
 * Történelmi kezdőpont indítása a közös úton: a kezdőpont csak a hívás idejére kerül a kezdőpontok listájába,
 * így a meglévő négy kezdőpont listája és viselkedése változatlan. Nullát ad, ha az azonosító nem történelmi kezdőpont (vagy már fut a hívás).
 */
export function withHistoric<T>(id: string | undefined, run: () => T): T | null {
  const sc = histScenario(id); if (!sc || SCENARIOS.includes(sc)) return null;
  SCENARIOS.push(sc); try { return run(); } finally { SCENARIOS.splice(SCENARIOS.indexOf(sc), 1); }
}

/**
 * Dokumentált együttműködések a kezdőnapon, pártpáronként: közös kormányzás a kezdőnapon, közös jelöltek vagy közös lista a legutóbbi választáson,
 * közös kormányzás az előző betöltött kezdőnapon. Az együttműködés ténye forrásból származik, a hozzá rendelt viszonyszám modellérték.
 */
export function historicRelations(id?: string | null): [string, string, number][] {
  const i = HIST_SCENARIOS.findIndex((s) => s.id === id); if (i < 0) return [];
  const f = HIST_SCENARIOS[i].hist, ids = new Set(f.scenario.parties.map((p) => p.id)), out = new Map<string, number>();
  const pairs = (l: string[], v: number): void => { const m = [...new Set(l)].filter((p) => ids.has(p) && p !== 'EGYEB'); for (const a of m) for (const b of m) if (a < b) out.set(a + '|' + b, Math.max(out.get(a + '|' + b) ?? 0, v)); };
  if (i > 0) pairs(HIST_SCENARIOS[i - 1].hist.scenario.gov, 20);
  const keys = new Set<string>([...f.election.lists.map((l) => l.key), ...f.election.official.rows.map((r) => r.key), ...(f.oevk ?? []).flatMap((o) => Object.keys(o.smc))]);
  for (const k of keys) if (k.includes('+')) pairs(k.split('+'), 30);
  pairs(f.scenario.gov, 40);
  return [...out].map(([k, v]) => { const [a, b] = k.split('|'); return [a, b, v]; });
}
/** A dokumentált együttműködések beírása a pártok kezdő viszonyaiba (a véletlen kezdőérték fele megmarad). */
export function applyHistoricRelations(parties: { id: string; relations: Record<string, number> }[], id?: string | null): void {
  for (const [a, b, v] of historicRelations(id)) for (const [x, y] of [[a, b], [b, a]]) { const p = parties.find((q) => q.id === x); if (p) p.relations[y] = Math.round((0.5 * (p.relations[y] ?? 0) + v) * 100) / 100; }
}

interface WorldFile { membership: [string, string, string, string | null][]; inception: Record<string, string>; hungary: Record<string, string> }
const WORLD = worldJson as unknown as WorldFile;
/** Magyarország dokumentált csatlakozási napja a szervezethez (ha a táblában szerepel). */
export const huMemberFrom = (org: string): string | undefined => WORLD.hungary[org];
/** A meglévő tagsági tábla 2015-től fed le változásokat; ennél korábbi kezdőnapnál ez a tábla adja meg a tagságokat. */
export const HISTORIC_BEFORE = '2015-01-01';
/**
 * Nemzetközi tagságok a történelmi kezdőnapon: csak az marad, amit a tábla az adott napra igazol.
 * Külföldi országoknál az EU-, a NATO- és az eurótagság (országonkénti csatlakozási nappal), Magyarországnál a saját, dokumentált csatlakozásai.
 * A többi szervezet országonkénti tagsága a történelmi kezdőpontokon nincs betöltve (a mai taglista nem vetíthető vissza).
 */
export function applyHistoricWorld(countries: Record<string, Country>, day: string): void {
  if (day >= HISTORIC_BEFORE) return;
  const first = new Map<string, string>(); for (const [org, id, from] of WORLD.membership) { const k = org + '|' + id; if (!first.has(k) || from < first.get(k)!) first.set(k, from); }
  for (const [id, c] of Object.entries(countries)) c.orgs = c.orgs.filter((o) => (id === 'HUN' ? (WORLD.hungary[o] ?? '9999') <= day : (first.get(o + '|' + id) ?? '9999') <= day && (WORLD.inception[o] ?? '0000') <= day));
}
