/**
 * Mi mondható ki egy választási jegyzőkönyvről. A külföldi kezdőállapot jegyzőkönyvében (world/nation.ts) a részvétel helykitöltő állandó, érvényes szavazatszám
 * nincs mellette; húsz országban a mandátumok is becslések, és ezt csak a megjegyzés mondja ki. Tiszta függvények: a felület és a műsorok is innen kérdezhetik.
 */
import type { ElectionRecord } from './types.ts';

/** Igaz, ha a jegyzőkönyv részvételi aránya valódi adat: szimulált eredmény, vagy dokumentált eredmény az érvényes szavazatok számával. */
export const turnoutKnown = (e: Pick<ElectionRecord, 'turnout' | 'simulated' | 'valid'>): boolean => e.turnout > 0 && (e.simulated || e.valid > 0);
/** Igaz, ha a kezdőállapot mandátumai sem dokumentáltak. */
export const estimatedSeats = (e: Pick<ElectionRecord, 'simulated' | 'note'>): boolean => !e.simulated && /becslések, nem dokumentált/.test(e.note ?? '');
/** Az eredmény eredete: szimulált, becsült kiinduló adat vagy dokumentált. */
export const basisOf = (e: Pick<ElectionRecord, 'simulated' | 'note'>): 'sim' | 'est' | 'doc' => (e.simulated ? 'sim' : estimatedSeats(e) ? 'est' : 'doc');
