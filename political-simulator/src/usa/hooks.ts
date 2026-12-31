/**
 * Az amerikai modell belső eseménykapcsolói. A modulok a betöltésükkor feliratkoznak (`on`), az index.ts a lépésekben sorra hívja őket (`run`).
 * A sorrend NEM a feliratkozás sorrendjéből következik (az a modulok betöltési sorrendjétől függne), hanem az alábbi rögzített táblából: eseményenként a modulok sora.
 * Egy modul egy eseményre egyszer iratkozhat fel; ha egy lépésben több dolga van, azt a saját függvényében rendezi sorba.
 * Ez a tábla a program statikus huzalozása, nem a szimuláció állapota: a mentésbe nem kerül.
 *
 * Események:
 *  - `init`: a kezdőállapot felépítése az adatcsomagból (a gyökér már létezik, minden modul a saját részét tölti ki);
 *  - `load`: régi vagy hiányos állapot pótlása (opcionális mezők); a betöltés után egyszer fut;
 *  - `day` (a nap végén), `week` (vasárnap), `month` (a hónap első napja), `year` (január 1.);
 *  - `due:<fajta>`: esedékes naptári tétel (types.ts: DueKind), a kulcs a tétel kulcsa; kezelő nélküli tétel hiba;
 *  - értesítések (`note`): `seated` valaki hivatalba lépett vagy távozott (kulcs: tisztségkulcs), `elected` lezárt verseny (tisztségkulcs), `cycle` lezárt választási nap (év),
 *    `law` lezárt kongresszusi ügy (azonosító), `ruling` bírósági döntés (azonosító), `plan` új körzetbeosztás (tagállam sorszáma), `rule` szabályváltozás (`<hatókör>:<kulcs>`),
 *    `party` párt alakult, megszűnt vagy egyesült (azonosító), `census` népszámlálás (év), `crisis` alkotmányos válság kezdete vagy vége (fajta), `suspend` és `resume` a szövetségi réteg felfüggesztése és újraindulása.
 *    Az értesítés sorba áll, és az éppen futó kezelő visszatérése után kerül kiosztásra (a kezelők nem ágyazódnak egymásba).
 *  - `sync`: az állapot kiírása a motor felé (link.ts), a havi lépés végén és minden szövetségi tisztségváltás után.
 *
 * Függőségi rend: egy modul csak a MODS sorában ELŐTTE álló modulok függvényeit importálhatja (és az alapfájlokat: types, util, cols, plan, hooks, log, guard, namekey, office,
 * data, pack*, realkeys, check, todo). A sorban utána álló modul felé kizárólag naptári tétellel (calendar.ts: schedule), értesítéssel (`note`) vagy az állapoton keresztül üzen
 * (pl. az elnök elé került ügyet a Kongresszus napi lépése viszi tovább). Ezt a tests/usa-layers.test.ts a forrásból ellenőrzi.
 * A testületek egészét érintő változásról egyetlen értesítés megy: `seated` `B:cong` kulccsal az új Kongresszus megalakulásakor, `B:leg:<ÁL>` kulccsal az új tagállami törvényhozáséról.
 */
import type { World } from '../world/types.ts';
import type { DueKind } from './types.ts';

/** A modulok a rétegek sorrendjében (L1 … L5). */
export const MODS = [
  'rules', 'calendar', 'seats', 'people', // L1
  'parties', 'voters', // L2
  'race', 'primaries', 'elect-federal', 'elect-state', 'elect-local', // L3
  'congress', 'executive', 'scotus', 'states', 'local', 'federalism', 'census', 'evolution', // L4 (ebben a sorrendben: a később álló hívhatja a korábbit)
  'start', 'fiction', 'link', 'career', 'sandbox', 'check', // L5
] as const;
export type Mod = (typeof MODS)[number];
export type Note = 'seated' | 'elected' | 'cycle' | 'law' | 'ruling' | 'plan' | 'rule' | 'party' | 'census' | 'crisis' | 'suspend' | 'resume';
export type UsEvent = 'init' | 'load' | 'day' | 'week' | 'month' | 'year' | 'sync' | `due:${DueKind}` | Note;
/** Kezelő: a világ, az esemény kulcsa és a nap (naptári tételnél az esedékesség napja). */
export type Hook = (w: World, key: string, day: number) => void;

/** Eseményenként a modulok futási sorrendje; ami itt nem szerepel (naptári tételek, értesítések), az a MODS sorrendjében fut. */
const ORDER: Partial<Record<UsEvent, readonly Mod[]>> = {
  // szabályok → népesség és körzetbeosztás → pártok → dokumentált kezdőállapot → személyek → választói modell → intézmények → területi rétegek → választási naptárak → játékos → tükrözés
  init: ['rules', 'census', 'parties', 'start', 'seats', 'people', 'voters', 'congress', 'executive', 'scotus', 'states', 'local', 'federalism', 'evolution', 'race', 'primaries', 'elect-federal', 'elect-state', 'elect-local', 'calendar', 'career', 'link', 'check'],
  day: ['seats', 'race', 'primaries', 'elect-federal', 'elect-state', 'elect-local', 'congress', 'executive', 'scotus', 'states', 'local', 'federalism', 'census', 'evolution', 'fiction', 'career', 'link'],
  week: ['voters', 'race', 'primaries', 'elect-federal', 'elect-state', 'elect-local', 'congress', 'executive', 'evolution', 'career'],
  month: ['people', 'parties', 'voters', 'congress', 'executive', 'scotus', 'federalism', 'states', 'local', 'census', 'evolution', 'fiction', 'career', 'link'],
  year: ['census', 'states', 'local', 'voters', 'parties', 'people', 'seats', 'race', 'primaries', 'elect-federal', 'elect-state', 'elect-local', 'congress', 'executive', 'scotus', 'federalism', 'evolution', 'fiction', 'calendar', 'career', 'link'],
};
const rank = (ev: UsEvent, m: Mod): number => { const o = ORDER[ev] ?? MODS, i = o.indexOf(m); if (i < 0) throw new Error(`a(z) ${m} modul nem iratkozhat fel a(z) ${ev} eseményre (hooks.ts: ORDER)`); return i; };

const H = new Map<string, { m: Mod; r: number; fn: Hook }[]>();
/** Feliratkozás: modulonként és eseményenként egy kezelő. Ismételt feliratkozás (ugyanaz a modul, ugyanaz az esemény) hiba. */
export function on(ev: UsEvent, mod: Mod, fn: Hook): void {
  const a = H.get(ev) ?? []; if (!H.has(ev)) H.set(ev, a);
  if (a.some((x) => x.m === mod)) throw new Error(`kettős feliratkozás: ${mod} → ${ev}`);
  a.push({ m: mod, r: rank(ev, mod), fn });
  a.sort((x, y) => x.r - y.r);
}

/**
 * Egy réteg önálló vizsgálata (csak a tesztek hívják): ha adott, csak a felsorolt modulok kezelői és ellenőrzői futnak, a többi modul eseményei elmaradnak. `null`: minden modul.
 * A játék és a mérőprogramok soha nem szűkítenek; nem része az állapotnak.
 */
export function isolate(mods: readonly Mod[] | null): void { ONLY = mods ? new Set(mods) : null; }
let ONLY: ReadonlySet<Mod> | null = null;
export const active = (m: Mod): boolean => ONLY === null || ONLY.has(m);

const Q: [Note, string][] = [];
let depth = 0;
/** Értesítés sorba állítása; a futó kezelő visszatérése után kerül kiosztásra. Lépésen kívül (pl. homokozóparancsból) azonnal kiosztódik. */
export function note(w: World, ev: Note, key = ''): void {
  Q.push([ev, key]);
  if (depth === 0) drain(w);
}
function drain(w: World): void {
  for (let n = 0; Q.length; n++) {
    if (n > 20000) { Q.length = 0; throw new Error('amerikai modell: az értesítések nem fogynak el (körkörös kiváltás)'); }
    const [ev, key] = Q.shift()!;
    const a = H.get(ev); if (!a) continue;
    depth++;
    try { for (let i = 0; i < a.length; i++) if (active(a[i].m)) a[i].fn(w, key, w.day); } finally { depth--; }
  }
}
/** Az eseményre feliratkozott kezelők hívása a rögzített sorrendben, majd a közben keletkezett értesítések kiosztása. Visszaadja, hány kezelő futott. */
export function run(ev: UsEvent, w: World, key = '', day = w.day): number {
  const a = H.get(ev); if (!a) return 0; let n = 0;
  depth++;
  try { for (let i = 0; i < a.length; i++) { if (!active(a[i].m)) continue; n++; a[i].fn(w, key, day); if (depth === 1 && Q.length) { depth--; try { drain(w); } finally { depth++; } } } } finally { depth--; }
  if (depth === 0 && Q.length) drain(w);
  return n;
}
/** Megszakadt lépés utáni tisztítás (a sorban maradt értesítések eldobása). Az index.ts minden lépés elején hívja. */
export function resetQueue(): void { Q.length = 0; depth = 0; STEP++; }
let STEP = 1;
/** A futó lépés sorszáma; 0, ha éppen egyetlen kezelő sem fut. A lépésen belüli segédadatok (pl. race.ts: a nap jelöltforrása) csak ugyanazzal a nem nulla számmal használhatók újra, így a lépésen kívülről kért eredmény mindig csak az állapottól függ. */
export const stepNo = (): number => (depth > 0 ? STEP : 0);

/** A feliratkozások listája `esemény:modul` alakban, rendezve (a tesztek ezzel ellenőrzik, hogy a teszt és a böngészős csomag ugyanazt a huzalozást látja). */
export function wiring(): string[] { const out: string[] = []; for (const [ev, a] of H) for (const x of a) out.push(ev + ':' + x.m); return out.sort(); }
export const hooked = (ev: UsEvent): number => H.get(ev)?.filter((x) => active(x.m)).length ?? 0;
