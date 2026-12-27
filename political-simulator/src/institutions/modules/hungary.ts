/**
 * Magyarország országmodulja. Minden tényadat mellett ott a forrása és az érvényességi dátuma.
 * A modul pártsemleges: csak hivatalos eredményt, hatályos szabályt és makroadatot tartalmaz, pártértékelést nem.
 * A játékban szereplő politikusok kitaláltak; valós személy csak a dokumentált tények között fordul elő.
 */
import type { InstitutionSpec, Provenance } from '../../world/types.ts';

export interface Src { id: string; title: string; url: string; date: string }
export const SOURCES: Src[] = [
  { id: 'vjt', title: '2011. évi CCIII. törvény az országgyűlési képviselők választásáról', url: 'https://njt.hu/jogszabaly/2011-203-00-00', date: '2026-01-01' },
  { id: 'vjt24', title: '2024. évi LXXIX. törvény egyes választási tárgyú törvények módosításáról', url: 'https://mkogy.jogtar.hu/jogszabaly?docid=A2400079.TV', date: '2025-01-01' },
  { id: 'at', title: 'Magyarország Alaptörvénye', url: 'https://njt.hu/jogszabaly/2011-4301-02-00', date: '2026-07-20' },
  { id: 'nvb26', title: 'Az NVB megállapítása a 2026. április 12-i választás országos listás eredményéről (sajtóközlés)', url: 'https://infostart.hu/belfold/2026/04/29/valasztas-2026-megallapitotta-az-orszagos-listas-eredmenyt-az-nvb', date: '2026-04-29' },
  { id: 'ipu26', title: 'IPU Parline: Hungary, National Assembly, April 2026', url: 'https://data.ipu.org/parliament/HU/HU-LC01/election/HU-LC01-E20260412', date: '2026-04-12' },
  { id: 'nvb22', title: '1/2022. (IV. 26.) NVB közlemény a 2022. évi választás eredményéről', url: 'https://njt.jog.gov.hu/jogszabaly/2022-1-C0-6H', date: '2022-04-26' },
  { id: 'gyk', title: 'Győzteskompenzáció – a 2022-es töredékszavazatok (NVI-adatok alapján)', url: 'https://hu.wikipedia.org/wiki/Gy%C5%91zteskompenz%C3%A1ci%C3%B3', date: '2022-04-26' },
  { id: 'e18', title: '2018 Hungarian parliamentary election (NVI-adatok alapján)', url: 'https://en.wikipedia.org/wiki/2018_Hungarian_parliamentary_election', date: '2018-04-08' },
  { id: 'ep24', title: '2024 European Parliament election in Hungary (NVI-adatok alapján)', url: 'https://en.wikipedia.org/wiki/2024_European_Parliament_election_in_Hungary', date: '2024-06-09' },
  { id: 'poll26', title: 'Közvélemény-kutatások, 2026. január (Medián, IDEA, Publicus, Závecz összefoglalói)', url: 'https://telex.hu/english/2026/01/14/tisza-party-gains-ground-again-currently-12-percentage-points-ahead-of-fidesz-among-likely-voters', date: '2026-01-27' },
  { id: 'kv27', title: 'A 2027. évi központi költségvetés elfogadása', url: 'https://telex.hu/gazdasag/2026/12/14/2027-koltsegvetes-elfogadas-parlament-modosito-javaslatok', date: '2026-12-14' },
  { id: 'mnb', title: 'Közlemény a Monetáris Tanács 2026. december 15-i üléséről', url: 'https://www.mnb.hu/monetaris-politika/a-monetaris-tanacs/kozlemenyek/2026/kozlemeny-a-monetaris-tanacs-2026-december-15-i-uleserol', date: '2026-12-15' },
  { id: 'infl', title: 'Fogyasztóiár-index, 2026. november (KSH-adat)', url: 'https://allampapirkalkulator.hu/inflacio', date: '2026-11-30' },
  { id: 'ec', title: 'Európai Bizottság, országprognózis: Magyarország', url: 'https://economy-finance.ec.europa.eu/economic-surveillance-eu-member-states/country-pages/hungary/economic-forecast-hungary_en', date: '2026-11-15' },
  { id: 'ado27', title: 'Adóváltozások 2027 (elfogadva 2026. november 24.)', url: 'https://www.ey.com/hu_hu/insights/tax/kiemelt-adovaltozasok', date: '2026-11-30' },
  { id: 'fb', title: 'CIA World Factbook (factbook.json)', url: 'https://github.com/factbook/factbook.json', date: '2026-02-01' },
  { id: 'keh', title: 'Hivatalba lépett az új köztársasági elnök', url: 'https://telex.hu/belfold/2026/08/19/baka-andras-koztarsasagi-elnok-sandor-palota-atvette-hivatalat', date: '2026-08-19' },
  { id: 'korm', title: 'Megalakult a kormány (2026. május 12.)', url: 'https://telex.hu/belfold/2026/05/12/felallt-magyar-peter-vezetesevel-az-uj-kormany', date: '2026-05-12' },
];

export const HU_INST: InstitutionSpec = {
  version: '2026.12', source: 'Alaptörvény; 2011. évi CCIII. tv.; 2012. évi XXXVI. tv.; 2010. évi L. tv.', system: 'parliamentary', federal: false,
  lower: { name: 'Országgyűlés', seats: 199, termMonths: 48, elected: true }, upper: null,
  electoral: { kind: 'hu', formula: 'dhondt', threshold: 0.05, smcSeats: 106, listSeats: 93, winnerCompensation: true },
  head: { title: 'köztársasági elnök', by: 'parliament', termMonths: 60, veto: 'suspensive' }, pmTitle: 'miniszterelnök',
  investiture: 'all', noConfidence: 'constructive', amendment: 'twothirds_all', referendumQuorum: 0.5, localTermMonths: 60,
};

export interface PartySeed { id: string; name: string; short: string; color: string; list: number; seats: number; smc?: number; urban: number; old: number; threshold?: number; founded: number; est?: boolean }
export interface MacroSeed { growth: number; infl: number; rate: number; unemp: number; debt: number; deficit: number; rev: number; gdpUsd: number; status: Provenance; src: string }
export interface Scenario {
  id: string; label: string; en: string; mode: 'real' | 'alt'; start: string; electionDay: string; lastElection: string; govSince: string; presidentUntil: string;
  parties: PartySeed[]; gov: string[]; macro: MacroSeed; postal: Record<string, number>; note: string; localLast: string; valid: number; turnout: number;
}

/** `urban`/`old`: a párt területi eloszlásának meredeksége a városi, illetve idős népesség arányában – csak a modell térbeli kiindulásához. */
export const SCENARIOS: Scenario[] = [
  {
    id: 'hu-2026-12', label: '2027. január – az új ciklus', en: 'January 2027 – the new term', mode: 'real', start: '2027-01-01', electionDay: '2030-04-07', lastElection: '2026-04-12', govSince: '2026-05-12', presidentUntil: '2031-08-19', localLast: '2024-06-09',
    parties: [
      { id: 'TISZA', name: 'Tisztelet és Szabadság Párt', short: 'Tisza', color: '#2f9fb0', list: 53.18, seats: 141, smc: 96, urban: 0.55, old: -0.5, founded: 2020 },
      { id: 'FIDESZ', name: 'Fidesz–KDNP', short: 'Fidesz–KDNP', color: '#f28c28', list: 38.61, seats: 52, smc: 10, urban: -0.75, old: 0.6, threshold: 0.1, founded: 1988 },
      { id: 'MH', name: 'Mi Hazánk Mozgalom', short: 'Mi Hazánk', color: '#6f9140', list: 5.63, seats: 6, urban: -0.35, old: -0.2, founded: 2018 },
      { id: 'DK', name: 'Demokratikus Koalíció', short: 'DK', color: '#4a7fd6', list: 1.1, seats: 0, urban: 0.9, old: 0.9, founded: 2011, est: true },
      { id: 'MKKP', name: 'Magyar Kétfarkú Kutya Párt', short: 'MKKP', color: '#c8527a', list: 0.83, seats: 0, urban: 1.1, old: -1.2, founded: 2014, est: true },
    ], gov: ['TISZA'], valid: 6366700, turnout: 0.7899,
    macro: { growth: 0.018, infl: 0.022, rate: 0.055, unemp: 0.044, debt: 0.775, deficit: 0.049, rev: 0.422, gdpUsd: 262, status: 'documented', src: 'mnb, infl, kv27, ec' },
    postal: { FIDESZ: 282666, TISZA: 46363, MH: 4859, DK: 1176 },
    note: 'A 2026. áprilisi választás hivatalos eredményéből és a 2026. decemberi makroadatokból indul. A DK és az MKKP egymás közti aránya becslés (együttes eredményük dokumentált).',
  },
  {
    id: 'hu-2026-01', label: '2026. január – a választás előtt', en: 'January 2026 – before the election', mode: 'alt', start: '2026-01-05', electionDay: '2026-04-12', lastElection: '2022-04-03', govSince: '2022-05-24', presidentUntil: '2029-03-05', localLast: '2024-06-09',
    parties: [
      { id: 'FIDESZ', name: 'Fidesz–KDNP', short: 'Fidesz–KDNP', color: '#f28c28', list: 39.5, seats: 135, smc: 87, urban: -0.75, old: 0.6, threshold: 0.1, founded: 1988 },
      { id: 'TISZA', name: 'Tisztelet és Szabadság Párt', short: 'Tisza', color: '#2f9fb0', list: 48.5, seats: 0, urban: 0.4, old: -0.5, founded: 2020 },
      { id: 'DK', name: 'DK–MSZP–Párbeszéd', short: 'DK', color: '#4a7fd6', list: 3.0, seats: 31, urban: 0.9, old: 0.9, founded: 2011 },
      { id: 'MH', name: 'Mi Hazánk Mozgalom', short: 'Mi Hazánk', color: '#6f9140', list: 5.0, seats: 6, urban: -0.35, old: -0.2, founded: 2018 },
      { id: 'MOM', name: 'Momentum Mozgalom', short: 'Momentum', color: '#8a63d2', list: 0.4, seats: 10, urban: 1.0, old: -1.0, founded: 2017 },
      { id: 'MKKP', name: 'Magyar Kétfarkú Kutya Párt', short: 'MKKP', color: '#c8527a', list: 2.6, seats: 0, urban: 1.1, old: -1.2, founded: 2014 },
      { id: 'JOBBIK', name: 'Jobbik – Konzervatívok', short: 'Jobbik', color: '#b0a14a', list: 0.5, seats: 10, urban: -0.3, old: 0, founded: 2003 },
      { id: 'EGYEB', name: 'Független és egyéb képviselők', short: 'Egyéb', color: '#8d8f96', list: 0.5, seats: 7, urban: 0.3, old: 0, founded: 2013, est: true },
    ], gov: ['FIDESZ'], valid: 5400000, turnout: 0.70,
    macro: { growth: 0.007, infl: 0.038, rate: 0.065, unemp: 0.045, debt: 0.746, deficit: 0.047, rev: 0.425, gdpUsd: 240, status: 'estimate', src: 'ec, mnb' },
    postal: { FIDESZ: 240000, TISZA: 30000, MH: 8000 },
    note: 'A kiinduló támogatottság öt 2026. januári közvélemény-kutatás kerekített átlaga (biztos pártválasztók), a mandátumok a 2022-ben megválasztott Országgyűlésé. A szimuláció innen elágazik: a valóságban a választást a Tisza Párt nyerte meg.',
  },
  {
    id: 'hu-2022-05', label: '2022. május – infláció és háború árnyékában', en: 'May 2022 – inflation and war', mode: 'alt', start: '2022-05-24', electionDay: '2026-04-12', lastElection: '2022-04-03', govSince: '2022-05-24', presidentUntil: '2027-05-10', localLast: '2019-10-13',
    parties: [
      { id: 'FIDESZ', name: 'Fidesz–KDNP', short: 'Fidesz–KDNP', color: '#f28c28', list: 54.13, seats: 135, smc: 87, urban: -0.75, old: 0.4, threshold: 0.1, founded: 1988 },
      { id: 'DK', name: 'Demokratikus Koalíció', short: 'DK', color: '#4a7fd6', list: 11.5, seats: 15, urban: 0.8, old: 0.9, founded: 2011, est: true },
      { id: 'JOBBIK', name: 'Jobbik', short: 'Jobbik', color: '#b0a14a', list: 6.0, seats: 10, urban: -0.3, old: 0, founded: 2003, est: true },
      { id: 'MSZP', name: 'Magyar Szocialista Párt', short: 'MSZP', color: '#d1495b', list: 6.0, seats: 10, urban: 0.5, old: 1.2, founded: 1989, est: true },
      { id: 'MOM', name: 'Momentum Mozgalom', short: 'Momentum', color: '#8a63d2', list: 6.0, seats: 11, urban: 1.0, old: -1.0, founded: 2017, est: true },
      { id: 'LMP', name: 'LMP–Párbeszéd (Zöldek)', short: 'Zöldek', color: '#3fae7a', list: 4.94, seats: 11, urban: 0.9, old: -0.4, founded: 2009, est: true },
      { id: 'MH', name: 'Mi Hazánk Mozgalom', short: 'Mi Hazánk', color: '#6f9140', list: 5.88, seats: 6, urban: -0.35, old: -0.2, founded: 2018 },
      { id: 'MKKP', name: 'Magyar Kétfarkú Kutya Párt', short: 'MKKP', color: '#c8527a', list: 3.27, seats: 0, urban: 1.1, old: -1.2, founded: 2014 },
      { id: 'NEMZ', name: 'Nemzetiségi képviselő (MNOÖ)', short: 'Nemz.', color: '#8d8f96', list: 0.44, seats: 1, urban: 0, old: 0, founded: 1995 },
    ], gov: ['FIDESZ'], valid: 5648855, turnout: 0.6959,
    macro: { growth: 0.043, infl: 0.107, rate: 0.054, unemp: 0.036, debt: 0.762, deficit: 0.062, rev: 0.416, gdpUsd: 177, status: 'estimate', src: 'fb, ec' },
    postal: { FIDESZ: 250000, DK: 8000 },
    note: 'A közös ellenzéki lista dokumentált 34,44%-át a frakcióméretek alapján osztottuk szét a tagpártok között (becslés).',
  },
  {
    id: 'hu-2018-05', label: '2018. május – stabil növekedés', en: 'May 2018 – steady growth', mode: 'alt', start: '2018-05-18', electionDay: '2022-04-03', lastElection: '2018-04-08', govSince: '2018-05-18', presidentUntil: '2022-05-10', localLast: '2014-10-12',
    parties: [
      { id: 'FIDESZ', name: 'Fidesz–KDNP', short: 'Fidesz–KDNP', color: '#f28c28', list: 49.27, seats: 133, smc: 91, urban: -0.7, old: 0.3, threshold: 0.1, founded: 1988 },
      { id: 'JOBBIK', name: 'Jobbik Magyarországért Mozgalom', short: 'Jobbik', color: '#b0a14a', list: 19.06, seats: 26, smc: 1, urban: -0.4, old: -0.6, founded: 2003 },
      { id: 'MSZP', name: 'MSZP–Párbeszéd', short: 'MSZP–P', color: '#d1495b', list: 11.91, seats: 20, smc: 8, urban: 0.5, old: 1.1, threshold: 0.1, founded: 1989 },
      { id: 'LMP', name: 'Lehet Más a Politika', short: 'LMP', color: '#3fae7a', list: 7.06, seats: 8, smc: 1, urban: 0.7, old: -0.4, founded: 2009 },
      { id: 'DK', name: 'Demokratikus Koalíció', short: 'DK', color: '#4a7fd6', list: 5.38, seats: 9, smc: 3, urban: 0.7, old: 0.9, founded: 2011 },
      { id: 'MOM', name: 'Momentum Mozgalom', short: 'Momentum', color: '#8a63d2', list: 3.06, seats: 0, urban: 1.0, old: -1.0, founded: 2017 },
      { id: 'MKKP', name: 'Magyar Kétfarkú Kutya Párt', short: 'MKKP', color: '#c8527a', list: 1.73, seats: 0, urban: 1.1, old: -1.2, founded: 2014 },
      { id: 'EGYEB', name: 'Együtt, független és nemzetiségi képviselők', short: 'Egyéb', color: '#8d8f96', list: 0.9, seats: 3, smc: 2, urban: 0.5, old: 0, founded: 2013, est: true },
    ], gov: ['FIDESZ'], valid: 5732283, turnout: 0.7022,
    macro: { growth: 0.052, infl: 0.024, rate: 0.009, unemp: 0.037, debt: 0.70, deficit: 0.021, rev: 0.44, gdpUsd: 160, status: 'estimate', src: 'e18' },
    postal: { FIDESZ: 216000, JOBBIK: 4900 },
    note: 'A 2018-as listás eredményből indul; a makroadatok kerekített becslések.',
  },
];

/** Vármegyék: a körzetszám dokumentált (Vjt. 2. melléklet), a gazdasági és munkaerőpiaci index becslés. */
export const HU_REGIONS: { id: string; name: string; seat: string; gdpIdx: number; unemp: number; urban: number; old: number; settle: number }[] = [
  { id: 'HU-BU', name: 'Budapest', seat: 'Budapest', gdpIdx: 2.05, unemp: 0.6, urban: 1, old: 0.2, settle: 1 },
  { id: 'HU-PE', name: 'Pest vármegye', seat: 'Budapest', gdpIdx: 0.80, unemp: 0.7, urban: 0.68, old: 0.175, settle: 187 },
  { id: 'HU-FE', name: 'Fejér vármegye', seat: 'Székesfehérvár', gdpIdx: 0.95, unemp: 0.8, urban: 0.57, old: 0.2, settle: 108 },
  { id: 'HU-KE', name: 'Komárom-Esztergom vármegye', seat: 'Tatabánya', gdpIdx: 0.97, unemp: 0.6, urban: 0.65, old: 0.195, settle: 76 },
  { id: 'HU-VE', name: 'Veszprém vármegye', seat: 'Veszprém', gdpIdx: 0.74, unemp: 0.8, urban: 0.61, old: 0.215, settle: 217 },
  { id: 'HU-GS', name: 'Győr-Moson-Sopron vármegye', seat: 'Győr', gdpIdx: 1.07, unemp: 0.5, urban: 0.60, old: 0.19, settle: 183 },
  { id: 'HU-VA', name: 'Vas vármegye', seat: 'Szombathely', gdpIdx: 0.82, unemp: 0.7, urban: 0.60, old: 0.215, settle: 216 },
  { id: 'HU-ZA', name: 'Zala vármegye', seat: 'Zalaegerszeg', gdpIdx: 0.68, unemp: 0.9, urban: 0.57, old: 0.23, settle: 258 },
  { id: 'HU-BA', name: 'Baranya vármegye', seat: 'Pécs', gdpIdx: 0.65, unemp: 1.8, urban: 0.66, old: 0.215, settle: 301 },
  { id: 'HU-SO', name: 'Somogy vármegye', seat: 'Kaposvár', gdpIdx: 0.62, unemp: 1.6, urban: 0.51, old: 0.22, settle: 246 },
  { id: 'HU-TO', name: 'Tolna vármegye', seat: 'Szekszárd', gdpIdx: 0.71, unemp: 1.2, urban: 0.56, old: 0.215, settle: 109 },
  { id: 'HU-BZ', name: 'Borsod-Abaúj-Zemplén vármegye', seat: 'Miskolc', gdpIdx: 0.68, unemp: 1.7, urban: 0.58, old: 0.2, settle: 358 },
  { id: 'HU-HE', name: 'Heves vármegye', seat: 'Eger', gdpIdx: 0.70, unemp: 1.1, urban: 0.47, old: 0.21, settle: 121 },
  { id: 'HU-NO', name: 'Nógrád vármegye', seat: 'Salgótarján', gdpIdx: 0.44, unemp: 2.2, urban: 0.41, old: 0.215, settle: 131 },
  { id: 'HU-HB', name: 'Hajdú-Bihar vármegye', seat: 'Debrecen', gdpIdx: 0.76, unemp: 1.5, urban: 0.80, old: 0.19, settle: 82 },
  { id: 'HU-JN', name: 'Jász-Nagykun-Szolnok vármegye', seat: 'Szolnok', gdpIdx: 0.62, unemp: 1.3, urban: 0.73, old: 0.21, settle: 78 },
  { id: 'HU-SZ', name: 'Szabolcs-Szatmár-Bereg vármegye', seat: 'Nyíregyháza', gdpIdx: 0.56, unemp: 2.3, urban: 0.54, old: 0.18, settle: 229 },
  { id: 'HU-BK', name: 'Bács-Kiskun vármegye', seat: 'Kecskemét', gdpIdx: 0.80, unemp: 1.0, urban: 0.68, old: 0.205, settle: 119 },
  { id: 'HU-BE', name: 'Békés vármegye', seat: 'Békéscsaba', gdpIdx: 0.58, unemp: 1.2, urban: 0.72, old: 0.235, settle: 75 },
  { id: 'HU-CS', name: 'Csongrád-Csanád vármegye', seat: 'Szeged', gdpIdx: 0.77, unemp: 0.9, urban: 0.75, old: 0.21, settle: 60 },
];

/** Dokumentált előzmények: ezek nem a szimuláció eseményei. */
export const HU_FACTS: { date: string; title: string; src: string }[] = [
  { date: '2011-04-25', title: 'Kihirdették Magyarország Alaptörvényét; 2012. január 1-jén lépett hatályba.', src: 'at' },
  { date: '2011-12-23', title: 'Az Országgyűlés elfogadta a 199 fős parlamentet és a 106 + 93 mandátumos választási rendszert.', src: 'vjt' },
  { date: '2018-04-08', title: 'Országgyűlési választás: Fidesz–KDNP 133, Jobbik 26, MSZP–Párbeszéd 20 mandátum.', src: 'e18' },
  { date: '2022-04-03', title: 'Országgyűlési választás: Fidesz–KDNP 135, közös ellenzéki lista 57, Mi Hazánk 6, német nemzetiségi lista 1 mandátum.', src: 'nvb22' },
  { date: '2024-06-09', title: 'Európai parlamenti és önkormányzati választás.', src: 'ep24' },
  { date: '2024-12-17', title: 'Módosult a választókerületi beosztás: Budapest 16, Pest vármegye 14 egyéni körzet.', src: 'vjt24' },
  { date: '2026-04-12', title: 'Országgyűlési választás: Tisza Párt 141, Fidesz–KDNP 52, Mi Hazánk 6 mandátum.', src: 'ipu26' },
  { date: '2026-05-12', title: 'Hivatalba lépett Magyar Péter kormánya.', src: 'korm' },
  { date: '2026-08-19', title: 'Baka András köztársasági elnök hivatalba lépett.', src: 'keh' },
  { date: '2026-12-14', title: 'Az Országgyűlés elfogadta a 2027. évi költségvetést: 47 695 Mrd Ft kiadás, 42 592 Mrd Ft bevétel, 5102 Mrd Ft hiány.', src: 'kv27' },
];
