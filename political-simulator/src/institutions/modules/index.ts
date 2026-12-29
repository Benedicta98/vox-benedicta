/** Az országmodulok jegyzéke: az első hullám országai, kézzel rögzített szabályokkal. Magyarország modulja külön fájlban van (hungary.ts). */
import type { CountryModule } from './spec.ts';
import { USA } from './usa.ts';
import { GBR } from './gbr.ts';
import { DEU } from './deu.ts';
import { FRA } from './fra.ts';
import { ITA } from './ita.ts';
import { ESP } from './esp.ts';
import { POL } from './pol.ts';
import { AUT } from './aut.ts';
import { ROU } from './rou.ts';
import { SVK } from './svk.ts';
import { CZE } from './cze.ts';
import { CAN } from './can.ts';
import { JPN } from './jpn.ts';
import { AUS } from './aus.ts';

export const MODULES: Record<string, CountryModule> = { USA, GBR, DEU, FRA, ITA, ESP, POL, AUT, ROU, SVK, CZE, CAN, JPN, AUS };
export const MODULE_IDS = Object.keys(MODULES);
/** egy ország modulja, ha van */
export const moduleOf = (id: string): CountryModule | undefined => MODULES[id];
export type { CountryModule, Cite, Tier } from './spec.ts';
