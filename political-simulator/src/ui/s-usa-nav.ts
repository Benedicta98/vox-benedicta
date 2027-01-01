/**
 * Melyik képernyő érhető el, ha a részletes amerikai modell fut. Az amerikai játékban a nemzeti motor (`w.nation`) alszik, a politikát a részletes modell adja; ezért a rá épülő képernyők helyett az amerikai képernyő nyílik.
 * Megmarad: Világ, Diplomácia, Kapcsolati háló, Ideológia és rendszer (a világ országaiból dolgoznak) és a Beállítások (benne a mentések).
 */
import type { App, ScreenId } from '../app/app.ts';
import type { World } from '../world/types.ts';
import { usPlay } from '../usa/util.ts';
import { h, type V } from './vdom.ts';

export const US_DORMANT: readonly ScreenId[] = ['country', 'office', 'party', 'house', 'gov', 'local', 'elections', 'eco', 'society', 'people', 'tv', 'archive', 'sandbox'];
/** A ténylegesen megnyíló képernyő. */
export const usScreen = (w: World | null, s: ScreenId): ScreenId => (w && usPlay(w) && US_DORMANT.includes(s) ? 'usa' : s);
/** Hivatkozás az amerikai képernyő egy fülére a többi képernyőről; csak olyan világban használható, amelyben a részletes modell fut (`w.us`). */
export const usLink = (a: App, text: string, tab: string, ui: Record<string, unknown> = {}): V => h('button', { type: 'button', class: 'lnk uslk', onclick: () => a.go('usa', { 'tab.usa': tab, ...ui }) }, text);
