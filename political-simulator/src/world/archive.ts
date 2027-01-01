/**
 * Választási archívum és felsőházi összetétel: országonként az alsóházi, felsőházi és államfőválasztások sorai,
 * valamint a felsőházi helyek kiosztása (teljes vagy lépcsőzetes megújulás). A sorok egyszerű JSON-adatok a világállapotban.
 */
import type { Country, CountryId, ElectRec, World } from './types.ts';
import { dpow } from '../core/dmath.ts';
import { largestRemainder } from '../institutions/electoral.ts';
import { nextUpper } from '../institutions/rules.ts';
import { KNOWN, NOT_HELD } from './known.ts';
import { compositionDay, newerVote, suspendedHouse, voteDay } from './official.ts';
import { HU_MONTHS, fmtDate, iso, ymd } from '../core/calendar.ts';
import { govDerived, overdueVote } from './build.ts';

export const seatRows = (c: Country): [string, number][] => [...c.parties].filter((p) => p.seats > 0).sort((a, b) => b.seats - a.seats).map((p) => [p.short, p.seats]);
/** egy sor a választási archívumba; országonként a legutóbbi 30 marad meg */
export function record(w: World, id: CountryId, rec: ElectRec): void { const c = w.countries[id], l = ((w.archive ??= {})[id] ??= c ? [startRow(c, w.start)] : []); l.push(rec); if (l.length > 30) l.splice(1, l.length - 30); }
/**
 * A betöltött összetétel elavult lehet: az adat saját menetrendje szerint a kezdőnap előtt újabb választás volt esedékes, és a sor nem annak az eredménye.
 * A visszaadott szöveg az esedékesség éve és hónapja; null, ha ilyen nincs, vagy ha a sor legutóbbi választása már az esedékes választás (keltezett országadat).
 */
export function overdueAt(c: Country, start: number): string | null {
  const d = overdueVote(c.id, start); if (d === null || c.lastElection >= d - 45) return null; const t = ymd(d); return `${t.y}. ${HU_MONTHS[t.m - 1]}`;
}
/** Ha az esedékes választást a kezdőnapig dokumentáltan nem tartották meg (known.ts: NOT_HELD), a forrásolt megjegyzés; különben null. */
export function notHeldAt(c: Country, start: number): string | null { const h = NOT_HELD[c.id]; return h && h.date <= iso(start) && overdueAt(c, start) ? `${h.note} (eredeti esedékesség: ${h.due})` : null; }
/** a sor napja; ahol a választás napja nincs a betöltött adatokban, a mezőben nem áll kitalált nap */
export const recDay = (x: ElectRec): string => (x.noday ? 'a napja nincs betöltve' : fmtDate(x.day, 'hu', true));
/** A kezdő sor: a játék kezdetén (régi mentésnél a betöltéskor) érvényes alsóházi összetétel és kormány. */
export function startRow(c: Country, start: number): ElectRec {
  const sim = c.lastElection > start, doc = c.parties.some((p) => p.documented), cd = c.id === 'HUN' ? null : compositionDay(c.id), later = !sim && cd !== null && cd > start && (doc || !!KNOWN[c.id]?.date);
  const old = sim || later ? null : newerVote(c.id, iso(start)), unc = KNOWN[c.id]?.unconfirmed, held = sim || later || old || !doc ? null : notHeldAt(c, start), due = sim || later || old || !doc || held ? null : overdueAt(c, start), day = sim ? c.lastElection : voteDay(c, start);
  const note = sim ? 'a mentés betöltésekor érvényes összetétel' : later ? `nem korhű: a ${iso(cd!)}-i választás összetétele; a kezdőnapra nincs dokumentált adat` : old ? `${doc ? 'elavult' : 'becsült'} összetétel: ${old.note}` : held ? `a legutóbbi megtartott választás dokumentált összetétele; ${held}` : due ? `elavult lehet: a betöltött adat szerint ${due} táján újabb választás volt esedékes; annak megtartásáról és eredményéről nincs betöltött adat, ez a korábbi választás összetétele` : doc ? 'a kezdőnapon érvényes, dokumentált összetétel' : unc ? `meg nem erősített összetétel: ${unc}` : suspendedHouse(c.id, start) ? 'a törvényhozás működését felfüggesztették; a kezdőnapi összetétel becslés, nem a választás eredménye' : 'a kezdőnapi összetétel becslés';
  return { day: day === null ? start : Math.min(day, start), ...(day === null ? { noday: true as const } : {}), kind: 'lower', sim, seats: seatRows(c), gov: c.parties.filter((p) => p.inGov).map((p) => p.short).join(' – '), leader: c.leader, note, ...(later || old || due || !doc ? { est: true } : {}), ...(!sim && govDerived(c) ? { govEst: true } : {}) };
}
/** A kormányoldal a képernyőn becslésként jelölendő: a kezdőnapi kormány áll még, szimulált választás nem volt, és a kezdőnapi kormányoldal levezetett. */
export const govEstimated = (w: World, c: Country): boolean => c.govNo === 1 && c.lastElection <= w.start && govDerived(c);
/** Egy ország választási archívuma: a kezdő sor, majd a játék közben tartott választások. */
export function archiveOf(w: World, id: CountryId): ElectRec[] { const c = w.countries[id]; return !c ? [] : w.archive?.[id] ?? [startRow(c, w.start)]; }
const split = (total: number, k: number): number[] => Array.from({ length: k }, (_, i) => Math.floor(total / k) + (i >= k - (total % k) ? 1 : 0));
/** felsőházi helyek kiosztása szavazatarányokból: többségi torzítás (pow) és küszöb után a legnagyobb maradék módszerével */
function allot(shares: [string, number][], seats: number, pow: number, th = 0): Record<string, number> {
  const sum = shares.reduce((a, x) => a + x[1], 0) || 1, ok = shares.filter((x) => x[1] / sum >= th), l = (ok.length ? ok : shares).map(([id, v]) => ({ id, votes: dpow(Math.max(1e-6, v / sum), pow) * 1e6 })), m = largestRemainder(l, seats);
  return Object.fromEntries([...m].filter((x) => x[1] > 0));
}
const total = (cl: Record<string, number>[]): Record<string, number> => { const o: Record<string, number> = {}; for (const x of cl) for (const [p, k] of Object.entries(x)) o[p] = (o[p] ?? 0) + k; return o; };
/** A felsőház kezdő összetétele: becslés az alsóházi mandátumarányokból (dokumentált felsőházi összetétel nincs betöltve). */
export function initUpper(c: Country, startDay: number): void {
  const U = c.inst.upper, R = c.inst.rules?.upper; if (!U?.elected || !R) return;
  const sh = c.parties.filter((p) => p.seats > 0).map((p) => [p.id, p.seats] as [string, number]), k = R.classes ?? 1;
  const classes = split(U.seats, k).map((n) => allot(sh, n, 1));
  c.upper = { seats: total(classes), est: true }; if (k > 1) c.upper.classes = classes;
  const nx = nextUpper(c.inst.rules!, startDay); if (nx) c.upper.next = nx;
}
/** A felsőház megújítása egy választás szavazatarányaiból: teljes megújulás, vagy lépcsőzetesnél a legrégebbi osztály cseréje. */
export function renewUpper(c: Country, shares: [string, number][]): boolean {
  const U = c.inst.upper, R = c.inst.rules?.upper; if (!U?.elected || !R || !shares.length) return false;
  const k = R.classes ?? 1, up = (c.upper ??= { seats: {} });
  // lépcsőzetes megújulás: a legrégebbi osztály helyére ugyanannyi új hely kerül; a becslés jelölése addig marad, amíg minden osztály meg nem újult
  if (k > 1) { const cl = up.classes ?? split(U.seats, k).map((n) => allot(shares, n, 1)), gone = cl.shift()!; cl.push(allot(shares, Object.values(gone).reduce((a, b) => a + b, 0), R.pow, R.threshold)); up.classes = cl; up.seats = total(cl); up.renewed = (up.renewed ?? 0) + 1; if (up.renewed >= k) delete up.est; }
  else { up.seats = allot(shares, U.seats, R.pow, R.threshold); delete up.est; }
  return true;
}
/** kormánytöbbség a felsőházban: a kormánypártok helyei és az összes hely */
export function upperBalance(c: Country, gov: string[]): [number, number] { const s = c.upper?.seats ?? {}; return [gov.reduce((a, p) => a + (s[p] ?? 0), 0), Object.values(s).reduce((a, b) => a + b, 0)]; }
export const upperRows = (c: Country): [string, number][] => Object.entries(c.upper?.seats ?? {}).sort((a, b) => b[1] - a[1]).map(([id, k]) => [c.parties.find((p) => p.id === id)?.short ?? id, k]);
