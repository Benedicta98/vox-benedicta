/** A kormányok eredete: a kezdőnapon hivatalban lévő, dokumentált kormányfőjű kabinet tény, minden más a szimuláció műve. */
import { HU } from '../people/db.ts';
import { HISTORIC } from '../people/seed.ts';
import type { World } from '../world/types.ts';

/** Igaz, ha a kormány a játszma első kabinetje, már a kezdőnapon működött, és a kormányfő személye a forrásolt adatbázisban szerepel. */
export function docGov(w: Pick<World, 'focus' | 'scenario' | 'start'>, no: number, pm: string | undefined, since: number): boolean {
  if (no !== 1 || !pm || since > w.start || w.focus !== 'HUN') return false;
  return (HISTORIC[w.scenario]?.people ?? HU.people).some((p) => p.n === pm);
}
