/**
 * A dokumentált kezdőállapot felépítése az adatcsomagból a világ kezdőnapjára: tisztségek és betöltőik, a kezdőnap előtt eldőlt, még hatályba nem lépett változások,
 * a kamarák összetétele, az adatcsomag ujjlenyomata.
 *
 * Szabályok:
 *  - csak a kezdőnapig dokumentált tények kerülnek az állapotba (`docAt`); ami a kezdőnap után lép hatályba (pl. a megválasztott Kongresszus január 3-i megalakulása, kormányzói
 *    beiktatások, a megválasztott törvényhozások megalakulása), az a megválasztottak listájára kerül `pend` forrással, és a szimuláció rendes hivatalba lépési útján valósul meg;
 *  - ahol nincs névvel dokumentált betöltő (a választás előtti névsorú kamarák, seriffek, ügyészek, testületek), ott nincs megnevezett személy: csak a dokumentált pártösszetétel,
 *    illetve jelölt modellbecslés áll; a nem dokumentált érték soha nem jelenik meg tényként;
 *  - a polgármesterek névvel csak megbízható forrásjelöléssel (h, vagy m ellentmondás nélkül) szerepelnek;
 *  - a kezdőnapi állapot minden eleme `doc` jelölést kap, amelyet az első szimulált változás töröl.
 * A támogatott kezdőnapok köre az adatcsomag lefedettségéből következik (`supported`).
 *
 * Írt mezők: `us.pk`; minden más a megfelelő modul függvényein keresztül (seats.ts, people.ts, parties.ts).
 * Események: `init`, `due:pend`.
 */
import type { World } from '../world/types.ts';
import { todo } from './todo.ts';

/** Az adatcsomag azonosítóoszlopainak ujjlenyomata a megadott táblahosszakra (a mentés `pk` mezőjével való összevetéshez; a link.ts hívja betöltéskor). */
export function packDigest(n?: readonly number[]): { v: number; n: number[]; dig: string } { void n; return todo('start.packDigest'); }
/** Támogatott-e a kezdőnap (van-e hozzá elegendő dokumentált adat az adatcsomagban). */
export function supported(day: number): boolean { return todo('start.supported'); }
/** A támogatott kezdőnapok és rétegenkénti lefedettségük (`doc`, `est`, `none`) a kezdőképernyő és az „Adatok” lap számára. */
export interface StartInfo { day: number; label: string; layers: Record<string, 'doc' | 'est' | 'none'>; note: string }
export function startDays(): StartInfo[] { return todo('start.startDays'); }
/** A kezdőállapot összefoglalója a megadott világra: mi dokumentált, mi becsült, mely függő változások várnak (a felület „Adatok” lapjához és a tesztekhez). */
export function startSummary(w: World): { doc: number; est: number; pend: { d: number; t: string }[] } { return todo('start.startSummary'); }
