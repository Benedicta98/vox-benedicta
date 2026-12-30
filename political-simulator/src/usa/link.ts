/**
 * Illesztés a globális motorhoz. A mély modell a tulajdonosa az amerikai politikának; ez a modul tükrözi az állapotot a motor országsorába (`w.countries.USA`), hogy a világ többi
 * része (diplomácia, gazdaság, hírek, kapcsolati háló, intézményi mutatók) változatlanul működjön, és ez adja tovább a kiemelt eseményeket a világ híreibe.
 *
 * Szerződés (amíg `usOn(w)` igaz, az amerikai ország politikai mezőinek egyetlen írója ez a modul):
 *  - pártok: a motor pártjai közt legfeljebb CAPS.engParties amerikai párt; azonosítójuk közös és soha nem változik; a párt profilját (irány és stílus) a mély modell írja,
 *    az áramlatok befolyással súlyozott átlagából; a motor pártvezetője mindig kitalált pártelnök;
 *  - kormány: az államfő és a kormányfő az elnök; valós elnök csak dokumentált Wikidata-azonosítóval tükröződik; elnökváltáskor a teljes kormányváltási tranzakció lefut;
 *  - törvényhozás: 435 és 100 hely pártonként (a betöltetlen hely az utolsó betöltő pártjánál számít, jelölve); a felsőház osztályai a soron következővel az élen;
 *  - a motor általános amerikai választásai, elitrétege és pártalakulási lépései ki vannak kapcsolva; a puccs- és összeomlási ágak megmaradnak: ha a motor megszakítja az
 *    alkotmányos rendet, a szövetségi réteg felfüggesztődik (`us.on = 0`, semleges távozási bejegyzések, üres szövetségi tisztségek), és csak a következő törvényes szövetségi
 *    választáson, kitalált személyekkel indul újra; a tagállami és helyi élet közben megy tovább;
 *  - hírek: a mély napló kiemelt tételeiből háttérben évente legfeljebb hat kerül a világ megőrzött hírei közé, a többi alacsonyabb súllyal.
 * Az adatcsomag és a mentés eltérésekor a mély modell leválik (`usDetach`): a motor általános amerikai modellje viszi tovább az országot következetes naptárral.
 *
 * Írt mezők: `us.on`, `us.off`, `us.log.fw`, `us.log.fy`; a motor amerikai országsora és pártjai.
 * Események: `init`, `load`, `sync`, `day`, `month`, `year`, `seated` (P kulcs), `suspend`, `resume`, `party`.
 */
import type { World } from '../world/types.ts';
import { todo } from './todo.ts';

/** Az állapot kiírása a motor országsorába (idempotens: kétszer hívva ugyanazt adja). */
export function sync(w: World): void { todo('link.sync'); }
/** A mély modell leválasztása: a `w.us` törlődik, a motor általános modellje következetes választási naptárral viszi tovább az országot. `why` a krónikába kerül. */
export function usDetach(w: World, why: string): void { todo('link.usDetach'); }
/** Egyezik-e a mentés az adatcsomaggal (az azonosítótáblák mentett hosszáig számolt ujjlenyomat alapján). */
export function packOk(w: World): boolean { return todo('link.packOk'); }
/** A motor országsorából számolt kormányváltási adat az `institutions/country.ts` `govOf` függvénye számára (a mély modell kormányképe: az elnök pártja, a kamarák többsége). */
export function usGov(w: World): { head: string; parties: string[]; divided: boolean; since: number } { return todo('link.usGov'); }
