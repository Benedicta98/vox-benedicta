/**
 * A mély modell naptára (`us.el.cal`): rendezett tételek [nap, fajta, kulcs]. Az esedékes tételeket az index.ts osztja ki a `due:<fajta>` kezelőknek.
 * Azonos napra eső tételek sorrendje: a fajta DUE_ORDER szerinti sorszáma, azon belül a kulcs. A törvényes időpontok (választás napja, ciklus kezdete) a rules.ts függvényei.
 */
import type { World } from '../world/types.ts';
import { CAPS, type DueKind, type UsDue, type UsState } from './types.ts';
import { usOf } from './util.ts';
import { hooked } from './hooks.ts';
import { checker } from './check.ts';

/** Az azonos napra eső tételek rendje: előbb a függő hivatalba lépések és ciklusváltások, aztán a választások, a hitelesítés, az elektori lépések, végül az intézményi határidők. */
export const DUE_ORDER: Record<DueKind, number> = {
  plan: 0, pend: 1, term: 2, inaug: 3, sess: 4, census: 5, apport: 6, redist: 7,
  pprim: 10, prim: 11, prun: 12, conv: 13, gen: 14, runoff: 15, special: 16, local: 17, ballot: 18,
  cert: 20, recount: 21, ecmeet: 22, eccount: 23, contingent: 24,
  fund: 30, debt: 31, scterm: 32, rat: 33,
};
/**
 * A tételek kulcsai és kezelői (egy fajtára több modul is feliratkozhat; mindegyik csak a saját kulcsait kezeli, a többit szó nélkül átengedi):
 *  - `plan` (kulcs: az év): az elfogadott körzetbeosztás hatályba lépése az új Kongresszus megalakulásának napján, a hivatalba lépések előtt – census.ts;
 *  - `pend` (az adatcsomag tételének kulcsa): a kezdőnap előtt eldőlt, nem hivatalba lépés jellegű változás – start.ts;
 *  - `term` (üres kulcs): az aznap esedékes megválasztottak hivatalba lépése (`us.nx`) – seats.ts; `app:<ÁL>`: a kormányzó új ciklusának első napja, a kinevezett tagállami tisztségviselők megbízatásának vége – elect-state.ts;
 *  - `inaug` (év): új elnöki ciklus – executive.ts;  `sess` (tagállam kódja): az új törvényhozás megalakulása – seats.ts;
 *  - `pprim` (`<év>:<ÁL>`), `conv` (`<év>:<párt>`): elnökjelölési előválasztás és konvenció – primaries.ts;  `prim`, `prun` (tagállam kódja): tagállami előválasztási nap és második fordulója – primaries.ts;
 *  - `gen` (év): általános választási nap – elect-federal.ts, elect-state.ts, elect-local.ts (mindegyik a saját tisztségeit);
 *  - `runoff`, `recount`, `cert` (versenyazonosító): race.ts;  `cert` (`ec:<év>`): elect-federal.ts;
 *  - `special` (tisztségkulcs): időközi választás – a tisztség szintje szerint elect-federal.ts, elect-state.ts (törvényhozási hely választása vagy kinevezése a `leg.vac` szabály szerint, kormányzó visszahívási szavazása,
 *    a rendes választási naptól eltérő napú rendes választás) vagy elect-local.ts;  `local` (tagállam kódja vagy `pl:<n>`): elect-local.ts;
 *  - `ecmeet`, `eccount`, `contingent` (év): elect-federal.ts;  `fund`, `debt` (pénzügyi év): congress.ts;  `scterm` (év): scotus.ts;
 *  - `census`, `apport` (év), `redist` (`<ÁL>:<cd|su|sl>`): census.ts;  `rat` (a módosítás azonosítója): evolution.ts;
 *  - `ballot` (`<ÁL>:<azonosító>` tagállami, `pl:<n>:<azonosító>`, `cty:<n>:<azonosító>` vagy `sd:<n>:<azonosító>` (iskolakörzet) helyi): states.ts, illetve local.ts.
 */
const before = (a: UsDue, b: UsDue): boolean => a[0] !== b[0] ? a[0] < b[0] : DUE_ORDER[a[1]] !== DUE_ORDER[b[1]] ? DUE_ORDER[a[1]] < DUE_ORDER[b[1]] : a[2] < b[2];

/**
 * Tétel felvétele rendezve. Ugyanaz a tétel (nap, fajta, kulcs) kétszer nem kerül be. A múltba ütemezett tétel a mai napra kerül.
 * A mai napra szóló tétel még ma lefut: a napi lépés esedékességi köre minden kezelőcsoport (napi, heti, éves) után újra kiosztja a már esedékes tételeket.
 */
export function schedule(w: World, day: number, kind: DueKind, key = ''): void {
  const cal = usOf(w).el.cal, d: UsDue = [Math.max(day, w.day), kind, key];
  let lo = 0, hi = cal.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (before(cal[m], d)) lo = m + 1; else hi = m; }
  const x = cal[lo]; if (x && x[0] === d[0] && x[1] === kind && x[2] === key) return;
  cal.splice(lo, 0, d);
  if (cal.length > CAPS.cal + 200) throw new Error('amerikai naptár: túl sok tétel (' + cal.length + ')');
}
/** Tételek törlése fajta és (ha megadott) kulcs szerint; visszaadja a törölt tételek számát. */
export function unschedule(w: World, kind: DueKind, key?: string): number {
  // helyben töröl (a tömb azonossága megmarad), így a kiosztás közben tartott hivatkozás sem avul el
  const cal = usOf(w).el.cal, n = cal.length; let i = 0; while (i < n && !(cal[i][1] === kind && (key === undefined || cal[i][2] === key))) i++;
  if (i === n) return 0; let k = i; for (i++; i < n; i++) { const d = cal[i]; if (!(d[1] === kind && (key === undefined || d[2] === key))) cal[k++] = d; }
  cal.length = k; return n - k;
}
/** Egy fajta feltételnek megfelelő tételeinek törlése (helyben, mint az `unschedule`); visszaadja a törölt tételek számát. */
export function unscheduleIf(w: World, kind: DueKind, drop: (day: number, key: string) => boolean): number {
  const cal = usOf(w).el.cal; let k = 0; const n = cal.length;
  for (const d of cal) if (!(d[1] === kind && drop(d[0], d[2]))) cal[k++] = d;
  cal.length = k; return n - k;
}
/** A fajta (és kulcs) legközelebbi esedékessége, vagy 0. */
export function nextDue(us: UsState, kind: DueKind, key?: string): number {
  for (const d of us.el.cal) if (d[1] === kind && (key === undefined || d[2] === key)) return d[0];
  return 0;
}
/** A naptár egy szakasza (megjelenítéshez). */
export function dueList(us: UsState, from = 0, to = Infinity, kinds?: readonly DueKind[]): UsDue[] {
  return us.el.cal.filter((d) => d[0] >= from && d[0] <= to && (!kinds || kinds.includes(d[1])));
}
checker('calendar:order', (_w, us, bad) => {
  // a napon belüli rend is kötött (DUE_ORDER, majd kulcs), minden tételnek van kezelője, és nincs ismétlődés
  const c = us.el.cal, kinds = new Set<string>();
  for (let i = 0; i < c.length; i++) {
    if (DUE_ORDER[c[i][1]] === undefined) { bad('ismeretlen naptári fajta: ' + JSON.stringify(c[i])); continue; }
    if (i && DUE_ORDER[c[i - 1][1]] !== undefined && !before(c[i - 1], c[i])) bad('a naptár nem rendezett vagy ismétlődő tételt tartalmaz: ' + JSON.stringify(c[i]));
    if (!kinds.has(c[i][1])) { kinds.add(c[i][1]); if (hooked(`due:${c[i][1]}`) === 0) bad('kezelő nélküli naptári tétel: ' + JSON.stringify(c[i])); }
  }
});
