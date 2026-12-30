/**
 * Az amerikai modell belső eseménykapcsolói. A modulok a betöltésükkor feliratkoznak (`on`), az index.ts a lépésekben sorra hívja őket (`run`).
 * A sorrendet a feliratkozáskor megadott sorszám adja (azonos sorszámnál a feliratkozás sorrendje), ezért a futás determinisztikus.
 * Ez a tábla a program statikus huzalozása, nem a szimuláció állapota: a mentésbe nem kerül, és minden betöltéskor ugyanígy épül fel.
 *
 * Események:
 *  - `init`: a kezdőállapot felépítése az adatcsomagból (a gyökér már létezik, minden modul a saját részét tölti ki);
 *  - `load`: régi vagy hiányos állapot pótlása (opcionális mezők), minden lépés előtt olcsón futtatható;
 *  - `day`, `week` (vasárnap), `month` (a hónap első napja, a motor havi lépésének végén), `year` (január 1.);
 *  - `due:<fajta>`: esedékes naptári tétel (calendar.ts: DUE), az `arg` a tétel kulcsa;
 *  - `seated`: valaki hivatalba lépett vagy távozott (az `arg` a tisztségkulcs) – a tükrözések és a gyorsítótárak frissítéséhez;
 *  - `sync`: az állapot kiírása a motor felé (link.ts), a havi lépés végén és minden szövetségi tisztségváltás után.
 */
import type { World } from '../world/types.ts';

export type Hook = (w: World, arg: string) => void;
const H: Record<string, { ord: number; seq: number; fn: Hook }[]> = {};
let seq = 0;

/** Feliratkozás egy eseményre. `ord`: sorrend (kisebb előbb); a modulok kiosztott sávjai az index.ts fejlécében. */
export function on(ev: string, ord: number, fn: Hook): void {
  const a = (H[ev] ??= []);
  a.push({ ord, seq: seq++, fn });
  a.sort((x, y) => x.ord - y.ord || x.seq - y.seq);
}

/** Az eseményre feliratkozott függvények hívása sorrendben. Visszaadja, hány futott. */
export function run(ev: string, w: World, arg = ''): number {
  const a = H[ev]; if (!a) return 0;
  for (let i = 0; i < a.length; i++) a[i].fn(w, arg);
  return a.length;
}

/** A feliratkozások listája (ellenőrzéshez és a tesztekhez). */
export const hooked = (ev: string): number => H[ev]?.length ?? 0;
