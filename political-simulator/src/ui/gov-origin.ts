/** A kormányok eredete és megnevezése a felületen: a kezdőnapon hivatalban lévő, dokumentált kormányfőjű kabinet tény, minden más a szimuláció műve. */
import type { World } from '../world/types.ts';
import { type GovYear, officeDay, pmNames } from '../world/chronicle.ts';
import { fmtDate } from '../core/calendar.ts';
import { getLang, L } from '../i18n/ui.ts';

/* a szabály a világkrónika olvasómodelljében él: a `pm` a kabinet első kormányfője, mert a motor a lezárt kormánynál csak az utolsót őrzi */
export { docGov } from '../world/chronicle.ts';
/** „Magyar Péter → Nemesi Ernő kormánya” */
export const govName = (g: GovYear): string => { const n = pmNames(g); return n ? L(`${n} kormánya`, `${n} government`) : L('név nincs tárolva', 'name not stored'); };
/** Mióta van hivatalban a mostani kormány vagy egy minisztere; ahol a hivatalba lépés napja nincs betöltve, nem áll ott a motor helykitöltő napja. */
export const sinceText = (w: World, since: number): string => { const d = officeDay(w, since), s = d === null ? '' : fmtDate(d, getLang(), true); return s ? L(`${s} óta`, `since ${s}`) : L('már a kezdőnapon is', 'already on the start day'); };
/** A kormány hivatali ideje; a játék kezdő állapotához tartozó kormánynak nincs tárolt kezdete. */
export const govTime = (g: GovYear, date: (d: number) => string): string => {
  const a = g.seed ? L('a kezdőnapon már hivatalban', 'in office on the start day') : date(g.since);
  return g.until === null ? (g.seed ? a : L(`${a} óta`, `since ${a}`)) : `${a} – ${date(g.until)}`;
};
/** Miért nem dokumentált egy kezdőnapi kormány. */
export const SEED_GOV = (): string => L('a játék kezdő állapota, kitalált kormányfő', 'starting state of the game, fictional head of government');
