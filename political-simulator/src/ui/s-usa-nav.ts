/**
 * Melyik képernyő érhető el, ha a részletes amerikai modell fut. Az amerikai játékban a nemzeti motor (`w.nation`) alszik, a politikát a részletes modell adja; ezért a rá épülő képernyők helyett az amerikai képernyő nyílik.
 * Megmarad: Világ, Diplomácia, Kapcsolati háló, Ideológia és rendszer (a világ országaiból dolgoznak) és a Beállítások (benne a mentések).
 */
import type { ScreenId } from '../app/app.ts';
import type { World } from '../world/types.ts';
import { usPlay } from '../usa/util.ts';

export const US_DORMANT: readonly ScreenId[] = ['country', 'office', 'party', 'house', 'gov', 'local', 'elections', 'eco', 'society', 'people', 'tv', 'archive', 'sandbox'];
/** A ténylegesen megnyíló képernyő. */
export const usScreen = (w: World | null, s: ScreenId): ScreenId => (w && usPlay(w) && US_DORMANT.includes(s) ? 'usa' : s);
