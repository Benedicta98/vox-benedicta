/**
 * Nemzetközi csúcstalálkozók: naptár, napirend, kimenetel.
 *
 * A rendes ülések naptára rögzített (az ismert házigazdák és időpontok az adatfájlból, a többi a szokásos időszakból);
 * rendkívüli ülést a világ állapota hív össze (új háború az Unió közelében, világgazdasági visszaesés, elakadt költségvetési alku).
 * A napirend és az egység mértéke nem sorsolás: a futó háborúkból, válságokból, vitákból és a résztvevők egymás közti viszonyából adódik.
 * Az ülések döntései valódi hatásúak: az Európai Tanács dönt a rá váró egyhangú ügyekről, a G7 összehangolja a szankciókat,
 * a G20 visszaesésben élénkít és kereskedelmi háborúban közvetít, a NATO a védelmi kiadásokról, az éghajlati konferencia az átállás üteméről határoz.
 */
import type { Country, CountryId, World } from '../world/types.ts';
import { relation } from '../world/diplomacy.ts';
import { addShock } from '../game/context.ts';
import { clamp } from '../core/dmath.ts';
import { dayOf, weekday, ymd } from '../core/calendar.ts';
import { NM, bigOnes, dist, euList, intlOf, isEU, names, tellI } from './state.ts';
import { SEED, dateDoc, hostDoc, skipDoc } from './seed.ts';
import { stepCouncil } from './council.ts';
import { cohesion } from './formats.ts';
import { calm, settle, tradeSides } from './disputes.ts';
import { impose, nationalScore } from './sanctions.ts';

export type Summit = 'EUCO' | 'G7' | 'G20' | 'NATO' | 'UNGA' | 'COP' | 'BRICS';
export const SUMMITS: Summit[] = ['EUCO', 'G7', 'G20', 'NATO', 'UNGA', 'COP', 'BRICS'];
export const SUMMIT_NAME: Record<Summit, string> = { EUCO: 'Európai Tanács', G7: 'G7-csúcs', G20: 'G20-csúcs', NATO: 'NATO-csúcs', UNGA: 'ENSZ-közgyűlés általános vitája', COP: 'ENSZ éghajlat-változási konferencia', BRICS: 'BRICS-csúcs' };
const ORG: Partial<Record<Summit, string>> = { G7: 'G-7', G20: 'G-20', NATO: 'NATO', BRICS: 'BRICS', UNGA: 'UN' };
/** A hónap n-edik adott napja (0 = vasárnap … 6 = szombat). */
export const nthWeekday = (y: number, m: number, wd: number, n: number): number => { const first = dayOf(y, m, 1); return first + ((wd - weekday(first) + 7) % 7) + (n - 1) * 7; };
/** A rendes ülés szokásos időpontja, ha az adott évre nincs dokumentált nap. */
const usual = (f: Summit, y: number): number => (f === 'G7' ? nthWeekday(y, 6, 0, 2) : f === 'G20' ? nthWeekday(y, 11, 6, 3) : f === 'NATO' ? nthWeekday(y, 7, 2, 2) : f === 'UNGA' ? nthWeekday(y, 9, 2, 4) : f === 'COP' ? nthWeekday(y, 11, 1, 2) : nthWeekday(y, 10, 2, 3));
/** A következő rendes ülés napja a megadott nap után. */
export function nextDate(f: Summit, after: number): number {
  const y0 = ymd(after).y;
  if (f === 'EUCO') { for (let y = y0; y <= y0 + 1; y++) for (const m of [3, 6, 10, 12]) { const d = nthWeekday(y, m, 4, m === 12 ? 3 : 4); if (d > after) return d; } return after + 90; }
  for (let y = y0; y <= y0 + 3; y++) { if (skipDoc(f, y)) continue; const d = dateDoc(f, y) ?? usual(f, y); if (d > after) return d; }
  return after + 365;
}
export function participants(w: World, f: Summit): Country[] {
  if (f === 'EUCO') return euList(w); if (f === 'COP') return Object.values(w.countries);
  return Object.values(w.countries).filter((c) => c.orgs.includes(ORG[f]!));
}
/** A házigazda: dokumentált adat, ismert forgási rend, vagy (ahol egyik sincs) a tagok közti körforgás a modell feltevéseként. */
export function hostOf(w: World, f: Summit, y: number): CountryId | undefined {
  const h = hostDoc(f, y); if (h && w.countries[h]) return h;
  if (f === 'EUCO') return 'BEL'; if (f === 'UNGA') return 'USA'; if (f === 'COP') return undefined;
  if (f === 'G7') return SEED.g7order[(((y - 2026) % 7) + 7) % 7];
  if (f === 'BRICS') return SEED.bricsOrder[(((y - 2026 + 2) % 5) + 5) % 5];
  const m = participants(w, f).map((c) => c.id).sort(); if (!m.length) return undefined;
  // a NATO következő, dokumentáltan kijelölt házigazdája az első olyan évben rendez csúcsot, amelyre nincs más adat
  if (f === 'NATO') { const known = [...Object.keys(SEED.hosts.NATO ?? {}).map(Number), ...(SEED.skip.NATO ?? [])]; if (y === Math.max(...known) + 1 && w.countries[SEED.natoNext]) return SEED.natoNext; }
  return m[(y * 7) % m.length];
}

const has = (w: World, k: string): boolean => !!w.intl?.crises.some((x) => x.kind === k && !x.end);
/** A napirend fő témája a világ állapotából. */
export function agenda(w: World, f: Summit): string {
  const I = intlOf(w), G = w.global, wars = w.wars.filter((x) => x.intensity > 0);
  if (f === 'EUCO') {
    const d = I.eu.dossiers.find((x) => x.summit); if (d) return d.title;
    if (wars.some((x) => dist(x.b, 'BEL') < 3500 || dist(x.a, 'BEL') < 3500) && G.tension > 0.4) return 'biztonság és védelem';
    if (has(w, 'energy')) return 'az energiaárak'; if (has(w, 'recession')) return 'növekedés és versenyképesség';
    if (Object.values(I.migr).some((v) => v > 0.004) && euList(w).some((c) => (I.migr[c.id] ?? 0) > 0.003)) return 'menekültügy és határvédelem';
    if (Object.values(I.eu.cand).some((x) => x.st === 2 && x.prog > 0.6)) return 'a bővítés menetrendje';
    return 'versenyképesség és a belső piac';
  }
  if (f === 'G7') return wars.some((x) => I.sanctions.some((s) => !s.ended && s.on === x.a)) ? 'a szankciók összehangolása' : has(w, 'recession') ? 'a világgazdaság helyzete' : has(w, 'tradewar') ? 'a kereskedelmi feszültségek' : 'gazdasági biztonság és technológia';
  if (f === 'G20') return has(w, 'recession') ? 'a világgazdaság élénkítése' : I.crises.filter((x) => x.kind === 'debt' && !x.end).length >= 2 ? 'adósságkönnyítés' : has(w, 'tradewar') ? 'a kereskedelmi háború' : has(w, 'energy') ? 'az energiapiacok' : 'fejlesztésfinanszírozás és éghajlat';
  if (f === 'NATO') return G.tension > 0.45 || wars.length ? 'elrettentés és védelmi kiadások' : 'tehermegosztás';
  if (f === 'UNGA') return wars.length ? 'a fegyveres konfliktusok' : has(w, 'recession') ? 'a világgazdasági visszaesés' : 'fenntartható fejlődés';
  if (f === 'COP') return 'kibocsátáscsökkentés és éghajlat-finanszírozás';
  return I.sanctions.some((s) => !s.ended && w.countries[s.on]?.orgs.includes('BRICS')) ? 'a szankciók megkerülése és a saját fizetési rendszerek' : 'bővítés és fejlesztési bank';
}

/** Egy ülés megtartása: az egység mértéke, a döntések, a hatások és a krónika bejegyzése. */
export function hold(w: World, f: Summit, extra = false): void {
  const I = intlOf(w), G = w.global, P = participants(w, f); if (P.length < 2) return;
  const y = ymd(w.day).y, host = hostOf(w, f, y), topic = agenda(w, f), core = [...P].sort((a, b) => b.eco.gdp - a.eco.gdp).slice(0, 12).map((c) => c.id), ok = Math.round(cohesion(w, core) * 100) / 100;
  const out: string[] = [], mine = P.some((c) => c.id === w.focus); let decided = false;
  if (f === 'EUCO') {
    const n0 = I.eu.votes.length; stepCouncil(w, true);
    decided = I.eu.votes.length > n0;
    for (const v of I.eu.votes.slice(n0)) out.push(`${v.title}: ${v.ok ? 'megszületett a döntés' : `nincs egyhangúság${v.against.length ? ` (${names(v.against, 3)} ellenezte)` : ''}`}`);
    if (!out.length) out.push(ok > 0.6 ? 'a zárókövetkeztetéseket egyhangúlag fogadták el' : 'a zárókövetkeztetések csak általános megfogalmazásokban tudtak megegyezni');
  } else if (f === 'G7') {
    for (const x of w.wars) {
      if (x.intensity <= 0) continue; const act = (c: Country): boolean => I.sanctions.some((s) => !s.ended && s.on === x.a && (s.by === c.id || (s.by === 'EU' && isEU(c))));
      if (ok >= 0.5 && P.filter(act).length >= 3) for (const c of P) if (!act(c) && c.id !== x.a && !(c.id === w.focus) && nationalScore(w, c, x.a, x.b) > 0.2) { impose(w, { by: c.id, on: x.a, lvl: 1, why: 'war', ref: x.b, text: 'Az ország a G7 közös fellépéséhez csatlakozott.' }); out.push(`${NM(c.id)} csatlakozott a közös szankciókhoz`); decided = true; }
    }
    if (has(w, 'recession')) { decided = true; G.cycle = clamp(G.cycle + 0.004 * ok, -0.05, 0.04); out.push(ok > 0.5 ? 'összehangolt élénkítésről döntöttek' : 'az élénkítés mértékéről nem jutottak közös nevezőre'); }
    G.tension = clamp(G.tension - 0.02 * (ok - 0.4), 0.05, 1);
  } else if (f === 'G20') {
    if (has(w, 'recession')) { decided = true; G.cycle = clamp(G.cycle + 0.006 * ok, -0.05, 0.04); out.push(ok > 0.45 ? 'közös élénkítő csomagot hirdettek' : 'a közös fellépés a nagyhatalmi ellentétek miatt elmaradt'); }
    for (const c of I.crises) if (c.kind === 'tradewar' && !c.end) { const d = I.disputes.find((q) => { if (q.over || q.st < 3) return false; const S = tradeSides(w, q); return (S[0] === c.c && S[1] === c.b) || (S[0] === c.b && S[1] === c.c); }); if (d && !(P.some((p) => p.id === d.a) && P.some((p) => p.id === d.b))) continue; if (d && ok > 0.5 && calm(w, d) > 0.35) { decided = true; settle(w, d, 'A G20-csúcson a két fél megállapodott a vámok kölcsönös visszavonásáról.', 9); out.push(`${NM(d.a)} és ${NM(d.b)} lezárta a kereskedelmi háborút`); } else if (d) out.push(`${NM(d.a)} és ${NM(d.b)} kereskedelmi háborújában nem volt áttörés`); }
    const debt = I.crises.filter((c) => c.kind === 'debt' && !c.end && c.c && w.countries[c.c]); if (debt.length && ok > 0.45) { decided = true; for (const c of debt) addShock(w, 'premium', -0.002, 24, c.c!); out.push(`adósságkönnyítés: ${names(debt.map((c) => c.c!), 3)}`); }
  } else if (f === 'NATO') {
    if (G.tension > 0.45) { decided = true; for (const c of P) addShock(w, 'deficit', 0.0006, 24, c.id); G.tension = clamp(G.tension - 0.03 * ok, 0.05, 1); out.push('a tagok a védelmi kiadások emeléséről döntöttek'); } else out.push('a tehermegosztásról egyeztettek');
  } else if (f === 'UNGA') {
    const n = w.wars.filter((x) => x.intensity > 0).length; out.push(n ? `${n} fegyveres konfliktus volt a felszólalások fő témája` : 'a felszólalások középpontjában a fejlesztési célok álltak');
  } else if (f === 'COP') {
    if (ok >= 0.5) { decided = true; for (const c of Object.values(w.countries)) c.eco.energy.clean = clamp(c.eco.energy.clean + 0.0015 * ok * (1 - c.eco.energy.clean), 0, 0.98); out.push('a nagy kibocsátók szigorúbb vállalásokat tettek'); } else out.push('a záródokumentum gyenge kompromisszum lett');
  } else {
    const key = 'BRICS+', big = bigOnes(w, 45), M = P.map((c) => c.id), lead = ['CHN', 'RUS', 'IND'].filter((q) => M.includes(q));
    const cand = big.filter((c) => !M.includes(c.id) && !isEU(c) && !c.orgs.includes('NATO') && !c.orgs.includes('G-7') && lead.length > 0 && lead.reduce((s, q) => s + relation(w, c.id, q), 0) / lead.length > 30).sort((a, b) => b.eco.gdp - a.eco.gdp)[0];
    if (cand && ok >= 0.6 && w.day - (I.next[key] ?? -9999) > 1095) { decided = true; cand.orgs.push('BRICS'); (w.orgs.BRICS ??= []).push(cand.id); I.next[key] = w.day; out.push(`új tag: ${NM(cand.id)}`); } else out.push(ok > 0.55 ? 'a tagok a saját fizetési rendszereik összekapcsolásáról egyeztettek' : 'a tagok érdekei több kérdésben ütköztek');
    for (let i = 0; i < lead.length; i++) for (let j = i + 1; j < lead.length; j++) { const k = lead[i] < lead[j] ? lead[i] + '|' + lead[j] : lead[j] + '|' + lead[i]; w.rel[k] = clamp((w.rel[k] ?? 0) + 1.5 * (ok - 0.4), -100, 100); }
  }
  const where = f === 'EUCO' ? 'Brüsszelben' : f === 'UNGA' ? 'New Yorkban' : host ? `(házigazda: ${NM(host)})` : '', text = `${extra ? 'Rendkívüli ülés. ' : ''}Fő téma: ${topic}. ${out.length ? out.join('; ') + '.' : ''} Az egység mértéke: ${ok >= 0.65 ? 'erős' : ok >= 0.45 ? 'közepes' : 'gyenge'}.`.replace(/\. ([a-záéíóöőúüű])/g, (m, q) => '. ' + q.toUpperCase());
  const rec = { day: w.day, f, topic, ok, text, ...(host ? { host } : {}), ...(extra ? { extra: true } : {}) }; I.summits.push(rec); if (I.summits.length > 140) I.summits.splice(0, I.summits.length - 140);
  // hír csak abból az ülésből lesz, amelyen döntés született, amely rendkívüli volt, vagy amelynek a játszott ország a házigazdája; a rendes, döntés nélküli ülés a krónikába kerül
  const news = extra || (decided && f !== 'EUCO') || host === w.focus, // az Európai Tanács döntéseiről külön hír szól
    base = f === 'EUCO' ? (isEU(w.countries[w.focus]) ? 0.56 : 0.36) : mine ? 0.5 : f === 'UNGA' || f === 'BRICS' ? 0.34 : 0.4;
  tellI(w, 'summit', `${extra ? 'Rendkívüli ' : ''}${SUMMIT_NAME[f]}${where ? ' ' + where : ''}: ${topic}`, text, { c: host && host !== 'BEL' ? [host] : [], w: news ? (host === w.focus ? 0.7 : base) : 0.3, tone: ok > 0.6 ? 0.2 : ok < 0.4 ? -0.2 : 0 });
}

/** Napi lépés: az esedékes rendes és rendkívüli ülések. */
export function stepSummits(w: World): void {
  const I = intlOf(w);
  for (const f of SUMMITS) {
    if (I.next[f] === undefined) I.next[f] = nextDate(f, w.day - 1);
    const x = I.next[f + '!'];
    if (x !== undefined) { if (I.next[f] - w.day < 21 && I.next[f] >= w.day) delete I.next[f + '!']; else if (w.day >= x) { delete I.next[f + '!']; hold(w, f, true); } }
    if (w.day >= I.next[f]) { hold(w, f); I.next[f] = nextDate(f, w.day + 20); }
  }
}
