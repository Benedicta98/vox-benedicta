/** A pártprofil dimenzióinak neve és két végpontja a felület nyelvén. A magyar szöveg a motoré (polity/dims.ts: DIM), az angol csak itt áll. */
import { L } from '../i18n/ui.ts';
import { DIM, type Dim } from '../polity/dims.ts';

const EN: Record<Dim, [name: string, lo: string, hi: string]> = {
  econ: ['Economy', 'left', 'right'], soc: ['Social values', 'progressive', 'conservative'], auth: ['Freedom and order', 'libertarian', 'authoritarian'], nat: ['Nation and world', 'internationalist', 'nationalist'],
  dem: ['Commitment to democracy', 'weak', 'strong'], law: ['Commitment to rule of law', 'weak', 'strong'], rad: ['Radicalism', 'moderate', 'radical'], pop: ['Populism', 'low', 'high'],
  comp: ['Readiness to compromise', 'low', 'high'], prag: ['Pragmatism', 'principled', 'pragmatic'], amb: ['Ambition to govern', 'low', 'high'],
};
export const dimName = (k: Dim): string => L(DIM[k].name, EN[k][0]);
/** a tengely 0-s (`up` hamis) vagy 100-as végének neve */
export const dimEnd = (k: Dim, up: boolean): string => L(up ? DIM[k].hi : DIM[k].lo, EN[k][up ? 2 : 1]);
