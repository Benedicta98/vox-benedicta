/**
 * Minden ismert valós személy neve egy halmazban: a mai és a történelmi magyar politikus-adatbázis, a világ vezetői és a hivatalos
 * önkormányzati eredmények polgármesterei. Kitalált szereplő ilyen nevet nem kaphat, így a szimuláció kitalált eseményei
 * (botrány, lemondás, haláleset) névazonosság miatt sem kapcsolódhatnak valós személyhez.
 */
import { realNames } from './db.ts';
import { DOCS } from '../local/data.ts';

let ALL: Set<string> | null = null;
export function knownRealNames(): Set<string> {
  if (ALL) return ALL; const s = new Set<string>(realNames());
  for (const d of DOCS) for (const r of d.rows) if (r?.pm) s.add(String(r.pm[0]).trim());
  s.delete(''); return (ALL = s);
}
