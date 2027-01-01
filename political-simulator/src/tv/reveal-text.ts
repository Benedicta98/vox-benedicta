/** Az eredménybemutató közös feliratai: a tévéműsor, a választási központ és a kiadás ugyanezeket használja. */
import { num } from '../i18n/hungarian.ts';
import { L } from '../i18n/ui.ts';
import type { Order, Reveal } from '../politics/reveal.ts';

/** Állandó felirat az eredményt bemutató műsorokon. */
export const REVEAL_LABEL = (): string => L('SZIMULÁCIÓ · a végeredmény bemutatása, nem szavazatszámlálás', 'SIMULATION · presenting the final result, not a vote count');
export const orderText = (o: Order, R?: Pick<Reveal, 'family' | 'kind'>): string => {
  const reg = R?.family === 'regional', two = R?.family === 'tworound', irv = R?.family === 'irv';
  switch (o) {
    case 'margin': return R?.kind === 'local' ? L('a legszorosabb települések a végén', 'closest towns last') : two ? L('a legszorosabb első fordulós eredmények a végén', 'closest first rounds last') : irv ? L('az első helyek szerint legszorosabbak a végén', 'closest first preferences last') : reg ? L('a legszorosabb térségek a végén', 'closest regions last') : L('a legszorosabb körzetek a végén', 'closest constituencies last');
    case 'region': return L('térségenként, ábécérendben', 'region by region, alphabetical');
    case 'alpha': return L('név szerint, ábécérendben', 'alphabetical by name');
    default: return L('a legkisebbtől a legnagyobbig', 'smallest to largest');
  }
};
export const orderName = (o: Order): string => ({ margin: L('Szoros a végén', 'Closest last'), region: L('Térségenként', 'By region'), alpha: L('Ábécérend', 'Alphabetical'), size: L('Méret szerint', 'By size') })[o];
/** „megnyitva: 48 / 106 körzet” */
export const openedText = (opened: number, all: number, regional = false): string => `${L('megnyitva', 'opened')}: ${num(opened)} / ${num(all)} ${regional ? L('térség', 'regions') : L('körzet', 'constituencies')}`;
export const closedText = (): string => L('még nem nyitottuk meg', 'not opened yet');
/** Miért nincs körzetenkénti megnyitás. */
export const noUnitsText = (r: Reveal['reason']): string => r === 'redrawn'
  ? L('Nincs körzeti adat a mai beosztásban: a körzethatárok a választás óta megváltoztak. Csak az országos eredmény látható.', 'No constituency data on today’s boundaries: they changed after this election. Only the national result is shown.')
  : r === 'mismatch' ? L('A körzeti győztesek nem adják ki a mandátumok megoszlását (nem versengő választás), ezért csak az országos eredmény látható.', 'Constituency winners do not add up to the seat totals (not a competitive election), so only the national result is shown.')
    : L('Nincs körzeti adat ehhez a választáshoz. Csak az országos eredmény látható.', 'No constituency data for this election. Only the national result is shown.');
