/**
 * A kitalált településmodulok olvasója: a választható modulok jegyzéke (felirat, jelvény, tájékoztató, forrásszöveg), a szereposztás fájljai és az egyes adatok eredete.
 *
 * Elkülönítés: ezek a fájlok nem részei a dokumentált adatcsomagnak (`data/usa`). A `data.ts` és a csomagolvasók ezt a fájlt nem importálhatják; a forrásfokozat (`FIC_GRADE`) nem tagja a `Grade` típusnak.
 * Három eredet van: a szereposztásból való (`series`: a sorozat nyomán; `cast`: a modulhoz írt), a modell feltevése (`assumption`), és minden, ami futás közben alakul (szimuláció; ezt nem a fájl tárolja).
 * A fájl zárt oszloplistájú: megjegyzést, leírást nem tartalmaz; az eltérő eredetű cellákat a `prov` sorolja fel, az indok zárt kódlistából való.
 *
 * Betöltéskor beköti a krónika (`ficLog`) valósnév-próbáját is, így aki a szereposztást eléri, annál a próba is működik.
 */
import kestrel from '../../data/fiction/kestrel.json' with { type: 'json' };
import riverdale from '../../data/fiction/riverdale.json' with { type: 'json' };
import { dpow } from '../core/dmath.ts';
import { hashString } from '../core/rng.ts';
import { SECTORS, setNameGuard, type Sector } from './fiction-types.ts';
import { isRealName, realNameIn } from './realkeys.ts';
import { r4 } from './util.ts';

setNameGuard(realNameIn);

/** A modul adatainak forrásfokozata (a dokumentált `o/c/x/t/u/d` fokozatoktól elkülönítve). */
export const FIC_GRADE = 'f';
/** A szomszédos kitalált települések neve után mindig álló jelölés (a csomagban azonos nevű valós települések is lehetnek), és a modul lapjain kívüli listák jelölése a név után. */
export const NEAR_MARK = ' (kitalált)', LIST_MARK = ' (fiktív)';

// ---------------------------------------------------------------- a fájl alakja
/** [kulcs, név, nem, születési év, családkulcs vagy '', 14 vonásjel vagy '', vagyoni sáv 1–5, végzettség 0–4, negyed, lakóhely, munkahely, szülők kulcsai] */
export type ResRow = [string, string, 0 | 1, number, string, string, number, 0 | 1 | 2 | 3 | 4, 0 | 1, string, string, string[]];
/** [kulcs, név, ágazat, [tulajdonos vagy 'x', százalék][], létszám, székhely, ha nem a település] */
export type FirmRow = [string, string, (typeof SECTORS)[number], [string, number][], number, string?];
/**
 * Szereposztás. `place`: '' a település, a csomag egy városának neve, vagy `*` = a befogadó tagállam megyéhez legközelebbi, legalább 100 000 lakosú városa.
 * `job`: `w<n>` cég a fájlból, `x<ágazat>` más munkaadó, `p` közszolgálat, `s0`/`s1` a település iskolája, `s` iskola máshol, `r` nyugdíjas, '' nincs állása.
 * `anc`: névtelen felmenő, csak a rokonsághoz: [kulcs, családkulcs, szüleinek kulcsai].
 */
export interface CastFile {
  v: number; id: string; lang: string;
  town: { n: string; anchor: string; pop: number; off: number; hosts: string[]; quarters: [string, number, number, number][] };   // negyed: név, lakosságarány, jövedelmi szorzó, saját lakásban élők aránya
  fam: [string, string][]; anc: [string, string, string[]?][]; res: ResRow[];
  pair: [string, string, 1 | 2][]; tie: [string, string, number][]; firm: FirmRow[];
  office: Record<string, string>; school: [string, number][]; near: [string, number, number][];
  src?: [string, string, number][]; prov?: [string, string, 's' | 'a', string][];
}
export type FicKind = 'series' | 'cast' | 'assumption';
/** `out`: a szereposztásból kizárt szereplők nevének kivonata (kisbetűs név, core/rng.ts: hashString); sorsolt lakó ilyen nevet nem kaphat, és maguk a nevek így nem kerülnek a fájlba. */
export interface FicDef { out?: readonly number[]; hu: string; badge: string; notice: string; grade: string; own: 'series' | 'cast'; traits: string; get(): CastFile }

const freeze = <X>(o: X): X => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); for (const v of Object.values(o)) freeze(v); } return o; };
/** Választható modulok. A `get` közös, befagyasztott objektumot ad: módosítani nem lehet. */
export const FICTIONS: Readonly<Record<string, FicDef>> = {
  riverdale: {
    hu: 'Riverdale (fiktív település)', badge: 'fiktív – Riverdale', own: 'series', out: [1381463274, 3966208792, 2838706807, 1593594721, 3786014461, 3081799713, 2672614867, 1407094881, 3224217403, 1685509422],
    notice: 'Nem hivatalos rajongói modul. A Riverdale és szereplői a jogtulajdonosok tulajdona; a modul tőlük független, és a sorozat cselekményét nem követi. Minden itteni adat és esemény szimuláció.',
    grade: 'fikció – a Riverdale című sorozat nyomán; nem dokumentált adat', traits: 'jellemrajz a sorozat nyomán (fikció)',
    get: () => freeze(riverdale as unknown as CastFile),
  },
  kestrel: {
    hu: 'Kestrel Ford (fiktív település)', badge: 'fiktív – Kestrel Ford', own: 'cast',
    notice: 'Kitalált település, kitalált szereplőkkel. Minden itteni adat és esemény szimuláció; a megyei, tagállami és országos kiinduló adatok forrása ettől elkülönítve látható. Valós személlyel vagy hellyel való névegyezés a véletlen műve.',
    grade: 'fikció – kitalált település; nem dokumentált adat', traits: 'kitalált jellemrajz',
    get: () => freeze(kestrel as unknown as CastFile),
  },
};
/** A modul leírása; ismeretlen azonosítóra hibát dob. */
export function ficOf(id: string): FicDef { if (!Object.hasOwn(FICTIONS, id)) throw new Error('ismeretlen kitalált település: ' + id); return FICTIONS[id]; }
export const castOf = (id: string): CastFile => ficOf(id).get();
const NAMES = new Map<string, ReadonlySet<string>>();
/** A szereposztás személynevei (sorsolt lakó egyiket sem kaphatja). */
export function castNames(id: string): ReadonlySet<string> { let s = NAMES.get(id); if (!s) NAMES.set(id, (s = new Set(castOf(id).res.map((r) => r[1])))); return s; }

/** Kizárt szereplő neve-e (lásd `FicDef.out`). */
export const barredName = (id: string, n: string): boolean => !!ficOf(id).out?.includes(hashString(n.toLowerCase()));
/** A begépelt szöveg szavai összehasonlításhoz: ékezet és birtokjel nélkül; minden más jel (kötőjel, vessző, pont, `&`) szóhatár. `inner`: a szó belsejében álló nagybetű is új szót kezd („ElsőMásodik”). */
function typedWords(s: string, inner: boolean): string[] {
  const t = s.normalize('NFD').replace(/\p{M}+/gu, '').replace(/[łŁøØđĐ]/g, (c) => ({ ł: 'l', Ł: 'L', ø: 'o', Ø: 'O', đ: 'd', Đ: 'D' })[c]!).replace(/['’]s(?!\p{L})/gu, '').replace(/['’]/g, ''); return (inner ? t.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2') : t).split(/[^\p{L}]+/u).filter(Boolean);
}
/** Egy névpár legfeljebb ennyi közbeeső szóval is felismerhető (középső név, kezdőbetű, kötőszó). */
const BETWEEN = 2;
/**
 * Személynév egy begépelt névben (cég, lista, új lakó): `real` valós személyé, `out` a szereposztásból kizárt szereplőé, `res` a `who` névsor valamelyik tagjáé; `null`: nincs benne. Két szó számít névnek, mindkét sorrendben (magyarul a
 * vezetéknév áll elöl), írásjeltől, ékezettől, kis- és nagybetűtől függetlenül, közbeeső szavakkal is; az utolsó szó ragjából legfeljebb négy betű elhagyásával. Csak begépelt szöveghez való: a modul saját szövegeit a krónika próbája szűri.
 */
export function typedName(id: string, text: string, who: Iterable<string>): 'real' | 'out' | 'res' | null {
  const R = new Set<string>(), low = (a: string, b: string): string => (a + ' ' + b).toLowerCase(), cap = (a: string): string => a[0].toUpperCase() + a.slice(1).toLowerCase(), cut = (w: string): string[] => [0, 1, 2, 3, 4].filter((k) => !k || w.length - k >= 3).map((k) => w.slice(0, w.length - k));
  for (const n of who) { const w = typedWords(n, false); if (w.length > 1) R.add(low(w[0], w[w.length - 1])); } let hit: 'out' | 'res' | null = null;
  for (const W of [typedWords(text, false), typedWords(text, true)]) for (let i = 0; i < W.length; i++) for (let j = i + 1; j < W.length && j <= i + 1 + BETWEEN; j++) for (const z of cut(W[j])) for (const [a, b] of [[W[i], z], [z, W[i]]]) {
    if (a.length > 1 && b.length > 1 && isRealName(cap(a) + ' ' + cap(b))) return 'real'; if (barredName(id, low(a, b))) hit = 'out'; else if (!hit && R.has(low(a, b))) hit = 'res';
  }
  return hit;
}

// ---------------------------------------------------------------- eredet
/** Az oszlopok eredete: `own` = a szereposztásból (sorozat vagy a modulhoz írt), `a` = feltevés. */
const COLS: Readonly<Record<string, 'own' | 'a'>> = {
  'town.n': 'own', 'town.anchor': 'a', 'town.pop': 'a', 'town.off': 'a', 'town.hosts': 'a', 'quarter.n': 'own', 'quarter.share': 'a', 'quarter.inc': 'a', 'quarter.own': 'a',
  'fam.n': 'own', anc: 'own', 'res.n': 'own', 'res.sx': 'own', 'res.b': 'a', 'res.fam': 'own', 'res.g': 'a', 'res.band': 'a', 'res.edu': 'a', 'res.q': 'a', 'res.place': 'own', 'res.job': 'own', 'res.pa': 'own',
  pair: 'own', tie: 'own', 'tie.v': 'a', 'firm.n': 'own', 'firm.s': 'a', 'firm.own': 'own', 'firm.share': 'a', 'firm.e': 'a', 'firm.fin': 'a', 'firm.place': 'own', office: 'own',
  'school.n': 'own', 'school.share': 'a', 'near.n': 'own', 'near.pop': 'a', 'near.km': 'a',
};
/** Oszlopok, amelyek eredete a modulhoz írt szereposztásnál eltér az általánostól: ott a vonásokat is a szereposztás adja. */
const COLS_CAST: Readonly<Record<string, 'own' | 'a'>> = { 'res.g': 'own' };
/** Az eredet oszlopainak listája (a teszt ezzel ellenőrzi a teljességet). */
export const KIND_COLS: readonly string[] = Object.keys(COLS);
/** Az indokkódok szövege. */
export const PROV_HU: Readonly<Record<string, string>> = {
  c: 'csak a képregényekből ismert', i: 'a nyitó helyzetre következtetett szerep', l: 'későbbi évadból a nyitó helyzetre vetítve', n: 'a nyitó helyzetben nem igazolt', o: 'a tulajdonos nem ismert: külső tulajdonos',
  w: 'a lakóhely nem ismert', u: 'forrással nem igazolt olvasat', d: 'leírás híján a szülőkből sorsolva',
};
const provRow = (id: string, col: string, key?: string): [string, string, 's' | 'a', string] | undefined => (key === undefined ? undefined : castOf(id).prov?.find((p) => p[0] === col && p[1] === key));
/** Egy oszlop, illetve (`key`-jel) egy cella eredete. Ismeretlen oszlopra hibát dob. A `key` a sor kulcsa: személy-, cég- és családkulcs, tisztség (`FC`, `FS` a testület), negyed és szomszéd neve. */
export function kindOf(id: string, col: string, key?: string): FicKind {
  const def = ficOf(id), d = !Object.hasOwn(COLS, col) ? undefined : def.own === 'cast' && Object.hasOwn(COLS_CAST, col) ? COLS_CAST[col] : COLS[col]; if (!d) throw new Error('ismeretlen oszlop: ' + col);
  const p = provRow(id, col, key); return (p ? p[2] === 's' : d === 'own') ? def.own : 'assumption';
}
/** Az eredet magyar szövege a felületre: a fajta, a vonásoknál a számok keletkezése, és a cella indoka, ha van. */
export function provText(id: string, col: string, key?: string): string {
  const def = ficOf(id), k = kindOf(id, col, key), p = provRow(id, col, key);
  const base = col === 'res.g' && def.own === 'series' ? 'modellfeltevés: a sorozat leírásainak számszerű olvasata egy közös táblázat szerint' : k === 'series' ? 'a sorozat nyomán' : k === 'cast' ? 'a modulhoz írt, kitalált adat' : 'modellfeltevés';
  return p?.[3] === 'd' ? 'modellfeltevés: ' + PROV_HU.d : p ? `${base}; ${PROV_HU[p[3]]}` : base;
}
/** Az olyan vonás eredete, amelyet a sorozat leírásai nem mozdítanak el a semleges középértékről. */
export const NEUTRAL_HU = 'modellfeltevés: semleges érték, a sorozat leírásaiból erre nem következik eltérés';
/** A forrásszócikkek: azonosító, cím, változat, a változat címe a hálózaton. Saját szereposztásnál üres. */
export function sourcesOf(id: string): { id: string; title: string; rev: number; url: string }[] {
  return (castOf(id).src ?? []).map(([i, title, rev]) => ({ id: i, title, rev, url: 'https://en.wikipedia.org/w/index.php?oldid=' + rev }));
}

// ---------------------------------------------------------------- nyitó pénzügyek
/** Belépési költség ágazatonként, ezer dollár (modellfeltevés; D 6.4, a cégmodell ugyanezt használja). */
export const ENTRY_COST: readonly number[] = [300, 120, 60, 70, 50, 250];
/** Nyitó vagyon a vagyoni sáv szerint, ezer dollár (modellfeltevés); a 0. elem kitöltő. 18 év alatt 0. */
export const BAND_WEALTH: readonly number[] = [0, 5, 40, 150, 600, 2500];
/** Külső tulajdonos sávja (modellfeltevés). */
export const OUT_BAND = 3;
/** Cég nyitó tőkéje, adóssága (ezer dollár) és minősége: csak az ágazattól, a létszámtól és a legnagyobb tulajdonos vagyoni sávjától függ (modellfeltevés). */
export function openingFirm(s: Sector, staff: number, band: number): { k: number; d: number; z: number } {
  const k = ENTRY_COST[s] * dpow(staff / 8, 0.7) * (0.8 + 0.1 * band); return { k: r4(k), d: r4(0.4 * k), z: 0.5 };
}
/** Az ágazat sorszáma a fájl ágazatnevéből. */
export function sectorOf(n: string): Sector { const i = (SECTORS as readonly string[]).indexOf(n); if (i < 0) throw new Error('ismeretlen ágazat: ' + n); return i as Sector; }
