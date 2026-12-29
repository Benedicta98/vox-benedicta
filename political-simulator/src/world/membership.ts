/**
 * Dokumentált tagságváltozások nemzetközi szervezetekben.
 * A World Factbook egyetlen pillanatfelvétel; ez a tábla a kezdőnaphoz igazítja, hogy egy 2018-as játék ne a mai,
 * egy mai játék ne a régi tagságokkal induljon. Csak a játékmenetre ható szervezetek (EU, NATO, euróövezet) szerepelnek.
 * Forrás: az EU Hivatalos Lapja (kilépési megállapodás, L 29, 2020. 01. 31.), a NATO csatlakozási közleményei, a Tanács euróövezeti határozatai.
 */
import type { Country } from './types.ts';

/** [szervezet, ország, tag ettől a naptól (null: a kezdőnapok előtt óta), tag eddig a napig (null: ma is)] */
export const MEMBERSHIP: [string, string, string | null, string | null][] = [
  ['EU', 'GBR', null, '2020-01-31'],
  ['NATO', 'MNE', '2017-06-05', null], ['NATO', 'MKD', '2020-03-27', null], ['NATO', 'FIN', '2023-04-04', null], ['NATO', 'SWE', '2024-03-07', null],
  ['EMU', 'LTU', '2015-01-01', null], ['EMU', 'HRV', '2023-01-01', null], ['EMU', 'BGR', '2026-01-01', null],
  // Svédország nem vezette be az eurót; a forrás a gazdasági és monetáris unió tagjaként sorolja fel
  ['EMU', 'SWE', '9999-01-01', null],
];
/** A tagságok a megadott napon (ISO-dátum). A táblában nem szereplő tagságok változatlanok. */
export function applyMembership(countries: Record<string, Country>, day: string): void {
  for (const [org, id, from, to] of MEMBERSHIP) { const c = countries[id]; if (!c) continue; const member = (from === null || day >= from) && (to === null || day <= to), has = c.orgs.includes(org); if (member && !has) c.orgs.push(org); else if (!member && has) c.orgs = c.orgs.filter((o) => o !== org); }
}
