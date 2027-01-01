/** Kiinduló világ felépítése az adatcsomagokból. Hiányzó adatnál a becslés képlete itt, egy helyen olvasható. */
import { REST_BLOC, RULING_BLOC, isResidual, residualName } from './residual.ts';
import type { Country, CountryId, Demography, Economy, LightParty } from './types.ts';
import { COUNTRIES, ROW, SOVEREIGN, countryByEnglish, type CountryRow } from './data.ts';
import { deriveInstitutions, seatPower } from '../institutions/derive.ts';
import { clamp, dlog, dpow } from '../core/dmath.ts';
import { dayOf, iso, parseDay } from '../core/calendar.ts';
import type { Rng } from '../core/rng.ts';

import { partyColors } from './partycolors.ts';
import { GOVERNING, HEAD_UNTIL, HU_SHORT, KNOWN } from './known.ts';
import { MODULES } from '../institutions/modules/index.ts';
import { headTermAt, nextRegular, onOrBefore } from '../institutions/rules.ts';
import { initUpper } from './archive.ts';
import { compositionDay } from './official.ts';
const PARTY_COLORS = ['#5b8ff0', '#e2703a', '#3fae8e', '#c9a227', '#c86aa8', '#7b6be0', '#d9534f', '#7f9b3f', '#4aa8c9', '#a0785a', '#8d8f96', '#b4b0a4'];
const v = (x: [number | null, number] | null | undefined, d: number): number => (x && Number.isFinite(x[1]) ? x[1] : d);

const MONTHS: Record<string, number> = { january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12, spring: 4, summer: 7, fall: 10, autumn: 10, winter: 12 };
export function parseNext(s: string): number | null {
  const y = s.match(/(20\d\d)/); if (!y) return null;
  const m = Object.keys(MONTHS).find((k) => s.toLowerCase().includes(k));
  const slash = s.match(/^(\d+)\/(\d+)\/(20\d\d)/);
  return slash ? dayOf(+slash[3], +slash[1], +slash[2]) : dayOf(+y[1], m ? MONTHS[m] : 6, 15);
}

export const pcOf = (r: CountryRow): number => v(r.pppPc, v(r.ppp, 0) * 1e9 / Math.max(1, v(r.pop, 1e6)) || 5000) / 1000;

export function buildDemography(r: CountryRow): Demography {
  const y = (r.age[0] ?? 25) / 100, o = (r.age[2] ?? 8) / 100;
  return { pop: v(r.pop, 1e6) / 1e6, y, o, w: 1 - y - o, birth: v(r.birth, 16) / 1000, death: v(r.death, 8) / 1000, migr: clamp(v(r.migr, 0) / 1000, -0.012, 0.012), tfr: v(r.tfr, 2.2), life: v(r.life, 72), urban: (r.urban ?? 60) / 100 };
}

/** az adatállomány legfrissebb inflációs megfigyelésének éve (ehhez képest számít elavultnak egy ország adata) */
const INFL_YEAR = COUNTRIES.reduce((m, q) => Math.max(m, q.infl[0]?.[0] ?? 0), 0);
export function buildEconomy(r: CountryRow): Economy {
  const pc = pcOf(r), gdp = Math.max(0.05, v(r.gdp, v(r.ppp, 2) * 0.45));
  // elavult adat: ahol a legutóbbi inflációs megfigyelés legalább két évvel régebbi az adatállomány legfrissebb événél, a kiugró érték nem tekinthető a kezdőnap állapotának.
  // A hiányzó évekre a modell lecsengéssel számol: a 8% feletti rész kétévente feleződik (becslés, nem adat; a dokumentált érték az adatfájlban változatlan).
  // Enélkül például Kuba a 2022-es 76%-os, a Kongói DK a 2017-es 42%-os inflációval indult, és minden játszma első éveiben ugyanabba a válságba futott.
  const raw = clamp((r.infl[0]?.[1] ?? 4) / 100, -0.01, 1.2), stale = INFL_YEAR - (r.infl[0]?.[0] ?? INFL_YEAR);
  const infl = stale >= 2 && raw > 0.08 ? 0.08 + (raw - 0.08) * dpow(0.5, stale / 2) : raw, inflAvg = clamp(r.infl.reduce((a, b) => a + b[1], 0) / Math.max(1, r.infl.length) / 100 || 0.04, 0, 1.2);
  const g = clamp((r.growth[0]?.[1] ?? 2.5) / 100, -0.12, 0.12);
  const rich = clamp((dlog(pc) - dlog(1.2)) / (dlog(75) - dlog(1.2)), 0, 1);
  const unemp = clamp((r.unemp[0]?.[1] ?? 7) / 100, 0.01, 0.4);
  const rev = clamp(v(r.rev, NaN) / gdp || (v(r.tax, 0) / 100) * 1.25 || 0.18 + 0.2 * rich, 0.08, 0.55);
  const exp = clamp(v(r.exp, NaN) / gdp || rev + 0.03, 0.09, 0.6);
  const debt = clamp((r.debt[0]?.[1] ?? 35 + 25 * rich) / 100, 0.02, 2.4);
  // célinfláció és hitelesség: a tartósan magas infláció rosszul horgonyzott várakozást jelent
  const target = inflAvg > 0.25 ? 0.12 : inflAvg > 0.10 ? 0.06 : rich > 0.6 ? 0.02 : 0.035;
  const cred = clamp(0.95 - 3.2 * Math.max(0, inflAvg - target - 0.02), 0.15, 0.95);
  const gen = r.gen ?? {}, clean = clamp(((gen.nuclear ?? 0) + (gen.solar ?? 0) + (gen.wind ?? 0) + (gen.hydroelectricity ?? 0) + (gen.biomass ?? 0) + (gen.geothermal ?? 0)) / 100, 0, 1);
  const life = v(r.life, 72), gini = v(r.gini, 38) / 100;
  const expo = clamp(v(r.expo, gdp * 0.3) / gdp, 0.03, 2.2), impo = clamp(v(r.impo, gdp * 0.33) / gdp, 0.03, 2.2);
  const neutral = clamp(0.004 + 0.022 * (1 - rich), 0.003, 0.03);
  const rate = clamp(neutral + infl * 0.9 + 0.5 * Math.max(0, infl - target), 0.001, 0.9);
  const real = Math.max(0.05, v(r.ppp, pc * v(r.pop, 1e6) / 1e6));
  const deficit = exp - rev, cost = clamp(neutral + target + 0.4 * (infl - target), 0.012, 0.35);
  const trust = clamp(0.18 + 0.52 * rich + 0.10 * clamp((life - 60) / 25, 0, 1) - 0.5 * clamp(inflAvg - 0.05, 0, 0.4) + (0.42 - gini) * 0.4, 0.08, 0.92);
  return {
    gdp, real, pot: real * (1 - clamp((g - 0.025) * 0.25, -0.015, 0.015)), prices: 1, growth: g, infl, inflExp: cred * target + (1 - cred) * infl, target, cred, rate, neutral, premium: 0.01, costOfDebt: cost,
    unemp, nairu: clamp(unemp * 0.97, 0.02, 0.35), rev, spend: exp, interest: cost * debt, deficit, debt, wage: 100, living: 100, expo, impo, ca: clamp(v(r.ca, 0) / gdp, -0.25, 0.3), fx: 1,
    tfp: 1, human: clamp(0.12 + 0.62 * rich + 0.03 * (v(r.eduX, 4) - 4), 0.05, 0.95), health: clamp((life - 50) / 36, 0.05, 0.97), infra: clamp(0.15 + 0.7 * rich, 0.05, 0.95), housing: 0.5, tech: clamp(0.05 + 0.85 * dpow(rich, 1.6), 0.03, 0.95), trust,
    energy: { cost: 1, importDep: clamp(impo * 0.7 + 0.25 - ((r.orgs ?? []).includes('OPEC') ? 0.7 : 0), -0.3, 1), clean, intensity: 0.35 * (1.3 - 0.5 * rich) }, co2: 1, gini, confidence: 0.5,
  };
}

/** Rövid név: két szóig a teljes név, hosszabbnál a kezdőbetűk. */
const shortName = (n: string): string => { const w = n.replace(/\(.*?\)/g, '').trim().split(/[\s/-]+/).filter((x) => /^[A-ZÁÉÍÓÖÚÜČŠŽÇĐ]/.test(x)); return n.length <= 14 ? n : w.length >= 3 ? w.map((x) => x[0]).join('').slice(0, 6) : (w[0] ?? n).slice(0, 14); };
/** magyar megszokott név → a névben zárójelben álló rövidítés → a forrás rövidítése → kezdőbetűk */
/** a Factbook rövidítéseinek magyar vagy bevett alakja */
const SHORT_FIX: Record<string, string> = {"ARM:Armenia": "Örményország", "ATG:Republican": "Köztársaságiak", "BEN:Democrats": "Demokraták", "BLR:Belaya": "Belaja Rusz", "BLR:Non-partisans": "Pártonkívüliek", "BOL:Unity": "Unidad", "BOL:Popular": "Népi Szövetség", "CHL:Chile": "Chile Podemos", "COL:Historic Pact": "Történelmi Paktum", "DZA:Future\", FM": "Musztakbal", "EGY:Republican": "Köztársasági Nép", "ETH:Prosperity": "Jólét Párt", "FJI:People's": "Néppárt", "GEO:Georgian Dream": "Grúz Álom", "GEO:Coalition": "Koalíció", "GEO:For Georgia": "Grúziáért", "ISL:People’s Party": "Nép Pártja", "KAZ:Amanat party": "Amanat", "KAZ:Auyl party": "Auyl", "KGZ:Fatherland": "Ata-Dzsurt", "KGZ:Trust": "Isenim", "KGZ:Harmony": "Intimak", "KGZ:Alliance": "Aljansz", "KGZ:United": "Bütün K.", "LBN:Strong": "Erős Köztársaság", "LBN:Strong Lebanon": "Erős Libanon", "LBN:Development": "Fejlődés", "LBN:Loyalty": "Hűség", "LBN:Democratic": "Demokrata T.", "MDA:Alternative": "Alternatíva", "MDA:Our Party": "A Mi Pártunk", "MKD:Coalition VLEN": "VLEN", "MNE:Europe now!": "Európa Most", "MNE:Together!": "Együtt", "MNE:HRABRO se broji!": "Bátran", "MNG:HUN Party": "HUN", "NAM:SWAPO Party": "SWAPO", "NPL:Unified Socialist": "Egyesült Szocialisták", "NPL:Janamat Party": "Janamat", "NZL:Opportunity": "TOP", "ROU:S.O.S. Romania": "SOS", "SEN:Pastef Party": "Pastef", "SLB:OUR Party": "OUR", "TCD:RNDT/ Le Réveil": "RNDT", "TKM:Groups": "Polgári csoportok", "TKM:Agrarian Party": "Agrárpárt", "TUR:Ak Party": "AKP", "TUR:İyi Party": "İYİ", "UZB:\"Adolat\" SDP": "Adolat", "VNM:Communist": "VKP"};
const shortOf = (c: string, name: string, ab: string): string => { const x = shortRaw(c, name, ab); return SHORT_FIX[`${c}:${x}`] ?? x; };
const shortRaw = (c: string, name: string, ab: string): string => (residualName(name) && /^(Other|Ind)/.test(name) ? (name.startsWith('Ind') ? 'Függetlenek' : 'Egyéb') : HU_SHORT[c]?.find(([q]) => q.test(name))?.[1] ?? name.match(/\(([A-ZČŠŽ][A-Za-zČŠŽ/-]{1,8})\)/)?.[1] ?? (ab && !/^[A-Z][a-z]+ [a-z]/.test(ab) ? ab : shortName(name)));
/** az adatforrás több „egyéb” vagy „független” sora egyetlen gyűjtősorrá vonva */
const joinRest = (l: [string, string, number][]): [string, string, number][] => { const o: [string, string, number][] = []; for (const x of l) { const k = residualName(x[0]) ? x[0].slice(0, 5) : undefined, y = k && o.find((q) => residualName(q[0]) && q[0].startsWith(k)); if (y) y[2] += x[2]; else o.push([...x]); } return o; };
/**
 * A betöltött alsóházi adat saját menetrendje szerint a megadott nap előtt esedékes következő választás napja, ha volt ilyen; különben null.
 * A forrásadat kitűzött napjából, ennek híján a legutóbbi dokumentált választás napjából és a megbízatás hosszából számol (ugyanúgy, mint az ország felépítése), hónap pontossággal.
 * Nem állítja, hogy a választást megtartották: csak azt, hogy az adat szerint a napig esedékes volt. Ahol a betöltött összetétel ennél újabb választásé, azt a hívó dönti el.
 */
export function overdueVote(id: CountryId, day: number): number | null {
  const r = ROW.get(id); if (!r) return null; const ch = r.lower, known = KNOWN[id];
  const next = known?.date ? Math.round(parseDay(known.date) + deriveInstitutions(r).lower.termMonths * 30.44) : ch?.next ? parseNext(ch.next) : null;
  return next !== null && next < day - 14 ? next : null;
}
/**
 * A kezdőnapi kormányoldal levezetett-e: nincs hozzá kézzel rögzített kormányösszetétel (known.ts: GOVERNING) és nem keltezett országadatból épült, ezért a sor kormánypártjai
 * a legnagyobb pártokból összeadott többség – modellbecslés, nem dokumentált kormány. (A keltezett országadat pártjai a saját azonosítójukat viselik, nem az ország sorszámozott azonosítóit.)
 */
export function govDerived(c: Country): boolean {
  const gov = GOVERNING[c.id]; if (gov && c.parties.some((p) => gov.test(p.short) || gov.test(p.name))) return false;
  return !c.parties.some((p) => p.documented && !/^(?:[A-Z]{3}-\d+|EGYEB|NEMZ)$/.test(p.id));
}
/**
 * Keltezett parlamenti és kormányadat egy országhoz (a saját országmodulból, a kezdőnapra érvényes kezdőpontból): ahol van ilyen, ott a pártok, a mandátumok, a szavazatarányok,
 * a kormánypártok és a választási napok ebből jönnek az általános országadat helyett. Minden más mező (gazdaság, népesség, választási rendszer) az általános úton készül.
 */
export interface DatedChamber { seats: number; lastElection: string; electionDay: string; govSince: string; gov: string[]; /** a szavazatarányok közvélemény-kutatásból valók, nem a mandátumokat adó választásból: ilyenkor a kettő hányadosából nem számítható mandátumszorzó */ polled?: boolean; parties: { id: string; name: string; short: string; color: string; list: number; seats: number }[] }
export function buildCountry(r: CountryRow, rng: Rng, startDay: number, dated?: DatedChamber): Country {
  const inst = deriveInstitutions(r);
  // ha a keltezett adat más létszámú házra vonatkozik (korábbi választási törvény), a ház mérete azt követi, az egyéni és a listás helyek aránya az általános levezetésé marad
  if (dated && dated.seats !== inst.lower.seats) { const e = inst.electoral; e.smcSeats = Math.round((e.smcSeats * dated.seats) / inst.lower.seats); e.listSeats = dated.seats - e.smcSeats; inst.lower.seats = dated.seats; }
  const ch = r.lower, total = ch?.parties.reduce((a, p) => a + p[2], 0) || 1;
  const known = KNOWN[r.id], rows: [string, string, number, number?][] = known ? known.rows : joinRest( (ch?.parties ?? []).filter((p) => p[2] > 0).slice(0, 10) as [string, string, number][]), sum = known ? rows.reduce((a, p) => a + p[2], 0) : total, cols = partyColors(r.id, rows.map((p) => p[0]));
  let parties: LightParty[] = rows.map((p, i) => ({ id: !residualName(p[0]) ? `${r.id}-${i}` : /^Other(?!: nemz)/.test(p[0]) ? 'EGYEB' : 'NEMZ', name: p[0].slice(0, 70), short: known ? p[1] : shortOf(r.id, p[0], p[1]), color: cols[i], seats: known && !known.doc ? Math.round((p[2] / sum) * inst.lower.seats) : p[2], support: p[2] / sum, inGov: false, documented: known?.doc ?? true }));
  if (dated) parties = dated.parties.map((p) => ({ id: p.id, name: p.name.slice(0, 70), short: p.short, color: p.color, seats: p.seats, support: p.list / 100, inGov: dated.gov.includes(p.id), documented: true }));
  if (!parties.length) parties = [{ id: r.id + '-0', name: RULING_BLOC, short: 'Kormány', color: PARTY_COLORS[0], seats: Math.ceil(inst.lower.seats * 0.6), support: 0.6, inGov: true, documented: false }, { id: r.id + '-1', name: REST_BLOC, short: 'Egyéb', color: PARTY_COLORS[10], seats: Math.floor(inst.lower.seats * 0.4), support: 0.4, inGov: false, documented: false }];
  for (const p of parties) if (isResidual(p)) p.rest = 1; // a gyűjtősor megjelölése: nem párt, nem kormányozhat (a meghatározás: residual.ts)
  // szavazatarány: dokumentált, vagy a mandátumokból becsült; a mandátumfegyelem eltérését a párt saját szorzója őrzi
  const k = seatPower(inst.electoral.kind), all = parties.reduce((a, p) => a + p.seats, 0) || 1, rest = 100 - rows.reduce((a, p) => a + (p[3] ?? 0), 0), open = parties.reduce((a, p, i) => a + (rows[i]?.[3] ? 0 : p.seats), 0), hasVotes = rows.some((p) => p[3]), perSeat = known?.open === 'seats' && all > open ? (100 - rest) / (all - open) : 0;
  if (!dated) parties.forEach((p, i) => { const s = p.seats / all; p.support = hasVotes ? (rows[i]?.[3] ?? (perSeat ? perSeat * p.seats : (Math.max(1.5, rest) * p.seats) / Math.max(1, open))) / 100 : dpow(Math.max(0.0005, s), 1 / k); });
  const sSum = parties.reduce((a, p) => a + p.support, 0); for (const p of parties) { p.support /= sSum; if (inst.lower.elected && !dated?.polled) p.bias = dlog(Math.max(0.3, p.seats) / all) - k * dlog(p.support); }
  // kormánytöbbség: ismert összetétel, ennek híján a legnagyobb párttól haladva
  let acc = 0; const need = parties.reduce((a, p) => a + p.seats, 0) / 2;
  const gov = GOVERNING[r.id]; if (dated) { /* a kormánypártok a keltezett adatból ismertek */ } else if (gov && parties.some((p) => gov.test(p.short) || gov.test(p.name))) for (const p of parties) p.inGov = gov.test(p.short) || gov.test(p.name);
  else for (const p of [...parties].sort((a, b) => b.seats - a.seats)) { if (acc > need) break; if (isResidual(p)) continue; p.inGov = true; acc += p.seats; }
  const term = inst.lower.termMonths * 30.44, last = dated ? parseDay(dated.lastElection) : known?.date ? parseDay(known.date) : ch?.last ? parseNext(ch.last) : null;
  let next = dated ? parseDay(dated.electionDay) : known?.date ? Math.round(parseDay(known.date) + term) : ch?.next ? parseNext(ch.next) : null;
  // a hivatalosan várható következő választás, ahol a számított nap ettől nyilvánvalóan eltérne; korábbi kezdőnapnál, amelyhez képest egy egész ciklusnál messzebb van, nem érvényes
  const due = !dated && ch?.due ? parseNext(ch.due) : null; if (due !== null && due >= startDay + 14 && due <= startDay + term) next = due;
  if (next == null) next = last != null ? Math.round(last + term) : startDay + Math.round(rng.range(120, term));
  while (next < startDay + 14) next = Math.round(next + term);
  while (next - term > startDay + 14) next = Math.round(next - term); // korábbi kiindulópontnál a ciklus visszafelé is illeszkedik
  // a legutóbbi választás napja: a betöltött összetétel dokumentált (hivatalos) napja, ha nem későbbi a kezdőnapnál; különben a hónapból vagy a ciklus hosszából számított horgony, amely nem jelenik meg választási napként (official.ts: voteDay)
  // a kormány hivatalba lépése: a keltezett adatból, ennek híján a legutóbbi választás napja
  const day = dated ? null : compositionDay(r.id), voted = day !== null && day <= startDay && (last !== null || day > startDay - term) ? day : last === null ? startDay - 400 : Math.min(last, Math.round(next - term), startDay), since = dated ? Math.min(parseDay(dated.govSince), startDay) : voted;
  const eco = buildEconomy(r), demo = buildDemography(r);
  const partners: [CountryId, number][] = r.partners.map(([n, w]) => [countryByEnglish(n), w / 100] as [string | undefined, number]).filter((x): x is [string, number] => !!x[0] && x[0] !== r.id);
  const c: Country = {
    id: r.id, inst, eco, demo, shocks: [], parties, satisfaction: clamp(49 + 150 * (eco.growth - 0.019) - 130 * Math.max(0, eco.infl - Math.max(eco.target, 0.5 * eco.target + 0.5 * eco.infl) - 0.012) - 120 * (eco.unemp - eco.nairu) + rng.range(-6, 6) - 9 * clamp((startDay - since) / 2200, 0, 1), 15, 75) /* a kezdőnapi érték a havi képlet (diplomacy.ts) kezdőnapi célértéke: a megszokott infláció és növekedés a kezdőnapi állapot, a munkanélküliség a tartós szintjéhez mérve számít, és a kormányzás idejével járó fáradás is; korábban külön képlet adta, amely a tartósan magas inflációjú országokat a saját modellje szerinti szintnél 10–18 ponttal lejjebbről indította */, stability: 0,
    nextElection: next, lastElection: dated && last !== null ? Math.min(last, startDay) : voted, govSince: since, govNo: 1, leader: '', orgs: [...r.orgs], partners, lever: { rev0: eco.rev }, policyStance: { fiscal: rng.range(-1, 1), reform: rng.range(-1, 1) },
  };
  // A stabilitás kezdőnapi értéke a havi képlet (diplomacy.ts) kezdőnapi célértéke, ugyanúgy, mint az elégedettségé. Korábban külön képlet adta (0,25 + 0,8 × bizalom), amely a modell saját
  // egyensúlyánál jellemzően 9 ponttal (a magas inflációjú országokban több mint 20 ponttal) magasabbról indított: a játék első két-három évében emiatt minden ország stabilitása lecsúszott.
  c.stability = clamp(0.22 + 0.72 * eco.trust + 0.004 * (c.satisfaction - 48) - 0.5 * Math.max(0, eco.infl - 0.15), 0.1, 0.97);
  return c;
}

/**
 * Országmodul alkalmazása a felépített országra: a következő választás napja a naptárszabályból, az államfő megbízatásának vége
 * a dokumentált hivatalba lépésből, a felsőház kezdő összetétele becslésből. Modul nélküli országot nem érint.
 */
export function applyModule(c: Country, startDay: number): Country {
  const M = MODULES[c.id], R = c.inst.rules; if (!M || !R) return c;
  // a legutóbbi dokumentált választás napja: a beépített eredménytábla (adatcsomaggal frissülhet) és a modul közül a kezdőnap előtti legkésőbbi
  const dates = [M.lastElection?.date, KNOWN[c.id]?.date].filter((x): x is string => !!x).map((x) => parseDay(x)).filter((d) => d <= startDay); let last = dates.length ? Math.max(...dates) : null;
  if (last != null) { let next = nextRegular(c, last); while (next < startDay + 14) { last = next; next = nextRegular(c, last); } c.lastElection = Math.min(last, startDay); c.nextElection = next; }
  // korábbi kezdőnap: a dokumentált választás még a jövőben van; rögzített naptárnál a szabály adja a napot, másutt a becsült nap a szabály hétnapjára kerül
  else if (R.cal.rule === 'fixed_date' && !R.cal.pick?.startsWith('third')) c.nextElection = nextRegular(c, startDay);
  else { const d = onOrBefore(c.nextElection, R.cal.weekday); c.nextElection = d >= startDay + 14 ? d : d + 7; }
  const fixed = HEAD_UNTIL[c.id] ? parseDay(HEAD_UNTIL[c.id]) : null, h = R.head.by === 'hereditary' ? null : headTermAt(c.id, c.inst, iso(startDay), startDay, parseDay);
  // a kézzel rögzített megbízatási határidő csak akkor érvényes, ha a kezdőnapon hivatalban lévő államfőé (korábbi kezdőnapnál nem az)
  if (R.head.by !== 'hereditary') { const u = fixed != null && h && Math.abs(fixed - h.until) <= 5 ? fixed : h?.until ?? (fixed != null && fixed > startDay && fixed - startDay < c.inst.head.termMonths * 31 ? fixed : null); if (u != null) { c.headUntil = u; c.headTerms = h?.terms ?? 1; } }
  initUpper(c, startDay);
  return c;
}
/** `dated`: országonként a kezdőnapra érvényes keltezett parlamenti adat (ahol a program rendelkezik ilyennel) */
export function buildCountries(rng: Rng, startDay: number, dated: Record<CountryId, DatedChamber> = {}): Record<CountryId, Country> {
  const out: Record<CountryId, Country> = {};
  for (const r of SOVEREIGN) out[r.id] = applyModule(buildCountry(r, rng, startDay, dated[r.id]), startDay);
  return out;
}

const D2R = Math.PI / 180;
export function distKm(a: CountryRow, b: CountryRow): number {
  const x = (a.lon - b.lon) * D2R, p = a.lat * D2R, q = b.lat * D2R;
  const h = Math.sin((p - q) / 2) ** 2 + Math.cos(p) * Math.cos(q) * Math.sin(x / 2) ** 2;
  return Math.round(12742 * Math.asin(Math.min(1, Math.sqrt(h))));
}
export { COUNTRIES };
