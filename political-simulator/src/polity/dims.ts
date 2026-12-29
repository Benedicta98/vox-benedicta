/**
 * Politikai profil és intézményi mutatók: közös fogalmak, címkék, besorolás.
 * A pártprofil 11 dimenziója és az ország 10 intézményi mutatója egyaránt 0…1 közötti szám; a tömbök sorrendje itt rögzített.
 * A rezsimtípus a tíz mutató együtteséből számolt modellbesorolás, nem a kormánypárt ideológiájából következik.
 */
import { clamp } from '../core/dmath.ts';

export const DIMS = ['econ', 'soc', 'auth', 'nat', 'dem', 'law', 'rad', 'pop', 'comp', 'prag', 'amb'] as const;
export type Dim = (typeof DIMS)[number];
export const D = Object.fromEntries(DIMS.map((d, i) => [d, i])) as Record<Dim, number>;
export const ND = DIMS.length;
/** a négy irány-tengely (a térkép tengelyei); a többi hét dimenzió a párt működési jellemzője */
export const AXES: Dim[] = ['econ', 'soc', 'auth', 'nat'];
export const DIM: Record<Dim, { name: string; lo: string; hi: string; axis: boolean; note: string }> = {
  econ: { name: 'Gazdaság', lo: 'baloldali', hi: 'jobboldali', axis: true, note: 'újraelosztás és állami szerepvállalás, illetve piac és alacsony adók' },
  soc: { name: 'Társadalmi értékrend', lo: 'progresszív', hi: 'konzervatív', axis: true, note: 'életmód, család, vallás, egyenlőségi kérdések' },
  auth: { name: 'Szabadság és rend', lo: 'libertárius', hi: 'autoriter', axis: true, note: 'egyéni szabadság, illetve erős állam, rend és tekintély' },
  nat: { name: 'Nemzet és világ', lo: 'internacionalista', hi: 'nacionalista', axis: true, note: 'nemzetközi együttműködés és nyitottság, illetve szuverenitás és nemzeti elsőbbség' },
  dem: { name: 'Demokratikus elkötelezettség', lo: 'gyenge', hi: 'erős', axis: false, note: 'többpárti választás, szólás- és gyülekezési szabadság melletti kiállás' },
  law: { name: 'Jogállami elkötelezettség', lo: 'gyenge', hi: 'erős', axis: false, note: 'a párt elfogadja a hatalmát korlátozó intézményeket, az ellenfél jogait és a kisebbségi jogokat (forrás: a V-Party antipluralizmus-indexének fordítottja)' },
  rad: { name: 'Radikalizmus', lo: 'mérsékelt', hi: 'radikális', axis: false, note: 'szélső álláspontok, éles hangnem, a fennálló rend elutasítása' },
  pop: { name: 'Populizmus', lo: 'alacsony', hi: 'magas', axis: false, note: 'elitellenesség, a „nép” nevében beszélés' },
  comp: { name: 'Kompromisszumkészség', lo: 'alacsony', hi: 'magas', axis: false, note: 'alku és megegyezés más pártokkal' },
  prag: { name: 'Pragmatizmus', lo: 'elvhű', hi: 'gyakorlatias', axis: false, note: 'a program igazítása a helyzethez és a választói igényekhez' },
  amb: { name: 'Kormányzati ambíció', lo: 'alacsony', hi: 'magas', axis: false, note: 'törekvés a kormányzati szerepre, akár engedmények árán' },
};

export const INDS = ['press', 'courts', 'elect', 'parl', 'checks', 'civil', 'opp', 'rights', 'corr', 'auton'] as const;
export type Ind = (typeof INDS)[number];
export const I = Object.fromEntries(INDS.map((d, i) => [d, i])) as Record<Ind, number>;
export const NI = INDS.length;
/** `inv`: a magasabb érték rosszabb (korrupció) */
export const IND: Record<Ind, { name: string; short: string; inv?: boolean; vdem: string; note: string }> = {
  press: { name: 'Sajtószabadság', short: 'Sajtó', vdem: 'v2x_freexp_altinf', note: 'a véleménynyilvánítás szabadsága és a sokszínű tájékozódás lehetősége' },
  courts: { name: 'Bírói függetlenség', short: 'Bíróságok', vdem: 'v2x_jucon', note: 'a bíróságok mennyire képesek korlátozni a végrehajtó hatalmat' },
  elect: { name: 'Választások tisztasága', short: 'Választások', vdem: 'v2xel_frefair', note: 'szabad és tisztességes választás, független választási szervek' },
  parl: { name: 'A parlament tényleges hatalma', short: 'Parlament', vdem: 'v2xlg_legcon', note: 'a törvényhozás mennyire ellenőrzi és korlátozza a kormányt' },
  checks: { name: 'Alkotmányos fékek és ellensúlyok', short: 'Fékek', vdem: 'v2x_liberal', note: 'a hatalom korlátai: jogegyenlőség, bírói és törvényhozási ellenőrzés együtt' },
  civil: { name: 'Civil társadalom', short: 'Civilek', vdem: 'v2xcs_ccsi', note: 'önálló, szabadon működő szervezetek és részvétel' },
  opp: { name: 'Ellenzéki jogok', short: 'Ellenzék', vdem: 'v2x_frassoc_thick', note: 'pártalapítás és ellenzéki működés szabadsága' },
  rights: { name: 'Polgári szabadságjogok', short: 'Szabadságjogok', vdem: 'v2x_civlib', note: 'személyi, politikai és magánszabadságok' },
  corr: { name: 'Korrupció', short: 'Korrupció', inv: true, vdem: 'v2x_corr', note: 'a közhatalom magáncélú felhasználása; a magasabb érték rosszabb' },
  auton: { name: 'Állami intézmények autonómiája', short: 'Intézmények', vdem: 'v2clrspct, v2elembaut', note: 'pártatlan közigazgatás és önálló választási szervek' },
};

export const REGIMES = [
  { id: 'libdem', name: 'liberális demokrácia', short: 'liberális demokrácia', dem: true },
  { id: 'eldem', name: 'választási demokrácia', short: 'választási demokrácia', dem: true },
  { id: 'hybrid', name: 'hibrid rendszer', short: 'hibrid rendszer', dem: false },
  { id: 'compauth', name: 'versengő autoriter rendszer', short: 'versengő autoriter', dem: false },
  { id: 'auth', name: 'autoriter diktatúra', short: 'autoriter diktatúra', dem: false },
  { id: 'total', name: 'totalitárius rendszer', short: 'totalitárius', dem: false },
] as const;
export const FORMS: Record<string, string> = { republic: 'köztársaság', monarchy: 'monarchia', theocracy: 'teokratikus állam' };
export const SYSTEMS: Record<string, string> = { parliamentary: 'parlamentáris', monarchy: 'parlamentáris (alkotmányos monarchia)', presidential: 'elnöki', semipresidential: 'félelnöki', directorial: 'direktoriális', oneparty: 'egypártrendszer', absolute: 'abszolút uralkodói', theocratic: 'teokratikus', transitional: 'átmeneti (ideiglenes vezetés)' };
/** a V-Dem „Regimes of the World” négyfokú besorolása (dokumentált összevetéshez) */
export const ROW_NAMES = ['zárt autokrácia', 'választási autokrácia', 'választási demokrácia', 'liberális demokrácia'];

const avg = (...x: number[]): number => x.reduce((a, b) => a + b, 0) / x.length;
/** Összetett mutatók: E a választási verseny magja, L a hatalom korlátai, dem az összesített demokráciaindex (mind 0…1). */
export function scores(i: number[]): { E: number; L: number; dem: number } {
  const e = avg(i[I.elect], i[I.opp], i[I.press]), E = 0.6 * e + 0.4 * Math.min(i[I.elect], i[I.opp], i[I.press]);
  const L = avg(i[I.courts], i[I.parl], i[I.checks], i[I.auton], i[I.rights]);
  return { E, L, dem: clamp(0.5 * E + 0.32 * L + 0.1 * i[I.civil] + 0.08 * (1 - i[I.corr]), 0, 1) };
}
/**
 * Rezsimtípus a tíz mutatóból (0 = liberális demokrácia … 5 = totalitárius rendszer). Modellbesorolás: a küszöbök a V-Dem saját
 * négyfokú besorolásához illesztettek (a választási demokrácia határa a tisztességes többpárti verseny), a hat fokozat a program felosztása.
 */
export function classify(i: number[], unelected = false): number {
  const { E, L } = scores(i); let r: number;
  if (E >= 0.7 && L >= 0.74 && i[I.checks] >= 0.8 && Math.min(i[I.elect], i[I.press], i[I.courts], i[I.opp], i[I.rights]) >= 0.6) r = 0;
  else if (E >= 0.56 && i[I.elect] >= 0.5 && i[I.opp] >= 0.5) r = 1;
  else if (E >= 0.4 && i[I.elect] >= 0.3) r = 2;
  else if (E >= 0.17 && i[I.opp] >= 0.18 && i[I.elect] >= 0.1) r = 3;
  else if (E < 0.06 && i[I.civil] < 0.07 && i[I.rights] < 0.08 && i[I.press] < 0.06) r = 5;
  else r = 4;
  // ahol a végrehajtó hatalom nem választáson dől el (például uralkodói kormányzás), a parlamenti választás tisztasága önmagában nem tesz demokráciává
  return unelected ? Math.max(r, 3) : r;
}
/** A besorolás tehetetlensége: a váltáshoz a határt tartósan át kell lépni (a hívó számolja a hónapokat). */
export const isDem = (r: number): boolean => r <= 1;

/** Távolság két profil között a négy irány-tengelyen (0 = azonos, 1 ≈ átellenes sarkok). */
export function dist(a: number[], b: number[]): number {
  let s = 0; for (const k of AXES) { const d = a[D[k]] - b[D[k]]; s += (k === 'econ' ? 1.25 : k === 'auth' ? 0.75 : 1) * d * d; } return Math.sqrt(s / 4);
}
/** Mennyire szélső a profil (0 = közép, 1 = sarok). */
export const extreme = (v: number[]): number => clamp(2 * Math.max(Math.abs(v[D.econ] - 0.5), Math.abs(v[D.soc] - 0.5), Math.abs(v[D.nat] - 0.5)), 0, 1);

/**
 * Rövid, semleges leírás a profilból, például „mérsékelt jobbközép” vagy „radikális nemzeti baloldal”.
 * A címke a szimuláció pillanatnyi állapotát írja le; dokumentált pártnál is modellcímke, nem a párt önmeghatározása.
 */
export function label(v: number[]): string {
  const e = v[D.econ], s = v[D.soc], n = v[D.nat], r = v[D.rad], p = v[D.pop], free = v[D.dem] >= 0.45;
  const side = e < 0.3 ? 'baloldal' : e < 0.44 ? 'balközép' : e <= 0.56 ? 'közép' : e <= 0.7 ? 'jobbközép' : 'jobboldal';
  const tags: string[] = [];
  if (v[D.dem] < 0.3) tags.push('tekintélyelvű');
  if (r > 0.62) tags.push('radikális'); else if (r < 0.3 && Math.abs(e - 0.5) < 0.22) tags.push('mérsékelt');
  if (n > 0.68) tags.push('nemzeti'); else if (n < 0.27) tags.push('nyitott');
  if (s > 0.68) tags.push('konzervatív'); else if (s < 0.3 && free) tags.push((side === 'közép' || side === 'jobbközép') && v[D.law] > 0.6 ? 'szabadelvű' : 'progresszív');
  if (p > 0.66) tags.push('populista');
  return [...tags.slice(0, 3), side].join(' ');
}
export const fmtDelta = (x: number): string => `${x >= 0 ? '+' : '−'}${Math.abs(Math.round(x * 100))}`;
