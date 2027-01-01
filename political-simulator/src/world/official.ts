/**
 * A betöltött alsóházi összetétel és a hivatalos választási nyilvántartás (IPU Parline) összevetése: melyik napon választották a betöltött összetételt, volt-e a kezdőnapig újabb választás,
 * és melyik nap írható ki a választás napjaként. Kitalált vagy hónapból számított nap soha nem jelenik meg a választás napjaként: ahol nincs dokumentált nap, az érték null.
 */
import type { Country, CountryId } from './types.ts';
import { ROW } from './data.ts';
import { KNOWN, NEWER } from './known.ts';
import { PARLINE } from './parline.ts';
import { EN_MONTHS, dayOf, fmtDate, iso, parseDay } from '../core/calendar.ts';

/** két dátum ugyanarra a választásra vonatkozik, ha legfeljebb ennyi nap van köztük (a források a fordulók különböző napjait adják meg) */
const SAME = 45;
/** a World Factbook dátummezője napra pontosan: „5/29/2024”, több napnál az utolsó („3/1/2024 to 5/10/2024”), vagy „22 September 2018”; csak hónap vagy év esetén null */
export function exactDay(s: string | undefined): number | null {
  const l = [...(s ?? '').matchAll(/(\d{1,2})\/(\d{1,2})\/((?:19|20)\d\d)/g)]; if (l.length) { const x = l[l.length - 1]; return dayOf(+x[3], +x[1], +x[2]); }
  const m = (s ?? '').match(/^(\d{1,2}) ([A-Z][a-z]+) ((?:19|20)\d\d)$/), k = m ? EN_MONTHS.indexOf(m[2]) : -1; return m && k >= 0 ? dayOf(+m[3], k + 1, +m[1]) : null;
}
/** A betöltött összetétel választásának napja: a kézzel rögzített sor kelte, különben az országadaté; ha az ugyanaz a választás, mint a hivatalos nyilvántartásé, akkor a hivatalos (utolsó szavazási) nap. */
export function compositionDay(id: CountryId): number | null {
  const k = KNOWN[id]?.date, d = k ? parseDay(k) : exactDay(ROW.get(id)?.lower?.last), P = PARLINE[id]; if (k || d === null || !P) return d;
  return d >= parseDay(P.from) - SAME && d <= parseDay(P.to) + SAME ? parseDay(P.to) : d;
}
/** Újabb választás volt a betöltött összetételnél, és az eredménye nincs betöltve: kézi megjegyzés, különben a hivatalos nyilvántartásból levezetett mondat; null, ha nem volt. `start`: a kezdőnap (éééé-hh-nn). */
export function newerVote(id: CountryId, start: string): { date: string; note: string } | null {
  if (id === 'HUN') return null; /* a saját országmodul keltezett kezdőpontja mindig a kezdőnapon érvényes összetételt adja */ const n = NEWER[id]; if (n) return n.date <= start && !((KNOWN[id]?.date ?? '') >= n.date) ? n : null;
  const P = PARLINE[id], d = compositionDay(id); if (!P || P.to > start || d === null || parseDay(P.from) <= d + SAME) return null;
  return { date: P.to, note: `újabb választás volt (${fmtDate(parseDay(P.to))}, az IPU Parline hivatalos nyilvántartása szerint), az eredménye nincs betöltve` };
}
/**
 * A kezdő sorban választási napként kiírható nap a kezdőnapon: a betöltött összetétel dokumentált napja; ahol nincs betöltött pártadat, a legutóbbi választás hivatalos napja. Null, ha nincs ilyen, vagy ha a betöltött összetétel a kezdőnapnál későbbi választásé.
 * (A saját országmodul keltezett kezdőpontja a választás napját maga hordozza.)
 */
export function voteDay(c: Country, start: number): number | null {
  if (c.id === 'HUN') return c.lastElection; const d = compositionDay(c.id), P = PARLINE[c.id];
  if (d !== null) return d <= start ? d : null;
  return !NEWER[c.id] && P && parseDay(P.to) <= start && !c.parties.some((p) => p.documented) ? parseDay(P.to) : null;
}
/** a hivatalos nyilvántartás szerint a ház működése a kezdőnapon fel van függesztve */
export const suspendedHouse = (id: CountryId, start: number): boolean => PARLINE[id]?.status === 'Suspended' && PARLINE[id].to <= iso(start);
