/** A kormányok eredete és megnevezése a felületen: a kezdőnapon hivatalban lévő, dokumentált kormányfőjű kabinet tény, minden más a szimuláció műve. */
import { type GovYear, pmNames } from '../world/chronicle.ts';
import { L } from '../i18n/ui.ts';

/* a szabály a világkrónika olvasómodelljében él: a `pm` a kabinet első kormányfője, mert a motor a lezárt kormánynál csak az utolsót őrzi */
export { docGov } from '../world/chronicle.ts';
/** „Magyar Péter → Nemesi Ernő kormánya” */
export const govName = (g: GovYear): string => { const n = pmNames(g); return n ? L(`${n} kormánya`, `${n} government`) : L('név nincs tárolva', 'name not stored'); };
/** A kormány hivatali ideje; a játék kezdő állapotához tartozó kormánynak nincs tárolt kezdete. */
export const govTime = (g: GovYear, date: (d: number) => string): string => {
  const a = g.seed ? L('a kezdőnapon már hivatalban', 'in office on the start day') : date(g.since);
  return g.until === null ? (g.seed ? a : L(`${a} óta`, `since ${a}`)) : `${a} – ${date(g.until)}`;
};
/** Miért nem dokumentált egy kezdőnapi kormány. */
export const SEED_GOV = (): string => L('a játék kezdő állapota, kitalált kormányfő', 'starting state of the game, fictional head of government');
