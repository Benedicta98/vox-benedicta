/**
 * Fiktív világmodul (kitalált település a mély modellben): a bekötés helye. Amíg a modul nem készült el, ez a fájl csonk: egyetlen eseményre sem iratkozik fel, állapotot nem ír,
 * a bekapcsolása hibát dob. A fiktív tartalom kizárólag a `fiction-*` fájlokban él; a motor korábbi moduljai, az alapfájlok és az adatcsomag ezeket nem importálhatják (tests/usa-layers.test.ts).
 */
import type { World } from '../world/types.ts';

/** A modul bekapcsolásának adatai: a szereplőlap azonosítója, a befogadó megye kódja, és a település választói eltolása (log-esély). */
export interface FicOpts { id: string; host?: string; shift?: number }
/** A fiktív település felépítése a kész kezdőállapotra (az index.ts hívja az `init` lépés után). */
export function buildFiction(w: World, o: FicOpts): void { void w; void o; throw new Error('a fiktív világmodul még nincs bekötve'); }
