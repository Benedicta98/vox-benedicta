/**
 * Az IPU Parline hivatalos választási nyilvántartása (data/world/parline.json; előállítja: tools/data/parline.mjs): országonként az alsóház vagy az egyetlen kamara legutóbbi választása.
 * Kiadó: Inter-Parliamentary Union; licenc: CC BY-NC-SA 4.0 (nem kereskedelmi célra, a forrás megnevezésével, azonos feltételekkel). Nem tartalmazza Koszovót, Tajvant, Palesztinát és a Vatikánt, sem a kormányokat és az államfőket.
 */
import parlineJson from '../../data/world/parline.json' with { type: 'json' };

/** `structure`: a kamarák száma; `from`–`to`: a választás első és utolsó napja; `next`: a következő választás várható napja ('' = nincs megadva); `partial`: a háznak csak egy részét újították meg; `elected`, `members`: a megválasztottak és a választás utáni tagok száma; `seats`: [pártkód, hivatalos angol név, mandátum] */
export interface ParlineRow { code: string; chamber: string; structure: 1 | 2; from: string; to: string; first: string; next: string; status?: string; partial?: 1; atStake: number | null; elected?: number; members?: number; seats: [string, string, number][]; sources: string[] }
export const PARLINE_META = parlineJson.meta;
export const PARLINE = parlineJson.rows as unknown as Record<string, ParlineRow>;
/** a rekord címe a nyilvános programozási felületen (ezt olvasta az előállító eszköz) */
export const parlineUrl = (id: string): string => PARLINE_META.record.replace('<code>', PARLINE[id].code);
/** melyik szerv közölte a számokat, és hol olvastuk; `by`: a közzétevő szerv, ha a nyilvántartáson kívüli forrásból ismert */
export const parlineSource = (id: string, by = ''): string => `${by || PARLINE[id].sources.join(', ') || 'a nyilvántartás nem nevez meg közzétevő szervet'}; az IPU Parline hivatalos nyilvántartása szerint (2027. januári állapot)`;
/** a hivatalos lista mandátumainak összege */
export const parlineSum = (id: string): number => PARLINE[id].seats.reduce((a, x) => a + x[2], 0);
