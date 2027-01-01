/**
 * Kinek milyen alakja lehet. Minden név szerint szereplő 3D-alak ezen az egy ponton jut megjelenéshez (figureLook; a hívó: tv/director.ts, Troupe).
 * Kitalált szereplő a saját magjából kap arcot, hajat, ruhát. Valós személyről a játék nem állít semmit a külsejéről: mindegyikük ugyanaz a
 * semleges, szürke bábu, haj, szakáll, szemüveg és arcvonások nélkül; azt, hogy ki ő, a névtábla mondja meg, a pártját egy kitűző.
 */
import { type Look, makeLook } from './head.ts';

/** Egy alak kérése: `real` valós személyt jelöl; nála a `look` mag nem játszik szerepet. */
export interface Figure { look: number; sex: 0 | 1; age: number; real?: boolean; /** a világ szereplőjének azonosítója */ actor?: string }
export type Region = NonNullable<Parameters<typeof makeLook>[3]>;
/** A semleges alak: minden arcvonás a középértéken. Nem módosítható, mindenkinél ugyanaz az objektum. */
export const PLAIN: Readonly<Look> = Object.freeze({ sex: 0, age: 40, seed: 0, skin: 0.5, hair: 0, style: 3, jaw: 0, len: 0, nose: 0, noseW: 0, brow: 0, cheek: 0, lip: 0, eye: 0, fat: 0, beard: 0, eyeCol: 0, glasses: false, outfit: 4, height: 1.72, plain: true });
/** Az arcgenerátor egyetlen kapuja. */
export const figureLook = (c: Figure, reg: Region): Look => (c.real ? PLAIN : makeLook(c.look, c.sex, Math.round(c.age / 6) * 6, reg));
/** Két azonos kulcsú alak ugyanazt a hálót kapja; a valós személyek csak a kitűző színében különböznek. Ugyanaz az alak egy teremben többször is kellhet, ezért a személy is a kulcs része. */
export const figureKey = (c: Figure & { color?: string }, reg: string): string => (c.real ? `plain|${c.actor ?? ''}|${c.color ?? ''}` : `${c.look}|${c.sex}|${Math.round(c.age / 6)}|${reg}|${c.color ?? ''}`);
/** A semleges alak anyagai. */
export const PLAIN_MAT = { body: '#8f949b', suit: '#3a3f47', shirt: '#b9bdc3', shoes: '#24272c' } as const;
