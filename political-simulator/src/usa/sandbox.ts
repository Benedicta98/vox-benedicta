/**
 * Homokozó az amerikai modellben: szabályok átírása bármely szinten, kitalált személy ültetése egy helyre, pártok irányának és szervezettségének állítása, az országos hangulat
 * eltolása, események kiváltása (pl. megüresedés, népszámlálás, alkotmányos válság), tagállam felvétele. Minden beavatkozás `user` forrású naplóbejegyzést kap, és a világot
 * homokozóban módosítottnak jelöli (`us.sb`).
 * Tiltott (hibaüzenettel elutasítva): valós személy más tisztségbe ültetése, pártjának módosítása, bármely valós személyt célzó parancs; fiktív botrány vagy elmozdítás valós személy ellen.
 *
 * Írt mezők: `us.sb`; minden más a megfelelő modul függvényein keresztül.
 */
import type { World } from '../world/types.ts';
import type { UsCommand } from './types.ts';
import { todo } from './todo.ts';

/** A homokozóparancsok végrehajtása (`sb-` kezdetűek). Visszatérés: `null` siker esetén, különben a hiba magyar szövege. */
export function sandboxExec(w: World, c: UsCommand): string | null { return todo('sandbox.sandboxExec'); }
/** A kiváltható események jegyzéke a felülethez (kód és felirat). */
export const SB_EVENTS: Record<string, string> = {
  vacancy: 'megüresedés egy kitalált személy által betöltött tisztségben',
  census: 'rendkívüli népszámlálás és újraosztás',
  redraw: 'körzetek újrarajzolása egy tagállamban',
  shutdown: 'finanszírozási határidő előrehozása',
  crisis: 'alkotmányos válság',
  movement: 'reformmozgalom indulása',
  split: 'pártszakadás (áramlat kiválása)',
};
