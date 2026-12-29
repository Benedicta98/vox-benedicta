/**
 * A magyar helyi önkormányzati választás szabályai (2010. évi L. törvény), az adott napon hatályos változat szerint.
 * Tiszta függvények: a létszámok és a mandátumkiosztás a hivatalos 2014-es, 2019-es és 2024-es eredményeken ellenőrzöttek (tests/local.test.ts).
 * A törvény a lakcímnyilvántartás szerinti lakosságszámmal számol; a KSH lakónépessége ettől a küszöbök közelében eltérhet.
 */
import { parseDay } from '../core/calendar.ts';

export interface CouncilShape { size: number; wards: number; comp: number }
/** A képviselő-testület létszáma a polgármester nélkül: 10 000 lakosig egyéni lista, fölötte egyéni választókerület és kompenzációs lista (4–5. §). */
export function councilShape(pop: number): CouncilShape {
  if (pop <= 100) return { size: 2, wards: 0, comp: 0 }; if (pop <= 1000) return { size: 4, wards: 0, comp: 0 }; if (pop <= 5000) return { size: 6, wards: 0, comp: 0 }; if (pop <= 10000) return { size: 8, wards: 0, comp: 0 };
  let wards = 8, comp = 3; if (pop > 25000) { wards = 10; comp = 4; } if (pop > 50000) { wards = 12; comp = 5; } if (pop > 75000) { wards = 14; comp = 6; }
  if (pop > 100000) { wards += Math.floor((pop - 100000) / 10000); comp += Math.floor((pop - 100000) / 25000); }
  return { size: wards + comp, wards, comp };
}
/** A vármegyei közgyűlés létszáma a vármegye teljes lakosságszámából (7. §). */
export function countySeats(pop: number): number {
  if (pop <= 400000) return Math.max(15, Math.floor(pop / 20000)); if (pop <= 700000) return 20 + Math.floor((pop - 400000) / 30000); return 30 + Math.floor((pop - 700000) / 40000);
}
/** A lista bejutási küszöbe: önálló lista 5, két szervezet közös listája 10, három vagy több szervezeté 15 százalék. */
export const threshold = (orgs: number): number => (orgs <= 1 ? 0.05 : orgs === 2 ? 0.1 : 0.15);

export interface ListVotes { votes: number; orgs?: number }
/** Legnagyobb hányadosok módszere tetszőleges osztósorral. Holtversenynél a több szavazatot kapott lista az első; a valóságban ilyenkor sorsolás dönt. */
export function highestAverages(votes: number[], seats: number, divisor: (k: number) => number): { seats: number[]; tie: boolean } {
  const out = votes.map(() => 0); let tie = false;
  for (let s = 0; s < seats; s++) { let best = -1, q = -1; for (let i = 0; i < votes.length; i++) { if (votes[i] <= 0) continue; const x = votes[i] / divisor(out[i]); if (x > q + 1e-9) { q = x; best = i; } else if (Math.abs(x - q) <= 1e-9 && best >= 0) { if (s === seats - 1) tie = true; if (votes[i] > votes[best]) best = i; } } if (best < 0) break; out[best]++; }
  return { seats: out, tie };
}
const DHONDT = (k: number): number => k + 1, SAINTE = (k: number): number => 2 * k + 1;
/** Listás kiosztás küszöbbel: a küszöb alapja az összes érvényes (listára leadott) szavazat. */
function listSeats(lists: ListVotes[], seats: number, divisor: (k: number) => number, joint: boolean): { seats: number[]; tie: boolean; passed: boolean[] } {
  const total = lists.reduce((a, l) => a + l.votes, 0), passed = lists.map((l) => total > 0 && l.votes >= threshold(joint ? l.orgs ?? 1 : 1) * total), r = highestAverages(lists.map((l, i) => (passed[i] ? l.votes : 0)), seats, divisor);
  return { ...r, passed };
}
/** Kompenzációs lista (vegyes rendszerű település): a töredékszavazatok alapján, 1–3–5–7… osztósorral. */
export const compSeats = (lists: ListVotes[], seats: number): { seats: number[]; tie: boolean; passed: boolean[] } => listSeats(lists, seats, SAINTE, true);
/** Vármegyei közgyűlés: listás szavazatok, d'Hondt-módszer. */
export const countyListSeats = (lists: ListVotes[], seats: number): { seats: number[]; tie: boolean; passed: boolean[] } => listSeats(lists, seats, DHONDT, true);

const D2014 = parseDay('2014-10-12'), D2024 = parseDay('2024-06-09');
export type CapitalRule = 'list' | 'mayors';
/**
 * A Fővárosi Közgyűlés összetétele. 2014 és 2019 között: a főpolgármester, a 23 kerületi polgármester és 9 kompenzációs listás tag.
 * 2024-től (és 2014 előtt): a főpolgármester és 32, fővárosi listán választott tag, d'Hondt-módszerrel, 5 százalékos küszöbbel.
 */
export const capitalRule = (day: number): CapitalRule => (day >= D2014 && day < D2024 ? 'mayors' : 'list');
export const CAPITAL_LIST_SEATS = 32, CAPITAL_COMP_SEATS = 9;
export const capitalListSeats = (lists: ListVotes[]): { seats: number[]; tie: boolean; passed: boolean[] } => listSeats(lists, CAPITAL_LIST_SEATS, DHONDT, false);
/**
 * Fővárosi kompenzációs lista (2014–2019): a kerületi polgármesterjelöltek és a főpolgármester-jelöltek töredékszavazatai alapján 9 hely,
 * d'Hondt-módszerrel (1–2–3… osztósor) – nem a települési kompenzációs listák 1–3–5 osztósorával. A 2014-es hivatalos kiosztáson ellenőrizve.
 * A küszöb alkalmazása itt modellfeltevés: a 2014-es eredményben minden lista meghaladta, ezért az adatból nem ellenőrizhető.
 */
export const capitalCompSeats = (lists: ListVotes[]): { seats: number[]; tie: boolean; passed: boolean[] } => listSeats(lists, CAPITAL_COMP_SEATS, DHONDT, true);
/** Az általános választás napja: 2019-ig október második vasárnapja, 2024-től az európai parlamenti választás napja (június második vasárnapja). Ötévente. */
export function localElectionDay(year: number): number | null {
  if (year < 2014 || (year - 2014) % 5 !== 0) return null; const m = year < 2024 ? 10 : 6; let d = Math.floor(Date.UTC(year, m - 1, 1) / 864e5); while ((((d + 4) % 7) + 7) % 7) d++; return d + 7;
}
/** A megbízatás hossza években: 2014 óta öt év. */
export const TERM_YEARS = 5;
/** Egyéni listás választás: a legtöbb szavazatot kapott jelöltek jutnak be; a polgármester és az egyéni kerület relatív többséggel dől el. */
export const topN = (votes: number[], n: number): number[] => votes.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, n).map((x) => x[1]);
