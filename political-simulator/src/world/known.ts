/** Kézi kiegészítés azokhoz az országokhoz, ahol a World Factbook gépi kivonata nem ad pártmegoszlást.
 *  A `doc: true` sor mandátumai a választás hivatalos eredményei; a többi arány becslés, az állampárt szerepe viszont alkotmányos tény. */
export interface KnownChamber { doc: boolean; src: string; rows: [string, string, number][] }
export const KNOWN: Record<string, KnownChamber> = {
  ZAF: { doc: true, src: 'Electoral Commission of South Africa, 2024. május 29.', rows: [['African National Congress', 'ANC', 159], ['Democratic Alliance', 'DA', 87], ['uMkhonto weSizwe', 'MK', 58], ['Economic Freedom Fighters', 'EFF', 39], ['Inkatha Freedom Party', 'IFP', 17], ['Patriotic Alliance', 'PA', 9], ['Freedom Front Plus', 'VF+', 6], ['ActionSA', 'ActionSA', 6], ['Other', 'Egyéb', 19]] },
  TWN: { doc: true, src: 'Central Election Commission, 2024. január 13.', rows: [['Kuomintang', 'KMT', 52], ['Democratic Progressive Party', 'DPP', 51], ['Taiwan People’s Party', 'TPP', 8], ['Other', 'Egyéb', 2]] },
  CHN: { doc: false, src: 'az állampárt szerepe: a Kínai Népköztársaság alkotmánya, 1. cikk', rows: [['Kínai Kommunista Párt', 'KKP', 72], ['Az egységfront többi pártja és pártonkívüliek', 'Egységfront', 28]] },
  CUB: { doc: false, src: 'az állampárt szerepe: a Kubai Köztársaság alkotmánya, 5. cikk', rows: [['Kubai Kommunista Párt', 'PCC', 95], ['Pártonkívüli képviselők', 'Pártonkívüli', 5]] },
  PRK: { doc: false, src: 'az állampárt szerepe: a KNDK alkotmánya, 11. cikk', rows: [['Koreai Munkapárt', 'KMP', 88], ['A szövetséges pártok', 'Szövetségesek', 12]] },
  ERI: { doc: false, src: 'a World Factbook szerint az egyetlen engedélyezett párt', rows: [['Népi Front a Demokráciáért és Igazságosságért', 'PFDJ', 95], ['Pártonkívüliek', 'Pártonkívüli', 5]] },
};
/** Magyarul megszokott rövid pártnevek a legismertebb országokhoz */
export const HU_SHORT: Record<string, [RegExp, string][]> = {
  USA: [[/Republican/, 'Republikánusok'], [/Democratic/, 'Demokraták']], GBR: [[/^Labour/, 'Munkáspárt'], [/Conservative/, 'Konzervatívok'], [/Liberal Dem/, 'Libdemek']], DEU: [[/Green/, 'Zöldek']], AUT: [[/Greens/, 'Zöldek'], [/NEOS/, 'NEOS']], FRA: [[/New Popular/, 'NFP']], ITA: [[/Brothers/, 'FdI–Lega–FI'], [/^Democratic/, 'PD–AVS']],
  AUS: [[/Labor/, 'Munkáspárt'], [/Liberal/, 'Liberális–Nemzeti']], NZL: [[/^National/, 'Nemzeti Párt'], [/Labour/, 'Munkáspárt'], [/Green/, 'Zöldek']], CAN: [[/^Liberal/, 'Liberálisok'], [/Conservative/, 'Konzervatívok']], NOR: [[/^Labour/, 'Munkáspárt'], [/Progress/, 'Haladáspárt'], [/Conservative/, 'Konzervatívok'], [/Center/, 'Centrumpárt'], [/Socialist/, 'Szocialista Bal'], [/Red/, 'Vörös Párt']],
  DNK: [[/^Social Dem/, 'Szociáldemokraták'], [/Conservative/, 'Konzervatívok']], KOR: [[/^Democratic/, 'Demokrata Párt'], [/Power/, 'Néphatalom'], [/Future/, 'Népi Jövő']], IRL: [[/^Social/, 'Szociáldemokraták'], [/Labour/, 'Munkáspárt']], RUS: [[/United/, 'Egységes Oroszország'], [/Just/, 'Igazságos O.']], UKR: [[/Servant/, 'A Nép Szolgája'], [/Fatherland/, 'Haza'], [/Solidarity/, 'Eur. Szolidaritás'], [/Opposition/, 'Ellenzéki Platform']], POL: [[/Third/, 'Harmadik Út']], CHE: [[/^Centre/, 'Közép']], EST: [[/Reform/, 'Reformpárt'], [/Centre/, 'Centrumpárt'], [/Social/, 'Szociáldemokraták']], FIN: [[/Greens/, 'Zöldek']],
};
