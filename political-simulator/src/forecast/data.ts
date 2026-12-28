/** A hivatalos választási adatok betöltése és alapösszesítései az elemző üzemmódhoz (forrás: NVI, lásd docs/ELEMZO_UZEMMOD.md). */
import e14 from '../../data/hu/ogy-2014.json' with { type: 'json' };
import e18 from '../../data/hu/ogy-2018.json' with { type: 'json' };
import e22 from '../../data/hu/ogy-2022.json' with { type: 'json' };
import e26 from '../../data/hu/ogy-2026.json' with { type: 'json' };
import type { Election, ListRow } from './types.ts';

export const ELECTIONS: Election[] = [e14, e18, e22, e26] as unknown as Election[];
export const YEARS: number[] = ELECTIONS.map((e) => e.year);
export function electionOf(year: number): Election { const e = ELECTIONS.find((x) => x.year === year); if (!e) throw new Error(`Nincs betöltött adat a(z) ${year}. évi választásról.`); return e; }
export const partyLists = (e: Election): ListRow[] => e.lists.filter((l) => !l.minority);
/** A Magyarországon leadott érvényes pártlistás szavazatok száma. */
export const homeParty = (e: Election): number => partyLists(e).reduce((a, l) => a + l.home, 0);
/** A megadott listák együttes aránya a belföldi pártlistás szavazatokból. */
export const homeShare = (e: Election, ids: string[]): number => partyLists(e).reduce((a, l) => a + (ids.includes(l.id) ? l.home : 0), 0) / homeParty(e);
/** Van-e körzetenkénti listás szavazat (különben a körzeti minta az egyéni jelöltek szavazata). */
export const hasConList = (e: Election): boolean => e.cons.every((c) => !!c.list);
/** A vármegye (főváros) kétbetűs kódja a körzet azonosítójából. */
export const regionOf = (conId: string): string => conId.slice(0, 2);
