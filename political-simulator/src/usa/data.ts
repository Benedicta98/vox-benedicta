/**
 * Az amerikai adatcsomag egyetlen olvasófelülete: a motor és a felület csak innen olvas (`src/usa/data.ts`), a `pack-*.ts` modulokat közvetlenül nem kell elérnie.
 *
 * Két részből áll:
 *  1. a tizennégy csomagmodul minden függvénye és típusa a saját nevén (`export *`): földrajz, egységek, pártállás, szövetségi és tagállami személyek, szabályok, választástörténet,
 *     települések, gazdaság, nevek, valamint a történelmi kezdőnapok (`histStarts`): régi körzetbeosztások (`histPlan`) és a kezdőnapi állapot (`histLegComposition`, `histLeaders`, `histCabinet`, `histPending`, népesség; költségvetés és bizottságok: `histFiscal`, `histCommitteeLeaders`; tagállami tisztségviselők és polgármesterek: `histOfficers`, `histMayors`). Ezek dokumentációja a modulokban áll. Kivétel a `realNames`: innen a teljes csomag valós neveit adja (nem csak a tagállami személytárét);
 *  2. az itt írt egységes felület: gerinc és keresők, laponkénti becslések, személyek közös sorszáma és állandó kulcsa, pártkódok, forrásminőség, függő változások.
 *
 * Alapszabályok:
 *  - Az indexek mindenhol a közös sorrend indexei: tagállam 0…55 (FIPS-sorrend; a területek 51–55), megye 0…3234, kongresszusi körzet 0…434 (435 + k a k. küldötti hely),
 *    tagállami felsőházi (`su`) és alsóházi (`sl`) körzet, lap (`face`) 0…14440. `NONE` (65535) = nincs ilyen egység.
 *  - A napok napsorszámok (1970-01-01 = 0), ahogy a `core/calendar.ts` számolja.
 *  - `NaN`, `null`, −1 vagy üres szöveg = nincs dokumentált adat; ezt a felület így is mutatja, a motor nem pótolhatja tényként.
 *  - Betöltéskor semmi nem számolódik: minden oszlop az első használatkor bomlik ki, és megmarad. A visszaadott tömbök közösek, nem módosíthatók.
 *  - A csomag állapotnapja 2026-12-30 (`asOfIso`), a hivatalban lévők a 2026-12-31-i állapotot mutatják; a motor alapértelmezett kezdőnapja 2027-01-01 (`START_DAY_ISO`).
 *    Ami az állapotnap után történik, az nem dokumentált tény, hanem dokumentált választási eredményből következő előrejelzés (`pendingTransitions`).
 *
 * Forrásminőség (egy betű, `Grade`): `o` hivatalos elsődleges forrás; `c` gondozott vagy tudományos gyűjtemény; `x` külső tudományos becslés (Voteview-pontszámok);
 * `t` harmadlagos forrás (Wikipédia, Wikidata, Open States, sajtóból gyűjtött eredmény); `u` nem igazolt; `d` az adatépítő vagy ez a modul számítása, becslése.
 * Több forrásból való oszlop a leggyengébb forrása betűjét kapja. Kivétel a szabálycella: ott az első forrás betűje számít, mert az mondja ki az értéket, a további források csak ellenőrzések (`ruleCell(…).src`). A Council of State Governments és a National Governors Association kiadványai minden csomagban `c`-t kapnak
 * (a tagállami kormányok szövetségei, nem maguk a hivatalok), bár a csomagok fejléce helyenként hivatalosnak vagy harmadlagosnak írja őket.
 */
import { dayOf, iso, parseDay } from '../core/calendar.ts';
import { dexp, dlog } from '../core/dmath.ts';
import { nameKey } from './namekey.ts';
import { sourceKind } from './pack.ts';
import * as GEO from './pack-geo.ts';
import * as UN from './pack-units.ts';
import * as LN from './pack-lean.ts';
import * as FD from './pack-people-fed.ts';
import * as SP from './pack-people-state.ts';
import * as RU from './pack-rules.ts';
import * as EL from './pack-elections.ts';
import * as PL from './pack-places.ts';
import * as EC from './pack-economy.ts';
import * as NM from './pack-names.ts';
import * as HG from './pack-hist-geo.ts';
import * as HS from './pack-history.ts';
import * as HF from './pack-hist-fed.ts';
import * as HO from './pack-hist-offices.ts';

export * from './pack-geo.ts';
export * from './pack-units.ts';
export * from './pack-lean.ts';
export * from './pack-people-fed.ts';
export * from './pack-people-state.ts';
export * from './pack-rules.ts';
export * from './pack-elections.ts';
/** A két nagy párton kívüli szavazatok aránya tagállamonként (51 egység) és országosan egy elnökválasztáson, az államonkénti hivatalos eredménytáblából (a megyei táblából New York egyéb szavazatai hiányoznak). */
export function presOthers(year: number): { st: number[]; us: number } {
  const st: number[] = []; let o = 0, t = 0; for (let s = 0; s < 51; s++) { const r = EL.presState(year, s)!; o += r.other; t += r.t; st.push(r.other / r.t); } return { st, us: o / t };
}
export * from './pack-places.ts';
export * from './pack-economy.ts';
export * from './pack-names.ts';
export * from './pack-hist-geo.ts';
export * from './pack-history.ts';
export * from './pack-hist-fed.ts';
export * from './pack-hist-offices.ts';

const memo = new Map<string, unknown>();
/** Egyszer számolt érték: az első hívás kiszámolja, a többi a tárolt példányt adja. */
function once<T>(key: string, make: () => T): T { if (memo.has(key)) return memo.get(key) as T; const v = make(); memo.set(key, v); return v; }
const NAN = Number.NaN;

// ================================================================ 1. és 16. Gerinc, keresők, kezdőnap

/** A tagállamok és területek száma: 50 tagállam, Columbia kerület, 5 terület. */
export const NST = 56;
/** A motor alapértelmezett kezdőnapja (nem a csomag állapotnapja). A „jelenlegi” betöltőket adó függvények a 2026-12-31-i állapotot mutatják. */
export const START_DAY_ISO = '2027-01-01';
/** A csomag állapotnapja: eddig dokumentáltak a tények. */
export const asOfIso = '2026-12-30';
/** Az állapotnap és az alapértelmezett kezdőnap napsorszáma; a hivatalban lévők napja (2026-12-31). */
export const AS_OF_DAY = dayOf(2026, 12, 30);
export const HOLDERS_DAY = dayOf(2026, 12, 31);
export const START_DAY = dayOf(2027, 1, 1);
const ELECTION_DAY_2026 = dayOf(2026, 11, 3);

/** A területi egységek fajtái: tagállam, megye, a 120. és a 119. Kongresszus körzete, tagállami felsőházi (Nebraskában az egyetlen) és alsóházi körzet. */
export type UnitKind = 'st' | 'cty' | 'cd' | 'cd119' | 'su' | 'sl';
const LAYER: Record<UnitKind, GEO.GeoLayer> = { st: 'st', cty: 'cty', cd: 'cd120', cd119: 'cd119', su: 'sldu', sl: 'sldl' };
const LEVEL: Record<Exclude<UnitKind, 'cd119'>, UN.UnitLevel> = { st: 'st', cty: 'cty', cd: 'cd', su: 'sldu', sl: 'sldl' };

/** Az egységek száma fajtánként (darab): a `cd` és a `cd119` a 435 szavazati jogú körzet (a hat küldötti hely: `delegateStates`). A többi: lapok, települések szintenként, iskolarendszerek. */
export function counts(): { st: number; cty: number; cd: number; cd119: number; su: number; sl: number; face: number; piece: number; place: number; t1: number; t2: number; t3: number; school: number } {
  return once('counts', () => ({ st: NST, cty: UN.unitCount('cty'), cd: UN.CD_VOTING, cd119: UN.CD_VOTING, su: UN.unitCount('sldu'), sl: UN.unitCount('sldl'), face: GEO.faceCount(), piece: GEO.pieceCount(),
    place: PL.placeCount(), t1: PL.placeTierCount(1), t2: PL.placeTierCount(2), t3: PL.placeTierCount(3), school: PL.schoolCount() }));
}

/** Egy tagállam vagy terület alapadatai. */
export interface StInfo {
  i: number; usps: string; fips: string; en: string;
  /** Magyar név; szerkesztői fordítás (`d`). */
  hu: string;
  kind: 'state' | 'dc' | 'terr';
  /** A tagállammá válás napja (napsorszám; 1970 előtt negatív); 0 = nem tagállam. Egyik tagállam napja sem 0. */
  adm: number;
  /** Főváros; '' = nincs dokumentált adat (Columbia kerület). A négy szigetterületé harmadlagos forrású. */
  cap: string;
  /** Népszámlálási körzet (division) 1…9; 0 = terület. */
  div: number;
  /** Szárazföldi terület, km². */
  area: number;
  /** Népesség a 2020-as népszámlálás szerint, fő. */
  pop20: number;
  /** Népességbecslés július 1-jén, fő, évenként 2020-tól 2026-ig (7 elem); a négy szigetterületen `NaN`. Dokumentált (Census Bureau). */
  pop: number[];
}
/** Az 56 tagállam és terület a közös sorrendben. Dokumentált (hivatalos), a magyar név szerkesztői. */
export function stAll(): readonly StInfo[] {
  return once('st', () => { const area = UN.landKm2('st'), p20 = UN.pop2020('st'), est = UN.stateEstimateYears().map((y) => UN.stateEstimate(y));
    return UN.stateUnits().map((s) => ({ i: s.i, usps: s.usps, fips: s.fips, en: s.name, hu: s.hu, kind: s.kind, adm: s.admitted ? parseDay(s.admitted) : 0, cap: s.capital ?? '', div: s.division, area: area[s.i], pop20: p20[s.i], pop: est.map((c) => c[s.i]) })); });
}
/** Egy tagállam vagy terület alapadatai (0…55). */
export function stInfo(i: number): StInfo { return stAll()[i]; }
/** Tagállam indexe postai rövidítés (`CA`) vagy kétjegyű FIPS-kód (`06`) alapján; −1 = nincs. */
export function stIdx(code: string): number { return UN.stateIndex(code); }
/** Megye indexe az ötjegyű GEOID alapján; −1 = nincs. */
export function ctyIdx(geoid: string): number { return UN.unitRow('cty', geoid); }

/** A megyék oszlopai a közös sorrendben (3 235 sor). */
export interface CountyCols {
  /** Teljes angol név (`Autauga County`) és a név típusszó nélkül. */
  name: string[]; short: string[]; geoid: string[];
  st: Uint8Array;
  /** A típus sorszáma a `countyKinds()` jelmagyarázatban. */
  kind: Float64Array;
  /** Van-e megyei kormányzat 2026-ban: 1 igen, 0 nem, −1 nincs dokumentált adat (Puerto Rico, szigetterületek). */
  gov: Int8Array;
  /** Statisztikai térség (CBSA) kódja; 0 = nincs. */
  cbsa: Float64Array;
  /** Szárazföldi terület, km². */
  area: Float64Array;
  pop20: Float64Array;
  /** Népességbecslés 2025. július 1-jén, fő; a 13 szigetterületi egységnél `NaN`. */
  pop25: Float64Array;
  /** A TIGER belső pontja, fok (dokumentált). San Franciscónál ez az óceánban van: térképhez az `x`, `y` való. */
  lon: Float64Array; lat: Float64Array;
  /** Vászonpont, km: a belső pont vetülete, ha a megye alakzatába esik, különben a legnépesebb rajzolható lap címkepontja (`pt` = 1, számított); `NaN`, ha a megyének nincs alakzata (60030). */
  x: Float64Array; y: Float64Array; pt: Uint8Array;
}
/** A megyék oszlopai. Dokumentált (hivatalos), a jelzett vászonpontok számítottak. */
export function countyCols(): CountyCols {
  return once('cty', () => {
    const n = UN.unitCount('cty'), kinds = UN.countyKinds(), ki = UN.countyKindIndex(), lon = UN.centroidLon('cty'), lat = UN.centroidLat('cty'), st = UN.unitStates('cty'), pop = GEO.facePop20(), nf = GEO.faceCount();
    const x = new Float64Array(n).fill(NAN), y = new Float64Array(n).fill(NAN), pt = new Uint8Array(n);
    for (let c = 0; c < n; c++) {
      const [px, py] = GEO.project(lon[c], lat[c], stInfo(st[c]).fips), own = GEO.unitPieces('cty', c); let best = -1, bp = -1;
      if (Number.isFinite(px) && own.some((p) => GEO.hasShape(p) && GEO.pieceContains(p, px, py))) { x[c] = px; y[c] = py; continue; }
      for (const p of own) if (GEO.hasShape(p)) { const w = p < nf ? pop[p] : 0; if (w > bp) { bp = w; best = p; } }
      pt[c] = 1; if (best >= 0) [x[c], y[c]] = GEO.labelPoint(best);
    }
    return { name: UN.unitNames('cty'), short: UN.countyShortNames(), geoid: UN.unitGeoids('cty'), st, kind: ki, gov: Int8Array.from(ki, (k) => { const g = kinds[k].gov; return g === null ? -1 : g ? 1 : 0; }), cbsa: UN.countyCbsa(), area: UN.landKm2('cty'),
      pop20: UN.pop2020('cty'), pop25: UN.countyPop2025(), lon, lat, x, y, pt };
  });
}

/** Egy körzetréteg oszlopai a közös sorrendben. */
export interface DistrictCols {
  n: number;
  /** Rövid jel: kongresszusi körzetnél `CA-12`, `WY-AL`; tagállami körzetnél `NH-<kód>`. */
  label: string[];
  /** Hivatalos angol név; a 119. Kongresszus körzeteinél a rövid jel (a név nincs a csomagban). */
  name: string[];
  st: Uint8Array;
  /** Körzetazonosító (tagállam FIPS + kód). */
  geoid: string[];
  /** A körzet száma a tagállamon belül: 0 = egyetlen körzet; tagállami körzetnél a sorszám 1-től. */
  no: Int32Array;
  /** Népesség 2020-ban a körzet határaira összegezve, fő; dokumentált tömbökből. */
  pop20: Float64Array;
  /** Helyek száma a körzetben (1 = egymandátumos). A tagállami körzeteknél harmadlagos forrású (Open States), a kongresszusiaknál törvényi szabály szerint 1. */
  mag: Float64Array;
}
/** A körzetek oszlopai: `cd` 435 (120. Kongresszus), `cd119` 435, `su` 1 958, `sl` 4 873 sor. A listás, törzsi és lebegő helyek nem földrajzi körzetek: `extraDistricts()`. */
export function districtCols(kind: 'cd' | 'cd119' | 'su' | 'sl'): DistrictCols {
  return once('dist' + kind, () => {
    if (kind === 'cd' || kind === 'cd119') {
      const n = UN.CD_VOTING, label = UN.cdLabels().slice(0, n), no = Int32Array.from(UN.cdNumbers().subarray(0, n)), geoid = UN.unitGeoids('cd').slice(0, n);
      let pop20: Float64Array;
      if (kind === 'cd') pop20 = UN.pop2020('cd').slice(0, n);
      else { pop20 = new Float64Array(n); const u = GEO.faceUnits('cd119'), p = GEO.facePop20(); for (let f = 0; f < u.length; f++) if (u[f] < n) pop20[u[f]] += p[f]; }
      return { n, label, name: kind === 'cd' ? UN.unitNames('cd').slice(0, n) : label, st: UN.unitStates('cd').slice(0, n), geoid, no, pop20, mag: new Float64Array(n).fill(1) };
    }
    const lv = LEVEL[kind], n = UN.unitCount(lv as 'sldu' | 'sldl'), st = UN.unitStates(lv), code = UN.sldCodes(lv as 'sldu' | 'sldl'), no = new Int32Array(n);
    for (let i = 0; i < n; i++) no[i] = i > 0 && st[i] === st[i - 1] ? no[i - 1] + 1 : 1;
    return { n, label: code.map((c, i) => stInfo(st[i]).usps + '-' + c.replace(/^0+(?=.)/, '')), name: UN.unitNames(lv), st, geoid: UN.unitGeoids(lv), no, pop20: UN.pop2020(lv), mag: SP.districtMagnitudes(kind === 'su' ? 'U' : 'L') };
  });
}
const rangeOf = (lv: UN.UnitLevel, st: number): number[] => { const [a, b] = UN.unitRange(lv, st); return Array.from({ length: b - a }, (_, k) => a + k); };
/** Egy tagállam szavazati jogú kongresszusi körzeteinek indexei sorrendben (a 119. és a 120. Kongresszusban ugyanazok az indexek); területnél és a fővárosnál üres. */
export function cdOfSt(st: number): number[] { return rangeOf('cd', st); }
/** Egy tagállam felsőházi (Nebraskában az egyetlen kamara) körzeteinek indexei sorrendben. */
export function suOfSt(st: number): number[] { return rangeOf('sldu', st); }
/** Egy tagállam alsóházi körzeteinek indexei sorrendben; Nebraskában és a fővárosban üres. */
export function slOfSt(st: number): number[] { return rangeOf('sldl', st); }
/** Egy tagállam megyéinek indexei sorrendben. */
export function ctyOfSt(st: number): number[] { return rangeOf('cty', st); }
/** A hat küldötti hely tagállamindexe a közös sorrendben (DC, AS, GU, MP, PR, VI); a k. hely körzetindexe a térképen 435 + k. */
export function delegateStates(): number[] { return FD.fedDelegates(119).map((s) => s.st); }

// ================================================================ 2. Lapok

/** A laptábla oszlopai (14 441 sor; 65535 = nincs ilyen egység). Dokumentált (hivatalos): egységek, 2020-as népesség (fő), szárazföldi terület (km²). */
export interface FaceCols { n: number; cty: Uint16Array; st: Uint16Array; cd: Uint16Array; cd119: Uint16Array; su: Uint16Array; sl: Uint16Array; pop20: Float64Array; area: Float64Array }
/** A lapok oszlopai: a `cd` és a `cd119` a küldötti területeken 435 + k. A címkepont: `labelPoint(f)`. */
export function faceCols(): FaceCols {
  return once('faces', () => ({ n: GEO.faceCount(), cty: GEO.faceUnits('cty'), st: GEO.faceUnits('st'), cd: GEO.faceUnits('cd120'), cd119: GEO.faceUnits('cd119'), su: GEO.faceUnits('sldu'), sl: GEO.faceUnits('sldl'), pop20: GEO.facePop20(), area: GEO.faceLandKm2() }));
}
/** Egy egység lapjai növekvő sorrendben. A szigetterületi megyéknek nincsenek lapjaik (csak rajzolható darabjuk: `unitPieces`), ott üres. */
export function facesOf(kind: UnitKind, i: number): Int32Array { const p = GEO.unitPieces(LAYER[kind], i), n = GEO.faceCount(); let e = p.length; while (e > 0 && p[e - 1] >= n) e--; return e === p.length ? p : p.subarray(0, e); }
/** A lapok szomszédsági gráfja CSR alakban: az `f` lap szomszédai `nb[off[f]] … nb[off[f + 1] − 1]`, a közös határ hossza `km` (valós km, egyszerűsített vonalon). */
export interface FaceGraph { off: Int32Array; nb: Int32Array; km: Float64Array }
/** A lapok szomszédsága a térkép közös íveiből. Dokumentált határokból számított. Az alakzat nélküli 290 lap egyetlen szomszédja a gazdalapja (0 km); a vízen át nincs él. */
export function faceGraph(): FaceGraph { return once('graph', () => { const a = GEO.adjacency(); return { off: a.start, nb: a.list, km: a.km }; }); }

// ================================================================ 3–5. Választók, pártállás, társadalmi vektorok

const FACE_KINDS = ['sl', 'su', 'cd', 'cty'] as const;
/** Laponként a legkisebb népességű olyan egység, amelynek az adott oszlopa használható; `ok(szint, sor)` dönti el. −1 = nincs. A visszaadott érték: fajta·65536 + sor. */
function smallestUnit(ok: (lv: UN.UnitLevel, row: number) => boolean): Int32Array {
  const F = faceCols(), out = new Int32Array(F.n).fill(-1), pops = FACE_KINDS.map((k) => UN.pop2020(LEVEL[k])), good = FACE_KINDS.map((k) => { const lv = LEVEL[k], m = new Uint8Array(UN.unitCount(lv)); for (let i = 0; i < m.length; i++) m[i] = ok(lv, i) ? 1 : 0; return m; });
  for (let f = 0; f < F.n; f++) { let bp = Infinity; for (let k = 0; k < 4; k++) { const u = F[FACE_KINDS[k]][f]; if (u !== GEO.NONE && good[k][u] && pops[k][u] > 0 && pops[k][u] < bp) { bp = pops[k][u]; out[f] = k * 65536 + u; } } }
  return out;
}
/** Laponként a választókorú állampolgárok becsült száma, fő: a lap 2020-as népessége × a legkisebb dokumentált profilú egység (körzet vagy megye) állampolgár-szavazókorú aránya (ACS 2020–2024). A négy szigetterületnek nincs lapja; `NaN`, ha egyik egységnek sincs dokumentált aránya (a mai adatokban nincs ilyen lap). Becslés (`d`). */
export function faceCvap(): Float64Array {
  return once('fcvap', () => { const cols = FACE_KINDS.map((k) => UN.profileColumn(LEVEL[k], 'cvap')), u = smallestUnit((lv, i) => UN.profileStatus(lv, i) === 'doc' && Number.isFinite(UN.profileColumn(lv, 'cvap')[i]));
    return GEO.facePop20().map((p, f) => (p === 0 ? 0 : u[f] < 0 ? NAN : (p * cols[u[f] >> 16][u[f] & 65535]) / 1000)); });
}
/** Laponként az elnökválasztási részvétel (szavazat / választókorú állampolgár, 0–1): a megyéje értéke (`leanCountyTurnout`), megyén belüli különbség nélkül, legfeljebb 0,98 (öt nagyon kis megyében a választókorú népesség mintavételi hibája 1 fölötti arányt ad). Becslés (`d`). */
export function faceTurnout(year: LN.LeanVoteYear = 2024): Float64Array { return once('ft' + year, () => { const t = LN.leanCountyTurnout(year); return Float64Array.from(faceCols().cty, (c) => (t[c] > 0.98 ? 0.98 : t[c])); }); }

/** A lapok becsült kétpárti pártállása 2024-ben: ln(demokrata / republikánus) logit; `NaN` a területeken. A `leanFaceVotes()` súlyaival összegezve minden megyében pontosan a megyei eredményt adja. Becslés (`d`). */
export function leanFace24(): Float64Array { return LN.leanFaceLogit(); }
/** Egy egységfajta kétpárti demokrata aránya az elnökválasztáson (0–1). `st` és `cty`: a megyei eredményből (állapot megyénként: `leanCountyStatus`); `cd`, `cd119`, `su`, `sl`: becslés (`d`); megyéknél 2000–2012 is lekérhető. `NaN` = nincs adat. */
export function leanShare(kind: UnitKind, year = 2024): Float64Array {
  if (kind === 'cty') return LN.leanCountyShare(year);
  const y = year as LN.LeanVoteYear; if (!LN.LEAN_VOTE_YEARS.includes(y)) throw new RangeError('pártállás csak 2016-ra, 2020-ra és 2024-re van: ' + year);
  return kind === 'st' ? LN.leanStateShare(y) : LN.leanDistrictShare(LAYER[kind] as LN.LeanLayer, y);
}
/** Ugyanaz logitban: ln(p / (1 − p)); pozitív = demokrata többség. */
export function leanLogit(kind: UnitKind, year = 2024): Float64Array { return once('ll' + kind + year, () => leanShare(kind, year).map((p) => (p > 0 && p < 1 ? dlog(p / (1 - p)) : NAN))); }

const zOf = (lv: UN.UnitLevel, i: number): number[] => { const p = UN.profileOf(lv, i); return lv === 'cty' ? LN.leanCountyZ(i, p) : LN.leanZ(p); };
/** A pártállásmodell nyolc társadalmi dimenziójának oszlopai standardizálva (z-érték), a `leanDims()` sorrendjében; az átlag és a szórás: `leanDimScale()`, az együtthatók évenként: `leanCoef(év)`, illeszkedés: `leanFit()`. */
export function xUnit(kind: 'st' | 'cty' | 'cd' | 'su' | 'sl'): Float64Array[] {
  return once('xu' + kind, () => { const lv = LEVEL[kind], n = UN.unitCount(lv), K = LN.leanDims().length, out = Array.from({ length: K }, () => new Float64Array(n)); for (let i = 0; i < n; i++) { const z = zOf(lv, i); for (let k = 0; k < K; k++) out[k][i] = z[k]; } return out; });
}
/** A lapok társadalmi vektora: `xFace()[k]` a k. dimenzió oszlopa (z-érték). A csomagban nincs lapszintű társadalmi adat: a lap a legkisebb népességű, teljes profilú egységének (tagállami vagy kongresszusi körzet, megye) vektorát kapja. `NaN`, ahol nincs ilyen. Becslés (`d`). */
export function xFace(): Float64Array[] {
  return once('xf', () => {
    const X = FACE_KINDS.map((k) => xUnit(k)), kOf = new Map(FACE_KINDS.map((k, j) => [LEVEL[k], j])), u = smallestUnit((lv, i) => X[kOf.get(lv)!].every((c) => Number.isFinite(c[i])));
    return X[0].map((_, k) => Float64Array.from(u, (v) => (v < 0 ? NAN : X[v >> 16][k][v & 65535])));
  });
}

// ================================================================ 6. Profilok

/** Az egység fajtái, amelyekre társadalmi profil van. */
export type ProfileKind = 'st' | 'cty' | 'cd' | 'su' | 'sl' | 'place';
const PLACE_KEY: Partial<Record<UN.ProfileKey, PL.PlaceProfileKey>> = { nhw: 'wh', blk: 'bl', his: 'hi', asn: 'as', ba: 'ba', inc: 'inc', pov: 'pov', a65: 'a65' };
/**
 * Egy profiloszlop természetes egységben: arányok 0–1, `age` év, `inc` dollár, `dens` fő/km². `NaN` = nincs dokumentált adat.
 * `cd`: 441 sor (a küldötti helyekkel). `place`: csak nyolc kulcs, és csak az első `placeProfiledCount()` sor (25 000 fő fölött); a 250 001 dolláros jövedelem „250 000 fölött”-et jelent.
 * Minőség soronként: `gradeAt('units', 'cd.p', sor)`: dokumentált (`o`) vagy átrajzolt körzetnél becslés (`d`).
 */
export function profile(kind: ProfileKind, key: UN.ProfileKey): Float64Array {
  return once('pr' + kind + key, () => {
    const share = key !== 'age' && key !== 'inc' && key !== 'dens', k = share ? 1000 : key === 'age' ? 10 : 1;
    if (kind === 'place') { const pk = PLACE_KEY[key]; return pk ? PL.placeProfile(pk).map((x) => (x < 0 ? NAN : x / k)) : new Float64Array(PL.placeProfiledCount()).fill(NAN); }
    const c = UN.profileColumn(LEVEL[kind], key); return k === 1 ? c : c.map((x) => x / k);
  });
}
/** A profilkulcsok a magyar megnevezéssel és a `profile()` egységével (`arány` = 0–1); `place` igaz, ha településre is van adat. */
export function profileKeys(): { key: UN.ProfileKey; hu: string; unit: string; place: boolean }[] {
  return UN.PROFILE_KEYS.map((key) => ({ key, hu: UN.PROFILE_HU[key].replace(/\s*\([^()]*\)\s*$/, ''), unit: key === 'age' ? 'év' : key === 'inc' ? 'dollár' : key === 'dens' ? 'fő/km²' : 'arány', place: key in PLACE_KEY }));
}

// ================================================================ 17. Források és minőség

/** A forrásminőség betűje (a fejlécben leírt jelentéssel). */
export type Grade = 'o' | 'c' | 'x' | 't' | 'u' | 'd';
/** A betűk magyar magyarázata a felületnek. */
export const GRADE_HU: Record<Grade, string> = { o: 'hivatalos elsődleges forrás', c: 'gondozott vagy tudományos gyűjtemény', x: 'külső tudományos becslés', t: 'harmadlagos forrás', u: 'nem igazolt', d: 'számított vagy becsült érték' };
/** A csomag tizennégy adatfájlja. */
export type PackFile = 'geo' | 'units' | 'lean' | 'people-fed' | 'people-state' | 'rules' | 'elections' | 'places' | 'economy' | 'names' | 'hist-geo' | 'history' | 'hist-fed' | 'hist-offices';
export const PACK_FILES: readonly PackFile[] = ['geo', 'units', 'lean', 'people-fed', 'people-state', 'rules', 'elections', 'places', 'economy', 'names', 'hist-geo', 'history', 'hist-fed', 'hist-offices'];
interface MetaLike { asOf: string; sources: { id: string; pub: string; title: string; url: string; got: string; lic: string; kind: string }[]; status: Record<string, string>; notes: string[] }
/** Egy adatfájl fejléce: állapotnap, források, oszlopstátuszok, megjegyzések. */
export function packMeta(file: PackFile): MetaLike {
  switch (file) {
    case 'geo': return GEO.geoMeta(); case 'units': return UN.unitsMeta(); case 'lean': return LN.leanMeta(); case 'people-fed': return FD.fedMeta() as unknown as MetaLike; case 'people-state': return SP.peopleStateMeta() as unknown as MetaLike;
    case 'rules': return RU.rulesMeta() as unknown as MetaLike; case 'elections': return EL.electionsMeta(); case 'places': return PL.placesMeta(); case 'economy': return EC.economyMeta(); case 'names': return NM.namesMeta();
    case 'hist-geo': return HG.histGeoMeta(); case 'history': return HS.historyMeta(); case 'hist-fed': return HF.histFedMeta(); case 'hist-offices': return HO.histOfficesMeta();
  }
}
/** Egy forrás a források oldalához. */
export interface DataSource {
  /** Teljes azonosító: `fájl:azonosító`. Az azonos kiadvány több fájlból egyetlen sor; a többi azonosítója a `refs` listában. */
  id: string; pub: string; title: string; url: string; got: string; lic: string;
  /** `official`, `academic` vagy `tertiary`, a fejlécben leírt egységes besorolással. */
  kind: 'official' | 'academic' | 'tertiary';
  refs: string[];
}
/** A csomag minden forrása egyesítve: azonos kiadó, cím és hivatkozás egy sor. */
export function sources(): readonly DataSource[] {
  return once('src', () => { const by = new Map<string, DataSource>(); for (const f of PACK_FILES) for (const s of packMeta(f).sources) { const k = s.pub + '\n' + s.title + '\n' + s.url, id = f + ':' + s.id, r = by.get(k); if (r) r.refs.push(id); else by.set(k, { id, pub: s.pub, title: s.title, url: s.url, got: s.got, lic: s.lic, kind: sourceKind(s), refs: [id] }); } return [...by.values()]; });
}
/** Egy forrás a teljes azonosítója (`fájl:azonosító`) alapján. */
export function sourceById(id: string): DataSource | undefined { return once('srcId', () => new Map(sources().flatMap((s) => s.refs.map((r) => [r, s] as const)))).get(id); }

// Oszlop → forrás azoknál a fájloknál, amelyek fejlécében ez csak a leírásban szerepel (tools/data/us/README-*.md). A leghosszabb illeszkedő előtag érvényes.
const SRC_MAP: Partial<Record<PackFile, Record<string, string[]>>> = {
  geo: { '': ['tiger26'], arcs: ['tiger26', 'tiger25cd', 'cb25'], rings: ['tiger26', 'tiger25cd', 'cb25'], 'f.cty': ['pl2020', 'grfc', 'tiger26'], 'f.cd120': ['bef'], 'f.cd119': ['bef', 'tiger25cd'], 'f.sldu': ['bef'], 'f.sldl': ['bef'], 'f.pop20': ['pl2020'], 'f.area': ['pl2020'] },
  units: {
    '': ['tiger26'], 'st.adm': ['gslcg'], 'st.cap': ['gslcg', 'wp-terr'], 'st.div': ['pep26'], 'st.base20': ['pep26'], 'st.est': ['pep26'], 'st.births': ['pep26'], 'st.deaths': ['pep26'], 'st.intl': ['pep26'], 'st.dom': ['pep26'], 'st.pop20': ['c2020', 'ia20'], 'st.urb': ['ua20'], 'st.p': ['acs5', 'ia20'],
    'cty.k': ['tiger26', 'cog26'], 'cty.pop20': ['c2020', 'ia20'], 'cty.pop25': ['pep25'], 'cty.gr': ['pep25'], 'cty.nat': ['pep25'], 'cty.mig': ['pep25'], 'cty.urb': ['ua20'], 'cty.p': ['acs5', 'ia20'],
    'cd.pop20': ['c2020', 'bef', 'ia20'], 'cd.p': ['acs5', 'bef', 'ia20'], 'cd.pe': ['c2020', 'bef'], 'sldu.pop20': ['c2020', 'bef'], 'sldl.pop20': ['c2020', 'bef'], 'sldu.p': ['acs5', 'bef'], 'sldl.p': ['acs5', 'bef'], 'sldu.pe': ['c2020', 'bef', 'rel24'], 'sldl.pe': ['c2020', 'bef', 'rel24'],
  },
  lean: {
    '': ['medsl-county', 'tonmcg', 'acs5', 'blocks'], 'cty.s': ['medsl-county'], 'cty.d16': ['medsl-county'], 'cty.r16': ['medsl-county'], 'cty.o16': ['medsl-county'], 'cty.d20': ['tonmcg'], 'cty.r20': ['tonmcg'], 'cty.o20': ['tonmcg'], 'cty.d24': ['tonmcg'], 'cty.r24': ['tonmcg'], 'cty.o24': ['tonmcg'],
    st: ['medsl-county', 'tonmcg', 'fec'], 'st.div': ['popest'], 'st.nc': ['blocks'], 'cty.nf': ['blocks'], exc: ['medsl-county', 'tonmcg', 'fec', 'medsl-state'], h26: ['wiki-house-2026'], 'h26.env': ['wiki-house-2026', 'tonmcg'], 'tn.b': ['house-returns'], 'tn.nr': ['house-returns'], 'tn.vap': ['cps'], face: ['tonmcg', 'acs5', 'blocks'], model: ['medsl-county', 'tonmcg', 'acs5'],
  },
  'people-state': {
    '': ['wd'], ppl: ['os', 'nga', 'wd', 'wp-gov', 'wp-ib', 'res'], gov: ['nga', 'wd', 'wp-gov'], 'gov.el': ['nga', 'wd', 'res'], 'gov.re': ['nga', 'wd', 'res'], off: ['wp-ltgov', 'wp-ag', 'wp-sos', 'wd'], inc: ['res', 'wd'], ch: ['wp-leg', 'os', 'res'], 'ch.ns': ['os', 'osm'], mag: ['osm', 'tiger'], seat: ['os'],
    xd: ['os', 'osm'], lead: ['wd', 'os'], ct: ['wp-court'], city: ['wp-m50', 'wp-ib', 'wd', 'res'], 'city.g': ['cen'], t50: ['wp-m50', 'res'], cx: ['wp-cex', 'wp-ib', 'wd'],
  },
  rules: { nom: ['wpNom'], fecp: ['fec-pdates'], fecc: ['fec-pdates'], debt: ['omb27'], gaps: ['crsGap'], shut: ['wpShut'], veto: ['senate'], clot: ['senate'], imp: ['senate'], maps: ['wp01'], mapTry: ['wp01'], bm: ['rs26'], succ: ['usc3', 'wpcmp'] },
};
const byPrefix = (m: Record<string, string[] | string>, col: string): string[] | undefined => { let c = col; for (;;) { const v = m[c]; if (Array.isArray(v)) return v; const k = c.lastIndexOf('.'); if (k < 0) break; c = c.slice(0, k); } const v = m['']; return Array.isArray(v) ? v : undefined; };
const split = (table: string, column?: string): [PackFile, string] => { const full = column === undefined || column === '' ? table : table + '.' + column, k = full.indexOf('.'); const f = (k < 0 ? full : full.slice(0, k)) as PackFile; if (!PACK_FILES.includes(f)) throw new RangeError('ismeretlen adatfájl: ' + full); return [f, k < 0 ? '' : full.slice(k + 1)]; };
const electionSrc = (col: string): string[] => { const P = EL.electionsPack() as unknown as Record<string, { src?: string | string[] } & Record<string, { src?: string }>>, [t, u] = col.split('.'), s = t === 'y26' ? P.y26?.[u]?.src : P[t]?.src; return s === undefined ? ['fec', 'clerk', 'medsl', 'legislators'] : [...new Set(Array.isArray(s) ? s : [s])]; };
/**
 * Egy oszlop forrásazonosítói `fájl:azonosító` alakban. `table`: a fájl neve, vagy `fájl.tábla`; `column`: az oszlop (`tábla.oszlop`, illetve `oszlop`) a fejléc státuszkulcsai szerint,
 * például `sourceOf('units', 'cty.pop25')`. `row` megadásával a soronként eltérő forrású oszlopoknál (személyek, pártállás évenként, profilok) a sor forrása.
 */
export function sourceOf(table: string, column?: string, row?: number): string[] {
  const [f, col] = split(table, column); let ids: string[] | undefined;
  if (f === 'rules') { if (col.startsWith('fed.')) ids = RU.fedRuleCell(col.slice(4) as RU.FedRuleKey).src; else if (col.startsWith('st.')) { const k = col.slice(3) as RU.StRuleKey; ids = row === undefined ? [...new Set(Array.from({ length: NST }, (_, s) => RU.stRuleCell(s, k).src).flat())] : RU.stRuleCell(row, k).src; } else ids = byPrefix(SRC_MAP.rules!, col); }
  else if (f === 'elections') ids = electionSrc(col);
  else if (f === 'places') ids = PL.placesSourcesOf(col); else if (f === 'economy') ids = EC.economySourcesOf(col); else if (f === 'names') ids = NM.namesSourcesOf(col);
  else if (f === 'hist-geo') ids = HG.histGeoSourcesOf(col); else if (f === 'history') ids = HS.historySourcesOf(col); else if (f === 'hist-fed') ids = HF.histFedSourcesOf(col); else if (f === 'hist-offices') ids = HO.histOfficesSourcesOf(col);
  else if (f === 'people-fed') {
    if (row !== undefined && (col === 'P' || col.startsWith('P.')) && !col.startsWith('P.d')) { const s = FD.fedPersonSources(row); ids = [col === 'P.b' || col === 'P.x' ? s.birth : s.identity].filter((x) => x); }
    else ids = byPrefix({ ...(FD.fedMeta() as unknown as { src: Record<string, string[] | string> }).src, ...FED_SRC }, col);
  } else if (f === 'units' && row !== undefined && /\.p$/.test(col)) { const s = UN.profileSource(col.slice(0, -2) as UN.UnitLevel, row); ids = s ? [s] : []; }
  else ids = byPrefix(SRC_MAP[f] ?? {}, col);
  return (ids ?? []).map((x) => f + ':' + x);
}
const FED_SRC: Record<string, string[]> = { P: ['leg', 'clerk120', 'wp120', 'wd', 'wpc', 'research', 'wpj', 'scotus', 'sencab'], L: ['clerk', 'senate', 'wp120', 'research'], CC: ['research', 'sencab', 'wpcab'], PEND: ['clerk120', 'research'], hu: [], par: ['leg'], miss: ['leg'], REC: ['research'] };
const RANK: Record<string, number> = { official: 0, academic: 1, tertiary: 2 };
/** Források listájából a leggyengébb fajta betűje; üres lista: `d`. */
function worstOf(ids: readonly string[]): Grade { if (ids.length === 0) return 'd'; let w = 0; for (const id of ids) { const s = sourceById(id); w = Math.max(w, s ? RANK[s.kind] : 2); } return (['o', 'c', 't'] as const)[w]; }
/**
 * Egy oszlop minősége. Becsült és szerkesztői oszlop: `d` (a Voteview-pontszámoké `x`); vegyes oszlop: `d`, mert van benne becsült sor – a soronkénti betűt a `gradeAt` adja;
 * dokumentált oszlop: a leggyengébb forrása szerint. A szabálycellák minősége cellánként eltér: `ruleCell(…).grade`; itt a kulcs leggyengébb cellájáé áll.
 */
export function gradeOf(table: string, column?: string): Grade {
  const [f, col] = split(table, column);
  if (f === 'people-fed' && /^(P\.d[12]|NP(\..*)?)$/.test(col)) return 'x';
  if (f === 'rules' && (col.startsWith('fed.') || col.startsWith('st.'))) { const key = col.slice(col.indexOf('.') + 1); let w: Grade = 'o'; const order = 'octu'; for (let s = col.startsWith('fed.') ? -1 : 0; s < (col.startsWith('fed.') ? 0 : NST); s++) { const g = ruleCell(s, key)?.grade; if (g && order.indexOf(g) > order.indexOf(w)) w = g; } return w; }
  const st = byStatus(f, col); if (st !== 'doc') return 'd';
  return worstOf(sourceOf(f, col));
}
const byStatus = (f: PackFile, col: string): string => { const m = packMeta(f).status; let c = col; for (;;) { if (m[c] !== undefined) return m[c]; const k = c.lastIndexOf('.'); if (k < 0) break; c = c.slice(0, k); } const sub = Object.keys(m).filter((k) => col === '' || k.startsWith(col + '.')).map((k) => m[k]); if (!sub.length) throw new RangeError(`ismeretlen oszlop: ${f}.${col}`); return sub.every((s) => s === sub[0]) ? sub[0] : 'mixed'; };
/** Egy kezdőnap napsorszáma az évéből; más évre hiba. */
const histDayOf = (y: string): number => { const s = HS.histStarts().find((x) => x.iso.startsWith(y)); if (!s) throw new RangeError('nem történelmi kezdőév: ' + y); return s.day; };
/** A történelmi táblák egy sorának minősége; `undefined`, ha az oszlop nem ilyen alakú. */
function histGradeAt(f: PackFile, col: string, row: number): Grade | null | undefined {
  let m: RegExpExecArray | null;
  if (f === 'hist-geo' && (m = /^p\.(d1|d2|f2|x)\.(\d{3})$/.exec(col))) return (HG.histFaceGrade(+m[2], row) || null) as Grade | null;
  if (f === 'hist-geo' && (m = /^p\.pop\.(\d{3})$/.exec(col))) return HG.histDistricts(+m[1])[row].grade as Grade;
  if (f === 'hist-fed' && (m = /^(lead|lead\.from|ratio|mem)\.(\d{4})$/.exec(col))) {
    const day = histDayOf(m[2]); if (m[1] === 'mem') return HF.histCommitteeMembers(day)[row].grade as Grade; if (m[1] === 'ratio') { const r = HF.histCommitteeRatios(day)[row]; return r.kind === 'u' ? null : (r.grade as Grade); }
    const l = HF.histCommitteeLeaders(day)[row]; return m[1] === 'lead' ? (l.status === 'u' ? null : (l.grade as Grade)) : l.since === '' ? null : (l.gradeSince as Grade);
  }
  if (f === 'hist-offices' && (m = /^(off|may)(\.s)?\.(\d{4})$/.exec(col))) { const day = histDayOf(m[3]), c = (m[1] === 'off' ? HO.histOfficerCells(day) : HO.histMayorCells(day))[row]; return m[2] ? (c.since === '' ? null : (c.gradeSince as Grade)) : c.status === 'u' ? null : (c.grade as Grade); }
  if (f !== 'history') return undefined;
  if ((m = /^pop\.cty\.(\d{4})$/.exec(col))) { const g = HS.histCountyPopGrades(+m[1])[row] as Grade; return g === 'u' ? null : g; }
  if ((m = /^leg\.(seats|by|vac|ctl|as)\.(\d{4})$/.exec(col))) {
    const c = HS.histLegComposition(histDayOf(m[2]))[row];
    return (m[1] === 'by' && !Object.keys(c.by).length) || (m[1] === 'vac' && c.vacant < 0) || (m[1] === 'ctl' && c.control === '') ? null : (c.grade as Grade);
  }
  return undefined;
}
/**
 * Egy sor minősége a vegyes állapotú oszlopokban (profilok, megyei eredmények, települési és megyei pénzügyek, kormányzói beiktatási napok, szövetségi költségvetési évek, szabálycellák); más oszlopnál az oszlop betűje. `null` = a sorban nincs adat.
 * A történelmi táblákban az oszlop végén áll a Kongresszus vagy az év: `hist-geo` `p.d1.107` (sor: lap), `p.pop.107` (sor: `histDistricts` sora); `history` `pop.cty.2008` (sor: megye), `leg.by.2009` (sor: a kezdőnap `histLegComposition` sora);
 * `hist-fed` `lead.2009`, `lead.from.2009` (a kezdet), `ratio.2009`, `mem.2009`; `hist-offices` `off.2009`, `may.2009`, és a kezdeté: `off.s.2009`, `may.s.2009` (sor: az azonos nevű lekérdezés sora).
 * A történelmi vezetők, kormánytagok és függő tények minősége magában a sorban van (`grade`).
 */
export function gradeAt(table: string, column: string, row: number): Grade | null {
  const [f, col] = split(table, column), w = (): Grade => worstOf(sourceOf(f, col, row)); let m: RegExpExecArray | null;
  const h = histGradeAt(f, col, row); if (h !== undefined) return h;
  if (f === 'units' && (m = /^(st|cty|cd|sldu|sldl)\.p$/.exec(col))) { const s = UN.profileStatus(m[1] as UN.UnitLevel, row); return s === 'none' ? null : s === 'est' ? 'd' : w(); }
  if (f === 'units' && col === 'st.cap') { const c = UN.stateUnits()[row].capitalSrc; return c === null ? null : c === 'doc' ? 'o' : 't'; }
  if (f === 'lean' && (m = /^cty\.[dros](\d\d)$/.exec(col))) { const y = 2000 + +m[1], s = LN.leanCountyStatus(row, y); return s === 'none' ? null : s === 'est' ? 'd' : worstOf(['lean:' + LN.leanYearSource(y)]); }
  if (f === 'places' && col.startsWith('pl.fin.')) { const q = PL.placeFinanceQuality(row); return q === 0 ? null : q === 2 ? 'd' : w(); }
  if (f === 'places' && (col === 'pl.gx' || col === 'pl.gy')) return PL.placePointEstimated(row) ? 'd' : w();
  if (f === 'places' && /^ca\.(own|exp|emp)$/.test(col)) { const q = col === 'ca.emp' ? PL.countyAreaEmploymentQuality(row) : PL.countyAreaFinanceQuality(row); return q === 0 ? null : q === 2 ? 'd' : w(); }
  if (f === 'economy' && col.startsWith('fed.') && col !== 'fed.est') return EC.fedIsEstimate(EC.fedYears().y0 + row) ? 'd' : w();
  if (f === 'people-state' && col === 'gov.el.s') return SP.governorsElect()[row].dateStatus === 'r' ? 'd' : 't';
  if (f === 'people-state' && col === 'gov.re.s') return SP.governorsReelected()[row].dateStatus === 'r' ? 'd' : 't';
  if (f === 'people-state' && col === 'inc.s') return SP.incomingOfficers()[row].dateStatus === 'r' ? 'd' : 't';
  if (f === 'rules' && col.startsWith('st.')) return ruleCell(row, col.slice(3))?.grade ?? null;
  return gradeOf(f, col);
}

// ================================================================ 15. Pártkódok

/** Egy pártmegjelölés. A nem pártokra (független, pártonkívüli, egyéb) `kind` jelzi, hogy nem szervezetet jelöl. */
export interface PartyCode {
  code: string; en: string; hu: string;
  /** Rövid jel a felületnek. */
  short: string;
  /** Szín (csak a két nagy pártnál; megjelenítési megállapodás). */
  color?: string;
  /** Országosan szervezett mai párt. Saját besorolás. */
  national: boolean;
  /** Csak ebben a tagállamban vagy területen létező párt indexe. */
  only?: number;
  kind: 'party' | 'ind' | 'np' | 'other' | 'hist';
}
/** A csomag minden pártkódja. A névsorok `party` mezői, a választási táblák győztesjelei és az elektori tábla párterei mind ezeket használják. '' = nincs dokumentált párt (nem kód). */
export function partyCodes(): readonly PartyCode[] {
  return once('par', () => {
    const o = (usps: string): number => stIdx(usps), P = (code: string, en: string, hu: string, short: string, national: boolean, kind: PartyCode['kind'] = 'party', x: Partial<PartyCode> = {}): PartyCode => ({ code, en, hu, short, national, kind, ...x });
    return [
      P('D', 'Democratic Party (incl. Minnesota DFL, North Dakota D-NPL)', 'Demokrata Párt', 'D', true, 'party', { color: '#2f6fbf' }), P('R', 'Republican Party', 'Republikánus Párt', 'R', true, 'party', { color: '#c8403a' }),
      P('L', 'Libertarian Party', 'Libertárius Párt', 'L', true), P('G', 'Green Party', 'Zöld Párt', 'Z', true), P('FWD', 'Forward Party', 'Előre Párt (Forward)', 'FWD', true), P('DSA', 'Democratic Socialists of America', 'Amerikai Demokratikus Szocialisták (DSA)', 'DSA', true),
      P('PRG', 'Vermont Progressive Party', 'Vermonti Haladó Párt', 'PRG', false, 'party', { only: o('VT') }), P('AIP', 'Alaskan Independence Party', 'Alaszkai Függetlenségi Párt', 'AIP', false, 'party', { only: o('AK') }), P('IPM', 'Independence Party of Minnesota', 'Minnesotai Függetlenségi Párt', 'IPM', false, 'party', { only: o('MN') }),
      P('PNP', 'Partido Nuevo Progresista', 'Új Progresszív Párt (PNP)', 'PNP', false, 'party', { only: o('PR') }), P('PPD', 'Partido Popular Democrático', 'Népi Demokrata Párt (PPD)', 'PPD', false, 'party', { only: o('PR') }),
      P('PIP', 'Partido Independentista Puertorriqueño', 'Puerto Ricó-i Függetlenségi Párt (PIP)', 'PIP', false, 'party', { only: o('PR') }), P('PD', 'Proyecto Dignidad', 'Méltóság Projekt (PD)', 'PD', false, 'party', { only: o('PR') }),
      P('I', 'Independent', 'független', 'F', false, 'ind'), P('NP', 'Nonpartisan office', 'pártonkívüli tisztség', 'PK', false, 'np'), P('O', 'Other party or independent (election tables)', 'egyéb párt vagy független', 'E', false, 'other'),
      P('F', 'Federalist', 'Föderalista Párt', 'Föd.', false, 'hist'), P('DR', 'Democratic-Republican', 'Demokrata-Republikánus Párt', 'DR', false, 'hist'), P('IDR', 'Independent Democratic-Republican', 'független demokrata-republikánus', 'fDR', false, 'hist'),
      P('NR', 'National Republican', 'Nemzeti Republikánus Párt', 'NR', false, 'hist'), P('W', 'Whig', 'Whig Párt', 'W', false, 'hist'), P('P', "People's Party (Populist)", 'Populista (Nép-) Párt', 'Pop.', false, 'hist'), P('N', 'No party (George Washington)', 'pártonkívüli (George Washington)', '–', false, 'hist'),
    ];
  });
}
/** Egy pártkód leírása; `undefined`, ha nem kód (például '' = nincs dokumentált párt). */
export function partyCode(code: string): PartyCode | undefined { return once('parBy', () => new Map(partyCodes().map((p) => [p.code, p]))).get(code); }
const PARTY_LABEL: Record<string, string> = { independent: 'I', Independent: 'I', IND: 'I', IFM: 'I', 'D/IND': 'I', 'DEM/CFL*': 'O', 'F/IDR': 'F', 'D/P': 'D' };
/** Bármely tábla pártjelölésének közös kódja: a több párt által állított jelölt (fúzió) a fő pártját kapja, a független jelölések mind `I`. Ismeretlen vagy üres jelölésre ''. */
export function partyOfLabel(label: string): string { return partyCode(label) ? label : PARTY_LABEL[label] ?? ''; }
const stPar = (i: number): string => (i < 0 ? '' : SP.stateParties()[i]);

// ================================================================ 14. és 18. Valós személyek közös sorszáma és állandó kulcsa

/** Egy valós személy a közös névsorból: csak név, születési év, nem és azonosító; életrajzi szöveg nincs a csomagban. */
export interface RealPerson {
  gi: number; name: string;
  /** Születési év; 0 = nincs dokumentált adat. */
  born: number;
  /** 0 férfi, 1 nő, −1 = nincs dokumentált (vagy más) adat. */
  sex: 0 | 1 | -1;
  /** Az elsődleges tábla: `fed` szövetségi, `st` tagállami és helyi személytár, `hist` csak egy történelmi kezdőnap tisztségviselője vagy polgármestere (`histOfficePeople`); `row` a sora ott. */
  table: 'fed' | 'st' | 'hist'; row: number;
  /** A személy sora a szövetségi, illetve a tagállami táblában; −1 = nincs. */
  fed: number; st: number;
  bioguide: string; wikidata: string;
  /** Az azonosítás minősége (a név és az azonosító forrása szerint). */
  grade: Grade;
}
/** Feloldatlan lehetséges azonosság: két külön sorszámú bejegyzés azonos névkulccsal, ellentmondó adat nélkül, de bizonyíték nélkül is. Nem jelenti, hogy ugyanaz az ember. */
export interface PossibleDuplicate { a: number; b: number; name: string; why: string }
interface RealIndex { list: RealPerson[]; ofSt: Int32Array; dup: PossibleDuplicate[]; byKey: Map<string, number>; keys: string[]; broken: { key: string; gi: number[] }[]; merged: { gi: number; st: number; by: 'qid' | 'birth' | 'doc' }[] }

/**
 * Dokumentált azonosság, amelyet közös azonosító és születési év híján a két fájl nem tud összekötni. A névkulcs egyezése mellett mindkét tisztségnek egyeznie kell: `st` a tagállami vagy helyi,
 * `fed` a szövetségi tisztség jele (a jel eleje: `H:CA` bármely kaliforniai körzet); `by` a bizonyíték az előkészített vagy nyers forrásokban.
 */
const DOC_SAME: readonly { name: string; st: string; fed: string; by: string }[] = [
  { name: 'Stacey Plaskett', st: 'G:VI', fed: 'D:VI', by: 'Wikipédia: a 2026-os képviselőházi és kormányzói eredmények az addigi küldöttet nevezik meg a kormányzóválasztás győzteseként' },
  { name: 'Doug Burgum', st: 'G:ND', fed: 'C:DOI', by: 'whitehouse.gov kabinetoldal: Észak-Dakota 33. kormányzójává 2016-ban választották' },
  // a National Governors Association kormányzói lapja (nga.org/governor/…) a miniszteri tisztséget is közli
  { name: 'Cecil Andrus', st: 'G:ID', fed: 'C:DOI', by: 'NGA: 1977–1981 belügyminiszter (Department of the Interior)' },
  { name: 'Neil Goldschmidt', st: 'G:OR', fed: 'C:DOT', by: 'NGA: 1979 júliusától közlekedési miniszter' },
  { name: 'Andrew Cuomo', st: 'G:NY', fed: 'C:HUD', by: 'NGA: Clinton elnök lakásügyi miniszternek (HUD) nevezte ki' },
  { name: 'Edward Schafer', st: 'G:ND', fed: 'C:USDA', by: 'NGA: mezőgazdasági miniszter' },
  { name: 'Michael Leavitt', st: 'G:UT', fed: 'C:HHS', by: 'NGA: egészségügyi miniszter (HHS)' },
  { name: 'Tommy Thompson', st: 'G:WI', fed: 'C:HHS', by: 'NGA: egészségügyi miniszter (HHS)' },
  { name: 'Tom Vilsack', st: 'G:IA', fed: 'C:USDA', by: 'NGA: „National Office(s) Served: Cabinet secretary”; a miniszterek névsorában egyetlen ilyen nevű személy van' },
  { name: 'Gary Locke', st: 'G:WA', fed: 'C:DOC', by: 'NGA: 2009. május 1-jén kereskedelmi miniszterként esküt tett' },
  { name: 'Kathleen Sebelius', st: 'G:KS', fed: 'C:HHS', by: 'NGA: 2009 áprilisában egészségügyi miniszter (HHS) lett' },
  { name: 'Janet Napolitano', st: 'G:AZ', fed: 'C:DHS', by: 'NGA: 2009 januárjában belbiztonsági miniszter lett' },
  { name: 'Rick Perry', st: 'G:TX', fed: 'C:DOE', by: 'NGA: „National Office(s) Served: Cabinet secretary”; a miniszterek névsorában egyetlen ilyen nevű személy van' },
  { name: 'Gina Raimondo', st: 'G:RI', fed: 'C:DOC', by: 'NGA: kereskedelmi miniszter lett' },
  // ugyanaz a Wikipédia-szócikk a két forrásban
  { name: 'Joe Baca', st: 'M:0660466', fed: 'H:CA', by: 'a település adatlapja és a congress-legislators ugyanarra a szócikkre (Joe Baca, született 1947) hivatkozik' },
  { name: 'Lindsay James', st: 'L:IA', fed: 'H:IA', by: 'az Open States és a 120. Kongresszus új tagjainak táblája ugyanarra a szócikkre (Lindsay James (politician)) hivatkozik' },
  { name: 'Sarah Trone Garriott', st: 'U:IA', fed: 'H:IA', by: 'az Open States és a 120. Kongresszus új tagjainak táblája ugyanarra a szócikkre (Sarah Trone Garriott) hivatkozik' },
  { name: 'Gabe Firment', st: 'L:LA', fed: 'H:LA', by: 'az Open States és a 120. Kongresszus új tagjainak táblája ugyanarra a szócikkre (Gabe Firment) hivatkozik' },
  { name: 'Blake Miguez', st: 'U:LA', fed: 'H:LA', by: 'az Open States és a 120. Kongresszus új tagjainak táblája ugyanarra a szócikkre (Blake Miguez) hivatkozik' },
];
/** Dokumentáltan két külön ember azonos névkulccsal: [név, a szövetségi vagy első, illetve a másik tisztség jelének eleje]. A források két külön szócikkre hivatkoznak (Robert Garcia: „(California congressman)”, illetve „(California assemblymember)”; William F. Galvin, illetve William C. Galvin). */
const DOC_DIFFERENT: readonly [string, string, string][] = [['Robert Garcia', 'H:CA', 'L:CA'], ['William F. Galvin', 'SO:MA', 'L:MA']];
/** Történelmi kezdőnapok betöltői, akik azonos névkulcsú és tagállamú személytől dokumentáltan különböznek: John D. Cherry és Bill Schuette (Michigan; a törvényhozási tagnak külön szócikke van), Gary Singh (Manteca; 2025. január 21-én Union City polgármestere is ilyen nevű, a két tisztség egyszerre nem viselhető). */
const HIST_DIFFERENT: ReadonlySet<string> = new Set(['Q6228121', 'Q862438', 'xdd6f9c2d']);

/** Egy tagállami vagy helyi személy tisztségei: jel (`G:NJ`, `U:TX-014`, `M:3651000` …), tagállam, dokumentált kezdőnap (0 = nincs). */
interface StOffice { code: string; st: number; day: number; gov: boolean }
function stOffices(): StOffice[][] {
  return once('stOff', () => {
    const out: StOffice[][] = Array.from({ length: SP.statePersonCount() }, () => []), U = (s: number): string => stInfo(s).usps, add = (p: number, code: string, st: number, day: number, gov = false): void => { if (p >= 0) out[p].push({ code, st, day: day > 0 || gov ? day : 0, gov }); };
    for (const t of SP.governorTerms()) add(t.person, 'G:' + U(t.st), t.st, t.start, true);
    for (const t of SP.governorsElect()) if (t.term < 0) add(t.person, 'G:' + U(t.st), t.st, t.start, true);
    for (const o of SP.stateOfficers()) add(o.person, o.kind + 'O:' + U(o.st), o.st, o.startPrecision === 3 ? 0 : o.start);
    for (const o of SP.incomingOfficers()) add(o.person, o.kind + 'O:' + U(o.st), o.st, o.start);
    const xd = SP.extraDistricts(), code = { U: UN.sldCodes('sldu'), L: UN.sldCodes('sldl') };
    for (const c of SP.stateChambers()) for (const s of SP.chamberSeats(c.row)) add(s.person, `${c.kind}:${U(c.st)}-${s.district >= 0 ? code[c.kind][s.district] : xd[s.extra].label}`, c.st, 0);
    for (const c of SP.stateCourts()) add(c.chief, 'CJ:' + U(c.st), c.st, 0);
    for (const c of SP.cityHeads()) { add(c.person, 'M:' + c.geoid, c.st, c.startPrecision === 3 ? 0 : c.start); if (c.incoming) add(c.incoming.person, 'M:' + c.geoid, c.st, c.incoming.start); }
    const cst = UN.unitStates('cty'), cg = UN.unitGeoids('cty'); for (const c of SP.countyHeads()) add(c.person, 'CX:' + cg[c.county], cst[c.county], c.start);
    return out;
  });
}
const fnv = (s: string): string => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, '0'); };
const nk = (name: string): string => nameKey(name) || name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]+/g, ' ').trim();

function realIndex(): RealIndex {
  return once('real', () => {
    const nF = FD.fedPersonCount(), nS = SP.statePersonCount(), offs = stOffices(), list: RealPerson[] = [], ofSt = new Int32Array(nS).fill(-1), merged: RealIndex['merged'] = [], dup: PossibleDuplicate[] = [];
    // a szövetségi személyek tagállamai (kongresszusi ciklusok és megválasztott helyek)
    const fst: Set<number>[] = Array.from({ length: nF }, () => new Set()); for (const t of FD.fedAllTerms()) fst[t.row].add(t.st);
    for (const c of [119, 120] as const) for (const s of [...FD.fedHouse(c), ...FD.fedDelegates(c), ...FD.fedSenate(c)]) if (s.row >= 0) fst[s.row].add(s.st);
    const byQ = new Map<number, number>(), byName = new Map<string, number[]>();
    for (const p of FD.fedPeople()) {
      if (p.wikidata) byQ.set(+p.wikidata.slice(1), p.row); const k = nk(p.name), a = byName.get(k); if (a) a.push(p.row); else byName.set(k, [p.row]);
      list.push({ gi: p.row, name: p.name, born: p.born, sex: p.sex === 2 ? -1 : p.sex, table: 'fed', row: p.row, fed: p.row, st: -1, bioguide: p.bioguide, wikidata: p.wikidata, grade: 'd' });
    }
    // a szövetségi személyek tisztségeinek jelei a tételesen dokumentált azonosságokhoz
    const fcode: Set<string>[] = Array.from({ length: nF }, () => new Set()); for (const s of FD.fedDelegates(119)) if (s.row >= 0) fcode[s.row].add(s.key);
    fst.forEach((S, f) => { for (const s of S) fcode[f].add('H:' + stInfo(s).usps); }); for (const c of [...FD.fedCabinet(), ...FD.fedCabinetHistory().filter((h) => h.result === 1)]) if (c.row >= 0) fcode[c.row].add('C:' + c.post.code);
    const same1 = DOC_SAME.map((d) => ({ ...d, key: nk(d.name) })), diff1 = DOC_DIFFERENT.map(([n, a, b]) => ({ key: nk(n), a, b })), has = (O: readonly StOffice[], code: string): boolean => O.some((o) => o.code === code || o.code.startsWith(code + '-'));
    const stNames = new Map<string, number[]>(), pend: [number, number, string][] = [];
    for (let i = 0; i < nS; i++) {
      const p = SP.statePerson(i), k = nk(p.name), O = offs[i]; let hit = -1, by: 'qid' | 'birth' | 'doc' = 'qid';
      if (p.qid && byQ.has(p.qid)) hit = byQ.get(p.qid)!;
      else for (const f of byName.get(k) ?? []) {
        const F = list[f]; if ((F.wikidata && p.qid) || (F.born && p.born && F.born !== p.born)) continue; // két külön azonosító vagy eltérő születési év: két ember
        const same = O.some((o) => fst[f].has(o.st)), exec = fst[f].size === 0 && O.some((o) => o.gov);
        // azonos név és születési év, és a tisztségek összeférnek: ugyanaz a tagállam, illetve volt kormányzó és országos végrehajtó tisztség
        if (F.born && F.born === p.born && (same || exec)) { hit = f; by = 'birth'; break; }
        if (same1.some((d) => d.key === k && fcode[f].has(d.fed) && has(O, d.st))) { hit = f; by = 'doc'; break; }
        if (diff1.some((d) => d.key === k && fcode[f].has(d.a) && has(O, d.b))) continue;
        if (same || exec) pend.push([f, i, F.born && p.born ? 'azonos név és születési év, eltérő tisztség' : 'azonos név, a születési év az egyik táblából hiányzik']);
      }
      if (hit >= 0 && list[hit].st < 0) { const F = list[hit]; F.st = i; ofSt[i] = hit; if (!F.born) F.born = p.born; if (F.sex < 0 && (p.sex === 0 || p.sex === 1)) F.sex = p.sex; if (!F.wikidata && p.qid) F.wikidata = 'Q' + p.qid; merged.push({ gi: hit, st: i, by }); continue; }
      const gi = list.length; ofSt[i] = gi; list.push({ gi, name: p.name, born: p.born, sex: p.sex === 0 || p.sex === 1 ? p.sex : -1, table: 'st', row: i, fed: -1, st: i, bioguide: '', wikidata: p.qid ? 'Q' + p.qid : '', grade: 't' });
      for (const j of stNames.get(k) ?? []) { const q = SP.statePerson(j); if (!(q.qid && p.qid) && !(q.born && p.born && q.born !== p.born) && offs[j].some((a) => O.some((b) => a.st === b.st)) && !diff1.some((d) => d.key === k && has(offs[j], d.a) && has(O, d.b))) dup.push({ a: ofSt[j], b: gi, name: p.name, why: 'azonos név ugyanabban a tagállamban, a születési év vagy az azonosító hiányzik' }); }
      const a = stNames.get(k); if (a) a.push(i); else stNames.set(k, [i]);
    }
    for (const [f, i, why] of pend) if (ofSt[i] !== f && list[f].st < 0) dup.push({ a: f, b: ofSt[i], name: list[f].name, why });
    for (const p of list) if (p.fed >= 0) { const s = FD.fedPersonSources(p.fed); p.grade = worstOf([s.identity, s.birth].filter((x) => x).map((x) => 'people-fed:' + x)); }
    // a történelmi kezdőnapok saját személyei a két személytár után, így a korábbi sorszámok nem mozdulnak
    const nB = list.length; for (const p of HO.histOfficePeople()) list.push({ gi: nB + p.row, name: p.name, born: 0, sex: -1, table: 'hist', row: p.row, fed: -1, st: -1, bioguide: '', wikidata: p.wikidata, grade: 't' });
    // azonos névkulcs és tagállam a tagállami személytárral, eltérő azonosító nélkül: feloldatlan, összevonás nincs
    for (const p of HO.histOfficePeople()) for (const j of stNames.get(nk(p.name)) ?? []) { const q = SP.statePerson(j); if (!(p.wikidata && q.qid) && !HIST_DIFFERENT.has(p.key) && offs[j].some((o) => o.st === p.st)) dup.push({ a: ofSt[j], b: nB + p.row, name: p.name, why: 'azonos név ugyanabban a tagállamban, egy történelmi kezdőnap betöltőjével; a születési év vagy az azonosító hiányzik' }); }
    dup.sort((x, y) => x.a - y.a || x.b - y.b);
    // állandó kulcsok
    const keys: string[] = [], byKey = new Map<string, number>(), broken: { key: string; gi: number[] }[] = [];
    for (const p of list) {
      let key = p.bioguide || p.wikidata;
      if (!key && p.fed >= 0) key = FD.fedPersonKey(p.fed);
      if (!key && p.table === 'hist') key = HO.histOfficePeople()[p.row].key;
      if (!key) { const o = [...offs[p.st]].sort((a, b) => (a.day === 0 ? 1 : 0) - (b.day === 0 ? 1 : 0) || a.day - b.day || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0))[0]; key = 'x' + fnv(`${nk(p.name)}|${p.born}|${o ? o.code + '@' + o.day : '-@0'}|${o ? stInfo(o.st).usps : 'US'}`); }
      if (byKey.has(key)) { const b = broken.find((x) => x.key === key); if (b) b.gi.push(p.gi); else broken.push({ key, gi: [byKey.get(key)!, p.gi] }); let n = 2; while (byKey.has(key + '-' + n)) n++; key += '-' + n; }
      keys.push(key); byKey.set(key, p.gi);
    }
    return { list, ofSt, dup, byKey, keys, broken, merged };
  });
}
/** A csomag valós személyeinek száma a közös névsorban (az összevont személyek egyszer számítanak). */
export function realCount(): number { return realIndex().list.length; }
/** Egy valós személy a közös sorszáma alapján. A sorszám a csomag újraépítésekor változhat: mentésbe a `realKey` való. */
export function realAt(gi: number): RealPerson { return realIndex().list[gi]; }
/** A tagállami személytár (`statePerson`) sorának közös sorszáma; −1 → −1. A szövetségi személytár sora maga a közös sorszám. */
export function giOfState(row: number): number { return row < 0 ? -1 : realIndex().ofSt[row]; }
/**
 * Egy valós személy állandó, szóköz és `|` nélküli kulcsa (a motor személyazonosítója: `'r' + realKey(gi)`). Sorrend:
 *  1. bioguide-azonosító (`S000033`); 2. Wikidata-azonosító (`Q359442`); 3. `x` + nyolc hexadecimális jegy: a
 *  `<névkulcs>|<születési év vagy 0>|<tisztség jele>@<nap>|<egység>` szöveg 32 bites FNV-1a értéke.
 * A tisztség a legkorábbi ismert kezdőnapú, nap nélkülieknél a jel ábécérendjében első (szövetségi személynél `fedFirstOffice`, egység `US`; tagállaminál a jel `G:` kormányzó,
 * `LO:` `AO:` `SO:` `TO:` `UO:` tisztségviselő, `U:`/`L:` törvényhozási hely körzetkóddal, `CJ:` bírósági elnök, `M:` település GEOID-dal, `CX:` megye GEOID-dal; a nap 0, ha nincs dokumentálva; az egység postai kód).
 * A történelmi kezdőnapok saját személyeinél a tisztség a legkorábbi dokumentált kezdőnapi hivatal (`EO:` a tagállami oktatási vezető), a kulcsot az építő képezi.
 * A kulcs nem függ a sorok sorrendjétől. A 3. eset megváltozhat, ha a forrás névalakja, születési éve vagy a személy tisztsége módosul. Ütközés: `realKeyCollisions()`.
 */
export function realKey(gi: number): string { return realIndex().keys[gi]; }
/** Az állandó kulcshoz tartozó közös sorszám; −1 = nincs ilyen kulcs. */
export function realByKey(key: string): number { return realIndex().byKey.get(key) ?? -1; }
/** Azok a kulcsok, amelyeket több személy is kapott volna; a második és további személy kulcsa `-2`, `-3` … végződést kapott. */
export function realKeyCollisions(): readonly { key: string; gi: number[] }[] { return realIndex().broken; }
/** Az összevont személyek: közös sorszám, a tagállami személytár sora, az összevonás alapja (`qid` közös Wikidata-azonosító, `birth` azonos név, születési év és összeférő tisztségek, `doc` dokumentált azonosság). */
export function realMerged(): readonly { gi: number; st: number; by: 'qid' | 'birth' | 'doc' }[] { return realIndex().merged; }
/** A feloldatlan lehetséges kettőzések (azonos névkulcs, ellentmondó adat és bizonyíték nélkül). A motor két külön személyként kezeli őket. */
export function realUnresolved(): readonly PossibleDuplicate[] { return realIndex().dup; }

/** A csomag minden valós személyneve ismétlődés nélkül: a két személytár névalakjai (rövidített és becenévvel képzett alak is, mind ékezet nélkül is), a történelmi kezdőnapok tisztségviselői és polgármesterei a források más írásmódjaival együtt, az elektori táblák jelöltjei, az országos harmadik jelöltek és a 2026-os győztesek. Kitalált szereplő ezeket nem kaphatja (`nameKey` szerint is összevetendő). */
export function realNames(): string[] {
  return once('names', () => {
    const s = new Set<string>(FD.fedRealNames()), add = (n: string): void => { const t = n.trim(); if (t.includes(' ')) { s.add(t); const a = t.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); if (a !== t) s.add(a); } };
    for (const n of SP.realNames()) add(n);
    for (const n of HO.histOfficeNames()) add(n);
    for (const y of EL.ecYears()) { const e = EL.ecElection(y)!; for (const c of e.candidates) add(c.name); for (const c of e.vice) add(c.name); }
    for (const r of EL.senate2026()) add(r.winner); for (const r of EL.governors2026()) add(r.winner); for (const r of EL.otherWinners()) add(r.name);
    for (const y of EL.presYears()) for (let i = 0; i < 51; i++) { const n = EL.presState(y, i)?.thirdName; if (n) add(n); }
    return [...s].sort();
  });
}

// ================================================================ 7. és 19. Tisztségek betöltői

/** A Képviselőház 435 helye a körzetsorrendben: 119 = a 2026-12-31-i állapot (hivatalos), 120 = a 2026 novemberében megválasztott tagok (a Clerk listája). `gi`: közös sorszám, −1 = betöltetlen. */
export type FedSeatRow = FD.FedSeat & { gi: number; grade: Grade };
const seatRow = <T extends FD.FedSeat>(s: T, grade: Grade): T & { gi: number; grade: Grade } => ({ ...s, gi: s.row, grade });
export function houseSeats(congress: 119 | 120): readonly FedSeatRow[] { return once('hs' + congress, () => FD.fedHouse(congress).map((s) => seatRow(s, gradeOf('people-fed', `C${congress}.H`)))); }
/** A hat szavazati jog nélküli küldött helye (DC, AS, GU, MP, PR, VI), ugyanazzal a két állapottal. */
export function delegateSeats(congress: 119 | 120): readonly FedSeatRow[] { return once('dl' + congress, () => FD.fedDelegates(congress).map((s) => seatRow(s, gradeOf('people-fed', `C${congress}.D`)))); }
/** A Szenátus 100 helye tagállam és osztály szerint, a következő rendes választás évével (`next`): 119 = 2026-12-31 (hivatalos), 120 = a 2027-01-03-án várt névsor (harmadlagos). */
export function senateSeats(congress: 119 | 120): readonly (FD.FedSenSeat & { gi: number; grade: Grade })[] { return once('ss' + congress, () => FD.fedSenate(congress).map((s) => seatRow(s, gradeOf('people-fed', `C${congress}.S`)))); }
/** A kormány 2026-12-31-én az utódlási sorrendben (15 miniszter, 7 kabinetrangú tisztség). A személy hivatalos forrású, a hivatalba lépés napja harmadlagos. */
export function cabinetSeats(): readonly (FD.FedCabSeat & { gi: number; grade: Grade })[] { return once('cab', () => FD.fedCabinet().map((s) => ({ ...s, gi: s.row, grade: s.src ? worstOf(['people-fed:' + s.src]) : ('t' as Grade) }))); }
/** A kilenc hivatalban lévő legfelsőbb bírósági bíró; `by` a kinevező elnök közös sorszáma. */
export function justiceSeats(): readonly (FD.FedJustice & { gi: number; grade: Grade })[] { return once('jus', () => FD.fedSittingJustices().map((s) => ({ ...s, gi: s.row, grade: gradeOf('people-fed', 'SC') }))); }

/** Egy kormányzó (a fővárosban polgármester) 2026-12-31-én és a megválasztott utód. */
export interface GovernorRow {
  st: number; gi: number; party: string;
  /** A megszakítás nélküli szolgálat és a futó ciklus első napja (−1 = nincs adat). */
  since: number; termStart: number;
  /** A 2026-ban megválasztott, a kezdőnapon még be nem iktatott utód, illetve az újraválasztott kormányzó új ciklusa; `null` = nincs. */
  next: { gi: number; party: string; day: number; dateStatus: SP.DateStatus; reelected: boolean } | null;
  grade: Grade;
}
/** Az 56 egység kormányzója 2026-12-31-én, tagállam szerint, a megválasztott utóddal. Harmadlagos forrás (NGA, Wikidata, Wikipédia egyeztetve). */
export function governorRows(): readonly GovernorRow[] {
  return once('govs', () => { const el = new Map(SP.governorsElect().map((g) => [g.st, g])), re = new Map(SP.governorsReelected().map((g) => [g.st, g]));
    return SP.governorsNow().map((g) => { const e = el.get(g.st), r = re.get(g.st), gi = giOfState(g.person), party = stPar(g.party);
      return { st: g.st, gi, party, since: g.since, termStart: g.termStart, grade: 't' as Grade, next: e ? { gi: giOfState(e.person), party: stPar(e.party), day: e.start, dateStatus: e.dateStatus, reelected: false } : r ? { gi, party, day: r.start, dateStatus: r.dateStatus, reelected: true } : null }; }); });
}
/** Egy tagállam kormányzójának pártja egy adott napon a dokumentált és bejelentett hivatali idők szerint ('' = nincs adat). A 2026-12-30 utáni napok előrejelzések. */
export function governorPartyAt(st: number, day: number): string { const T = SP.governorTerms(); for (let i = T.length - 1; i >= 0; i--) if (T[i].st === st && T[i].start <= day && (T[i].end < 0 || day < T[i].end)) return stPar(SP.governorPartyOn(i, day)); return ''; }
/** A tagállami tisztségviselők 2026-12-31-én (kormányzóhelyettes, főügyész, államtitkár, dokumentált kincstárnok és számvevő). Harmadlagos forrás. */
export function officerRows(): readonly (SP.StateOfficer & { gi: number; partyCode: string; grade: Grade })[] { return once('off', () => SP.stateOfficers().map((o) => ({ ...o, gi: giOfState(o.person), partyCode: stPar(o.party), grade: 't' }))); }

// ---- a történelmi kezdőnapok tisztségviselői és polgármesterei közös sorszámmal
/** Egy tagállami végrehajtó tisztség a kezdőnapon; `gi`: a betöltő közös sorszáma, −1 = nincs megnevezett betöltő (`status`). */
export type HistOfficer = HO.HistOfficerCell & { gi: number };
/** Egy település polgármestere a kezdőnapon; `gi`: közös sorszám, −1 = nincs dokumentált betöltő. */
export type HistMayor = HO.HistMayorCell & { gi: number };
/** Egy függő tisztségviselői kinevezés közös sorszámmal. */
export type HistOfficerPend = HO.HistOfficerPending & { gi: number };
const withGi = <T extends { key: string }>(name: string, day: number, rows: (day: number) => readonly T[]): readonly (T & { gi: number })[] => (HS.histStartAt(day) ? once(name + day, () => rows(day).map((c) => ({ ...c, gi: c.key === '' ? -1 : realByKey(c.key) }))) : []);
/** A tagállamok és területek választott végrehajtó tisztségei egy történelmi kezdőnapon (56 × 6 sor, `histOfficerCells` sorrendje). Csak a kezdőnapokra; más napra üres. Harmadlagos forrás, soronkénti minőséggel. */
export function histOfficers(day: number): readonly HistOfficer[] { return withGi('ho', day, HO.histOfficerCells); }
/** A 982 település polgármestere egy történelmi kezdőnapon, a `mayorRows()` sorrendjében. Csak a kezdőnapokra; más napra üres. Harmadlagos forrás, soronkénti minőséggel. */
export function histMayors(day: number): readonly HistMayor[] { return withGi('hm', day, HO.histMayorCells); }
/** A kezdőnapon eldöntött, de még nem hatályos tisztségviselői kinevezések (2021 és 2025, egy-egy sor); a hivatalba lépés napja akkor nem volt ismert. */
export function histOfficerPending(day: number): readonly HistOfficerPend[] { return withGi('hq', day, HO.histOfficerPendingCells); }

/** Egy tagállami kamara évjárata és a 2027-re megválasztott összetétel. */
export interface ChamberInfo {
  /** A kamara sora (`stateChambers()`), tagállama, fajtája (U felsőház vagy egyetlen kamara, L alsóház), szavazati jogú helyei. */
  row: number; st: number; kind: 'U' | 'L'; seats: number;
  /**
   * A névsor érvényességének utolsó napja (ISO): `2026-12-30`, ha a megválasztott vagy a 2026-ban nem választott tagokat mutatja; `2026-11-02` (a választás előtti nap, szabály), ha a leköszönő tagokat;
   * '' = nem dönthető el, vagy nincs névsor.
   */
  vintage: string;
  /** Mit mutat a névsor: megválasztott, hivatalban lévő (nem volt választás), leköszönő, eldönthetetlen, nincs. Az évjárat besorolása becslés a pártösszegekből. */
  roster: 'elected' | 'sitting' | 'outgoing' | 'unknown' | 'none';
  /** Megnevezheti-e a névsor a 2026. novemberi választás utáni tagokat. Hamis esetén a motor nem ültethet névvel senkit: csak a dokumentált pártösszetétel áll rendelkezésre. */
  named2027: boolean;
  /** Volt-e a kamarának (vagy egy részének) rendes választása 2026 novemberében. `half`: csak a helyek egy részére. */
  electedNov2026: boolean; half: boolean;
  /** A 2027-es ülésszak kezdete: nincs dokumentálva a csomagban, ezért mindig ''. */
  sessionStart2027: string;
  /** A 2027-es pártösszetétel helyekben (harmadlagos forrás); `by` pártkódonként; `null`, ha nincs dokumentált adat. */
  totals2027: { D: number; R: number; other: number; vacant: number; by: Record<string, number>; grade: Grade } | null;
  /** Igaz, ha a tagokat jogilag pártmegjelölés nélkül választják (Nebraska, Amerikai Szamoa): a pártösszegek ekkor harmadlagos hozzárendelések. */
  nonpartisan: boolean;
}
/** A tagállami és területi kamarák évjárata és 2027-es összetétele, a `stateChambers()` sorrendjében. */
export function chamberInfo(): readonly ChamberInfo[] {
  return once('chi', () => SP.stateChambers().map((c) => {
    const up = c.electionIn2026 === 'y' || c.electionIn2026 === 'h', roster = !c.hasRoster ? 'none' : !up ? 'sitting' : c.vintage === 'o' ? 'outgoing' : c.vintage === 'p' || c.vintage === 'q' ? 'elected' : 'unknown', by: Record<string, number> = {};
    let D = 0, R = 0, other = 0; for (const [p, n] of c.elected) { const k = stPar(p); by[k] = (by[k] ?? 0) + n; if (k === 'D') D += n; else if (k === 'R') R += n; else other += n; }
    return { row: c.row, st: c.st, kind: c.kind, seats: c.seats, vintage: roster === 'elected' || roster === 'sitting' ? asOfIso : roster === 'outgoing' ? iso(ELECTION_DAY_2026 - 1) : '', roster, named2027: roster === 'elected' || roster === 'sitting',
      electedNov2026: up, half: c.electionIn2026 === 'h', sessionStart2027: '', totals2027: c.elected.length ? { D, R, other, vacant: c.electedVacant, by, grade: 't' as Grade } : null, nonpartisan: RU.stRuleValue(c.st, 'leg.np') === 1 };
  }));
}
/** Egy tagállami törvényhozási hely. */
export interface LegSeat {
  district: number; extra: number; seatNo: number; voting: boolean;
  /** Közös sorszám; −1 = betöltetlen. */
  gi: number;
  /** Pártkód; '' = betöltetlen. Pártonkívüli kamarában (Nebraska) mindig `NP`. */
  party: string;
  /** Pártonkívüli kamarában a mások által hozzárendelt párt (harmadlagos, nem tény a hely pártjáról); máshol ''. */
  attributed: string;
  /** Választották-e a helyet 2026 novemberében: 1 igen, 0 nem, −1 nem dönthető el (a kamara helyeinek egy részére volt választás; helyenként nincs adat). */
  up2026: 1 | 0 | -1;
  grade: Grade;
}
/** Egy kamara helyei (a `stateChambers()` sora szerint), körzetsorrendben. A névsor érvényessége: `chamberInfo()[row]`. Harmadlagos forrás (Open States). A hely betöltésének napja nincs a csomagban. */
export function legSeats(chamber: number): readonly LegSeat[] {
  return once('ls' + chamber, () => { const c = chamberInfo()[chamber], up = !c.electedNov2026 ? 0 : c.half ? -1 : 1;
    return SP.chamberSeats(chamber).map((s) => ({ district: s.district, extra: s.extra, seatNo: s.seatNo, voting: s.voting, gi: giOfState(s.person), party: s.person < 0 ? '' : c.nonpartisan ? 'NP' : stPar(s.party), attributed: c.nonpartisan ? stPar(s.party) : '', up2026: up as 1 | 0 | -1, grade: 't' as Grade })); });
}
/** A kamarai vezetők közös sorszámmal (részleges, harmadlagos). Leköszönő névsorú kamarában a vezető az előző összetételé. */
export function legLeaders(): readonly (SP.ChamberLeader & { gi: number; grade: Grade })[] { return once('ll', () => SP.chamberLeaders().map((l) => ({ ...l, gi: giOfState(l.person), grade: 't' }))); }

/** Egy legalább 50 000 lakosú település vezetője. */
export interface MayorRow {
  /** A település sora (`placeNames()` sorrendje) és tagállama. */
  place: number; st: number;
  /** Közös sorszám; −1 = nincs dokumentált vezető. */
  gi: number;
  /** Pártmegjelölés ('' = nincs dokumentálva). A tisztség többnyire jogilag pártonkívüli (`nonpartisan`), ilyenkor ez csak hozzárendelés. */
  party: string;
  nonpartisan: -1 | 0 | 1;
  /** A hivatalba lépés napja; −1 = nincs dokumentálva. */
  start: number;
  title: string; form: string;
  /** A következő választás éve; 0 = nincs dokumentálva. */
  nextElection: number;
  /** Megjegyzés a következő választáshoz: `l` a hivatalban lévő nem indulhat újra (cikluskorlát), `r` nem indul újra (bejelentett), `-` nincs (pack-people-state.ts: TERM_NOTE_HU). */
  nextNote: string;
  /** h több forrás egyezik, m egy forrás, l gyenge vagy ellentmondó, n nincs vezető. Hogy a név a motorban használható-e, azt a `seatable` mondja meg. */
  confidence: SP.Confidence;
  /** Igaz, ha a források más-más vezetőt neveznek meg, és az eltérés nem oldható fel (`conflictCode` = `u`). A megbízhatósági betűtől független: `h` és `m` mellett is lehet igaz. */
  conflict: boolean;
  /** `-` nincs eltérés, `r` megoldott (írásváltozat, igazolt előd vagy nyilvánvalóan elavult állítás), `u` megoldatlan. */
  conflictCode: SP.CityConflict;
  /** Névvel beültethető-e a motorban: `h` megbízhatóság, vagy `m` megoldatlan forrásütközés nélkül. Minden más esetben a betöltő „nincs dokumentált adat”. */
  seatable: boolean;
  next: { gi: number; party: string; day: number } | null;
  /** `t` harmadlagos; `u`, ha a megbízhatóság `l`. */
  grade: Grade;
}
/** A 982 település vezetője csökkenő 2025-ös népesség szerint. Harmadlagos forrás. */
export function mayorRows(): readonly MayorRow[] {
  return once('may', () => SP.cityHeads().map((c) => ({ place: PL.placeIndexByGeoid(c.geoid), st: c.st, gi: giOfState(c.person), party: stPar(c.party), nonpartisan: c.nonpartisan, start: c.start, title: c.title < 0 ? '' : SP.CITY_TITLE_HU[c.title], form: c.form, nextElection: c.nextElection, nextNote: c.nextNote, confidence: c.confidence, conflict: c.conflict === 'u', conflictCode: c.conflict, seatable: c.person >= 0 && (c.confidence === 'h' || (c.confidence === 'm' && c.conflict !== 'u')),
    next: c.incoming ? { gi: giOfState(c.incoming.person), party: stPar(c.incoming.party), day: c.incoming.start } : null, grade: (c.confidence === 'l' ? 'u' : 't') as Grade })));
}
/** A megyei vezetők közös sorszámmal (123 választott vezetői tisztség és a megyék adatlapján megnevezett további vezetők). Harmadlagos forrás; `l` megbízhatóságnál `u`. */
export function countyHeadRows(): readonly (SP.CountyHead & { gi: number; partyCode: string; grade: Grade })[] { return once('cxr', () => SP.countyHeads().map((c) => ({ ...c, gi: giOfState(c.person), partyCode: stPar(c.party), grade: c.confidence === 'l' ? 'u' : 't' }))); }

/** Egy dokumentált tisztség a személy pályájából. */
export interface RealTerm {
  /** Jel: `P`, `VP`, `H:TX-7`, `D:VI`, `S:OH-3`, `C:DOS` miniszter, `J` bíró, `X:<kulcs>` kongresszusi vezető, `G:`, `LO:`, `AO:`, `SO:`, `TO:`, `UO:`, `EO:` (oktatási vezető, csak a történelmi kezdőnapokról), `U:`, `L:`, `CJ:`, `M:`, `CX:`. */
  code: string;
  /** Magyar megnevezés. */
  hu: string;
  /** Tagállam indexe; −1 = országos tisztség. */
  st: number;
  /** Első nap; `null` = nincs dokumentálva. Az 1970 előtti napok negatív számok, ezért a hiányt mindig a `null` jelzi. */
  start: number | null;
  /** Az első nap a tisztség vége után; `null` = nincs ilyen nap a csomagban: hogy a tisztség tart-e még, azt az `endStatus` mondja meg. */
  end: number | null;
  /** `known` a zárónap dokumentált (vagy a ciklus törvényes vége); `est` a zárónap becslés vagy szabályból következik (például másik tisztségbe lép, lásd `pendingTransitions`); `open` a csomag állapotnapján betölti, vagy a megválasztott tisztséget
   *  ezután kezdi, zárónap nélkül; `unknown` nem dokumentált, mikor ért véget vagy tart-e még: egykori miniszterek, valamint a leköszönő évjáratú tagállami névsorok választáson átesett helyei. */
  endStatus: 'known' | 'est' | 'open' | 'unknown';
  /** Pártkód a tisztség alatt; '' = nincs dokumentálva. */
  party: string;
  /** Az állapotnap után kezdődő (megválasztott, bejelentett) tisztség: előrejelzés. */
  projected: boolean;
  grade: Grade; src: string[];
  /** Csak a történelmi kezdőnapok tisztségviselőinél és polgármestereinél: a kezdőnapok, amelyekre a betöltés dokumentált; és a kezdet, ha csak az éve vagy a hónapja ismert (`ÉÉÉÉ`, `ÉÉÉÉ-HH`; a `start` ilyenkor `null`). */
  on?: number[]; since?: string;
  /** Csak a mai tábla nyitott tisztségénél: azok a kezdőnapok, amelyekre a `start` után más betöltő (vagy betöltetlen tisztség) dokumentált. A `start` ekkor nem a megszakítás nélküli szolgálat kezdete: cikluskorlátba nem számítható. */
  not?: number[];
}
/** A tisztségek a táblák szerint, a másik tisztségbe lépésből levezetett zárónapok nélkül. */
function rawTerms(): RealTerm[][] {
  return once('terms0', () => {
    const out: RealTerm[][] = Array.from({ length: realCount() }, () => []), G = (a: string): Grade => gradeOf('people-fed', a), S = (a: string): string[] => sourceOf('people-fed', a), SS = (a: string): string[] => sourceOf('people-state', a), U = (s: number): string => stInfo(s).usps, H = (s: number): string => stInfo(s).hu;
    const add = (gi: number, code: string, hu: string, st: number, start: number | null, end: number | null, party: string, grade: Grade, src: string[], es?: RealTerm['endStatus']): void => { if (gi >= 0) out[gi].push({ code, hu, st, start, end, endStatus: es ?? (end === null ? 'open' : 'known'), party, projected: start !== null && start > AS_OF_DAY, grade, src }); };
    const nn = (d: number): number | null => (d === -1 ? null : d); // a tagállami tábla hiányjele: −1 (ott minden nap 1970 utáni)
    const gT = G('TH'), sT = S('TH'), dele = new Set(delegateStates()), place = (st: number, n: number): string => (n === 0 ? H(st) : `${H(st)}, ${n}. körzet`);
    // bejelentett megüresedés: a futó és a megválasztott ciklus is addig tart (előrejelzés)
    const leave = new Map(FD.fedPending().filter((p) => p.action === 'vacate').map((p) => [p.row + p.office, p.day])), till = (row: number, key: string, end: number): number => { const d = leave.get(row + key); return d !== undefined && end > d ? d : end; };
    for (const t of FD.fedAllTerms()) { const d = t.ch === 'H' && dele.has(t.st); add(t.row, t.ch === 'S' ? `S:${U(t.st)}-${t.n}` : d ? 'D:' + U(t.st) : `H:${U(t.st)}-${t.n}`, t.ch === 'S' ? `szenátor (${H(t.st)})` : d ? `küldött (${H(t.st)})` : `képviselő (${place(t.st, t.n)})`, t.st, t.start, till(t.row, `${t.ch}:${U(t.st)}-${t.n}`, t.end), t.party, gT, sT); }
    for (const [rows, tb] of [[houseSeats(120), 'C120.H'], [delegateSeats(120), 'C120.D'], [senateSeats(120), 'C120.S']] as const) for (const s of rows) if (s.gi >= 0 && s.termStart !== null && s.termStart > AS_OF_DAY)
      add(s.gi, s.key, s.ch === 'S' ? `szenátor (${H(s.st)})` : s.ch === 'D' ? `küldött (${H(s.st)})` : `képviselő (${place(s.st, s.n)})`, s.st, s.termStart, s.termEnd === null ? null : till(s.gi, s.key, s.termEnd), s.party, s.grade, S(tb));
    for (const e of FD.fedExecTerms()) add(e.row, e.office, e.office === 'P' ? 'elnök' : 'alelnök', -1, e.start, e.end, e.party, G('EX'), S('EX'));
    for (const j of FD.fedJustices()) add(j.row, 'J', j.chief ? 'a Legfelsőbb Bíróság elnöke' : 'legfelsőbb bírósági bíró', -1, j.oath, j.end === null ? null : j.end + 1, '', G('SC'), S('SC'));
    const now = new Set<string>(); for (const c of cabinetSeats()) if (c.gi >= 0) { now.add(c.gi + c.post.code); add(c.gi, 'C:' + c.post.code, c.post.hu, -1, c.since ?? null, null, '', c.tookOffice !== null ? 't' : c.grade, [...new Set([c.src, c.confSrc].filter((x) => x).map((x) => 'people-fed:' + x))]); }
    for (const c of FD.fedCabinetHistory()) if (c.result === 1 && !(c.adm === 8 && now.has(c.row + c.post.code))) add(c.row, 'C:' + c.post.code, `${c.post.hu} (a kezdőnap a szenátusi megerősítés napja; a távozásé nincs dokumentálva)`, -1, c.decided ?? null, null, '', G('CH'), S('CH'), 'unknown');
    // a történelmi kezdőnapok kabinetrangú betöltői: a hivatalba lépés napja ismert, a távozásé nem
    for (const c of FD.fedCabinetRankHolders()) { const s = ['people-fed:' + c.src]; add(c.row, 'C:' + c.post.code, `${c.post.hu} (a távozás napja nincs dokumentálva)`, -1, c.since, null, '', worstOf(s), s, 'unknown'); }
    for (const l of FD.fedLeadershipHistory()) if (l.key) add(l.row, 'X:' + l.key, FD.fedLeadPosts().find((p) => p.key === l.key)?.hu ?? l.title, -1, l.start, l.end ?? null, '', l.endEst ? 'd' : G('LH'), S('LH'), l.end !== null && l.endEst ? 'est' : undefined);
    SP.governorTerms().forEach((t) => add(giOfState(t.person), 'G:' + U(t.st), t.st === stIdx('DC') ? 'Washington polgármestere' : `kormányzó (${H(t.st)})`, t.st, nn(t.start), nn(t.end), stPar(t.party), 't', SS('gov')));
    for (const g of SP.governorsElect()) if (g.term < 0) add(giOfState(g.person), 'G:' + U(g.st), g.st === stIdx('DC') ? 'Washington polgármestere' : `kormányzó (${H(g.st)})`, g.st, g.start, null, stPar(g.party), g.dateStatus === 'r' ? 'd' : 't', SS('gov.el'));
    for (const o of SP.stateOfficers()) add(giOfState(o.person), `${o.kind}O:${U(o.st)}`, `${SP.STATE_OFFICE_HU[o.kind]} (${H(o.st)})`, o.st, o.startPrecision === 3 ? null : nn(o.start), null, stPar(o.party), 't', SS('off'));
    for (const o of SP.incomingOfficers()) add(giOfState(o.person), `${o.kind}O:${U(o.st)}`, `${SP.STATE_OFFICE_HU[o.kind]} (${H(o.st)})`, o.st, o.start, null, stPar(o.party), o.dateStatus === 'r' ? 'd' : 't', SS('inc'));
    const xd = SP.extraDistricts(), nmU = districtCols('su'), nmL = districtCols('sl');
    const info = chamberInfo();
    for (const c of SP.stateChambers()) for (const s of legSeats(c.row)) { const d = s.district >= 0 ? (c.kind === 'U' ? nmU : nmL).label[s.district] : U(c.st) + '-' + xd[s.extra].label; add(s.gi, `${c.kind}:${d}`, `tagállami ${c.unicameral ? 'törvényhozó' : c.kind === 'U' ? 'szenátor' : 'képviselő'} (${d})`, c.st, null, null, s.party, 't', SS('seat'), !info[c.row].named2027 && s.up2026 !== 0 ? 'unknown' : 'open'); }
    for (const c of SP.stateCourts()) add(giOfState(c.chief), 'CJ:' + U(c.st), `a tagállami legfelső bíróság elnöke (${H(c.st)})`, c.st, null, null, '', 't', SS('ct'));
    const pn = PL.placeNames(); mayorRows().forEach((m, i) => { const cy = SP.cityHeads()[i], nm = m.place >= 0 ? pn[m.place] : cy.geoid, code = 'M:' + cy.geoid, t = m.title || 'településvezető'; add(m.gi, code, `${t} (${nm})`, m.st, cy.startPrecision === 3 ? null : nn(m.start), null, m.party, m.grade, SS('city')); if (m.next) add(m.next.gi, code, `${t} (${nm})`, m.st, nn(m.next.day), null, m.next.party, 't', SS('city')); });
    const C = countyCols(); for (const h of countyHeadRows()) add(h.gi, 'CX:' + C.geoid[h.county], `megyei vezető (${C.name[h.county]})`, C.st[h.county], nn(h.start), null, h.partyCode, h.grade, SS('cx'));
    histOfficeTerms((gi, t) => { out[gi].push(t); }, out);
    const ord = (t: RealTerm): number => t.start ?? 1e9; for (const a of out) a.sort((x, y) => ord(x) - ord(y) || (x.code < y.code ? -1 : x.code > y.code ? 1 : 0));
    return out;
  });
}
const HIST_OFFICE: Record<HO.HistOfficeKind, [string, string]> = { LG: ['LO', SP.STATE_OFFICE_HU.L], AG: ['AO', SP.STATE_OFFICE_HU.A], SS: ['SO', SP.STATE_OFFICE_HU.S], TR: ['TO', SP.STATE_OFFICE_HU.T], AU: ['UO', SP.STATE_OFFICE_HU.U], SP: ['EO', 'oktatási vezető'] };
/**
 * A történelmi kezdőnapok tisztségviselői és polgármesterei pályaállomásként. Egy személy azonos tisztségének több kezdőnapja egy állomás, ha a dokumentált kezdet azonos, vagy a későbbi sor kezdete nem későbbi a korábbi kezdőnapnál (megszakítás nélküli szolgálat).
 * Ha közben a dokumentált párt más lett, a későbbi nap külön állomás kezdet nélkül, mert a váltás napja nem dokumentált. Egy adott kezdőnap pártját a `histOfficers` / `histMayors` sora mondja ki.
 * Ha a mai tábla azonos tisztségű sora már a kezdőnap előtt kezdődik, az a sor írja le a szolgálatot, kivéve, ha egy későbbi kezdőnapra más betöltő dokumentált (`not`). A vég nem dokumentált (`unknown`).
 */
function histOfficeTerms(push: (gi: number, t: RealTerm) => void, now: readonly (readonly RealTerm[])[]): void {
  const last = new Map<string, RealTerm & { on: number[] }>(), split = new Set<RealTerm>(), pn = PL.placeNames(), heads = SP.cityHeads();
  // a mai tábla kezdete és egy kezdőnapon dokumentált másik betöltő ellentmondása
  const open = new Map<string, [number, RealTerm]>(); now.forEach((T, gi) => { for (const t of T) if (!t.projected && t.end === null && t.start !== null && /^([LASTU]O|M):/.test(t.code)) open.set(t.code, [gi, t]); });
  const clash = (code: string, day: number, gi: number): void => { const o = open.get(code); if (o && o[0] !== gi && o[1].start! <= day) (o[1].not ??= []).push(day); };
  for (const { day } of HS.histStarts()) {
    for (const o of histOfficers(day)) if (o.status === 'held' || o.status === 'vacant') clash(`${HIST_OFFICE[o.kind][0]}:${stInfo(o.st).usps}`, day, o.gi);
    for (const m of histMayors(day)) if (m.gi >= 0) clash('M:' + heads[m.row].geoid, day, m.gi);
  }
  const put = (c: { gi: number; since: string; sincePrec: HO.HistSincePrec; party: string; grade: string }, day: number, code: string, hu: string, st: number, src: string[]): void => {
    if (c.gi < 0 || now[c.gi].some((t) => t.code === code && !t.on && !t.projected && t.end === null && t.start !== null && t.start <= day && !t.not?.some((d) => d > day))) return;
    const k = c.gi + code, p = last.get(k), from = c.sincePrec === 'd' ? parseDay(c.since) : null, cont = p !== undefined && c.since !== '' && (c.since === (p.since ?? (p.start === null ? '' : iso(p.start))) || (c.sincePrec === 'd' ? from! <= p.on[p.on.length - 1] : c.since < iso(p.on[p.on.length - 1]).slice(0, c.since.length)));
    if (cont && p.party === c.party) { p.on.push(day); if (!split.has(p) && p.start === null && c.since.length > (p.since ?? '').length && c.since.startsWith(p.since ?? '')) { p.start = from; if (from === null) p.since = c.since; else delete p.since; } return; }
    const t = { code, hu: `${hu} (a vége nincs dokumentálva)`, st, start: cont ? null : from, end: null, endStatus: 'unknown' as const, party: c.party, projected: false, grade: c.grade as Grade, src, on: [day], ...(!cont && (c.sincePrec === 'y' || c.sincePrec === 'm') ? { since: c.since } : {}) }; last.set(k, t); if (cont) split.add(t); push(c.gi, t);
  };
  const so = sourceOf('hist-offices', 'off'), sm = sourceOf('hist-offices', 'may');
  for (const { day } of HS.histStarts()) {
    for (const o of histOfficers(day)) { const [c, hu] = HIST_OFFICE[o.kind], s = stInfo(o.st); put(o, day, `${c}:${s.usps}`, `${hu} (${s.hu})`, o.st, so); }
    for (const m of histMayors(day)) { const h = heads[m.row], i = PL.placeIndexByGeoid(h.geoid); put(m, day, 'M:' + h.geoid, `${m.title || 'településvezető'} (${i >= 0 ? pn[i] : h.geoid})`, h.st, sm); }
  }
}
/** Egy dokumentált eredményből levezetett megüresedés: a személy `term` tisztségét a `next` tisztség első napján (`day`) hagyja el. */
interface Vacated { gi: number; term: RealTerm; next: RealTerm; day: number }
/**
 * Akik az állapotnap után szövetségi, kormányzói, országos vagy tagállami végrehajtó, illetve polgármesteri tisztségbe lépnek, és közben más tagállami vagy helyi (vagy miniszteri) tisztségük nyitott: azt az új tisztség első napján hagyják el.
 * A korábbi megüresedés napja nem dokumentált; a szabály (a két tisztség együtt nem viselhető) modellfeltevés, ezért a sor minősége `d`.
 */
function vacated(): readonly Vacated[] {
  return once('vacated', () => {
    const out: Vacated[] = [], INTO = /^(H|S|D|P|VP|G|[LASTU]O|M|CX):/, FROM = /^(G|[LASTU]O|U|L|CJ|M|CX|C):/;
    rawTerms().forEach((T, gi) => {
      const next = T.find((t) => t.projected && INTO.test(t.code)); if (!next) return;
      for (const t of T) if (!t.projected && t.code !== next.code && t.end === null && (t.endStatus === 'open' || /^[UL]:/.test(t.code)) && FROM.test(t.code) && !T.some((x) => x.projected && x.code === t.code)) out.push({ gi, term: t, next, day: next.start! });
    });
    return out;
  });
}
function allTerms(): RealTerm[][] {
  return once('terms', () => { const V = new Map(vacated().map((v) => [v.term, v.day])); return rawTerms().map((T) => (T.some((t) => V.has(t)) ? T.map((t): RealTerm => (V.has(t) ? { ...t, end: V.get(t)!, endStatus: 'est' } : t)) : T)); });
}
/**
 * Betölti-e a személy a tisztséget egy adott napon: `true` igen, `false` nem, `null` nem dönthető el a dokumentált adatokból (ismeretlen kezdő- vagy zárónap). A 2026-12-30 utáni napokra az eredmény előrejelzés.
 * Kezdőnap nélküli nyitott tisztség a betöltők napjától (`HOLDERS_DAY`) számít folyamatosnak. A történelmi kezdőnapokon dokumentált betöltés (`on`) azokra a napokra `true`.
 * Ha egy kezdőnapon más betöltő dokumentált (`not`), arra a napra `false`, a mai tábla kezdete és az utolsó ilyen nap között `null`.
 */
export function termActiveOn(t: RealTerm, day: number): boolean | null {
  if (t.on?.includes(day)) return true;
  if (t.not && (t.start === null || day >= t.start) && day <= t.not[t.not.length - 1]) return t.not.includes(day) ? false : null;
  if (t.start !== null && day < t.start) return false;
  if (t.end !== null) return day >= t.end ? false : t.start === null && day < HOLDERS_DAY ? null : true;
  return t.endStatus === 'unknown' ? null : t.start === null && day < HOLDERS_DAY ? null : true;
}
/**
 * Egy valós személy dokumentált tisztségei a csomag minden táblájából egyesítve, kezdőnap szerint (nap nélküliek a végén). Nem teljes életpálya: a Kongresszus 1993-tól, a kormányzók 1989-től,
 * a tagállami tisztségviselők és a polgármesterek az öt történelmi kezdőnapra (az oktatási vezetők csak azokra) és a 2026 végi állapotra, a többi tisztség csak a 2026 végi állapotra van a csomagban; a hiányzó időszak nem jelenti, hogy a személynek nem volt tisztsége.
 */
export function realTerms(gi: number): readonly RealTerm[] { return allTerms()[gi]; }
/** DW-NOMINATE pályaérték [1. dimenzió, 2. dimenzió], −1 … 1, vagy `null`. Külső becslés (`x`); megjelenítéskor kötelező: `fedVoteviewCitation()`. */
export function nominateOf(gi: number): [number, number] | null { const f = realAt(gi).fed; return f < 0 ? null : FD.fedNominate(f); }
/** Az 1. dimenzió Nokken–Poole-pontszáma egy Kongresszusban (103–119), −1 … 1, vagy `null`. Külső becslés (`x`), ugyanazzal a kötelező hivatkozással. */
export function scoreAt(gi: number, congress: number): number | null { const f = realAt(gi).fed; if (f < 0) return null; return FD.fedNokkenPoole(f).find((r) => r.congress === congress)?.score ?? null; }

// ================================================================ 8. Szabályok és függő változások

/** Egy szabálycella. */
export interface RuleValueCell {
  /** Érték: szám vagy rövid kód (a jelentése a `ruleKeyDef` tartományában). */
  v: RU.RuleValue;
  /** A csomag bizonyítási betűje: `o` megnyitott forrás, `c` megerősített, `u` nem igazolt (tényként nem mutatható). */
  p: RU.RuleProof;
  /** Az értéket kimondó (első) forrás teljes azonosítója ('' = nincs), és az összes, benne az ellenőrzésre használtak; a minőség az első szerint áll. */
  s: string; src: string[];
  grade: Grade;
  /** Az érték évjárata (év). */
  asOf: number;
}
/** A cella betűje az első forrása szerint: az mondja ki az értéket. A további források csak ellenőrzések vagy részadatok (a FEC például csak a pótválasztás napjait közli, a küszöböt nem), ezért nem javíthatják a minőséget. */
const ruleG = (c: { proof: RU.RuleProof | null; src: string[] }): Grade => RU.ruleGrade(c) ?? 'u';
/** Egy szabály 2026 végi értéke. `scope`: tagállamindex, vagy −1 = szövetségi. `undefined`: ismeretlen kulcs, nincs dokumentált adat, vagy a kulcs ott nem értelmezhető (a motor a `ruleKeyDef(…).def` alapértéket modellfeltevésként használhatja). */
export function ruleCell(scope: number, key: string): RuleValueCell | undefined {
  const c = scope < 0 ? (RU.isFedRuleKey(key) ? RU.fedRuleCell(key) : undefined) : RU.isStRuleKey(key) ? RU.stRuleCell(scope, key) : undefined;
  if (!c || c.v === null || c.proof === null) return undefined; const src = c.src.map((x) => 'rules:' + x); return { v: c.v, p: c.proof, s: src[0] ?? '', src, grade: ruleG(c), asOf: c.asOf };
}
/** Egy szabálykulcs leírása: magyar megnevezés, típus, a kódok címkéi, alapérték (modellfeltevés); `scope` < 0 szövetségi. */
export function ruleKeyDef(scope: number, key: string): RU.RuleKeyDef | undefined { return scope < 0 ? (RU.isFedRuleKey(key) ? RU.FED_RULE_KEYS[key] : undefined) : RU.isStRuleKey(key) ? RU.RULE_KEYS[key] : undefined; }
/** A szabálykulcsok listája a tagállami (`scope` ≥ 0) vagy a szövetségi (−1) szinten. */
export function ruleKeyList(scope: number): string[] { return scope < 0 ? RU.fedRuleKeys() : RU.stRuleKeys(); }
/** Egy szabály értéke egy tetszőleges napon a dokumentált változások alapján (történelmi kezdőnapokhoz): a `RuleAt` mezői és a minőség; a visszavetített vagy pontatlan dátumú értéké `d`, a dokumentálatlané `u`. `undefined` = ismeretlen kulcs. */
export function ruleAt(scope: number, key: string, day: number): (RU.RuleAt & { grade: Grade }) | undefined {
  const r = scope < 0 ? (RU.isFedRuleKey(key) ? RU.fedRuleAt(key, day) : undefined) : RU.isStRuleKey(key) ? RU.stRuleAt(scope, key, day) : undefined; if (!r) return undefined;
  const g = ruleG(r); return { ...r, grade: g !== 'u' && r.status === 'est' ? 'd' : r.status === 'none' ? 'u' : g };
}

/** Egy eldőlt, a kezdőnapon vagy utána hatályba lépő változás. */
export interface PendingRow {
  day: number;
  /** `congress` a Kongresszus megalakulása; `seat` egy szövetségi hely megüresedése vagy betöltése; `special` kitűzött időközi szenátusi választás; `gov` kormányzói beiktatás (a fővárosban polgármester); `govterm` újraválasztott kormányzó új ciklusa;
   *  `legseat` tagállami törvényhozási hely, `county` megyei vezető, `court` bírósági elnök, `cabinet` miniszter: csak megüresedés (`out`), mert a betöltő másik tisztségbe lép;
   *  `officer` tagállami tisztségviselő; `leader` tagállami kamarai vezető; `mayor` megválasztott településvezető; `fund` az ideiglenes finanszírozás határideje. */
  kind: 'congress' | 'seat' | 'special' | 'gov' | 'govterm' | 'officer' | 'legseat' | 'county' | 'court' | 'cabinet' | 'leader' | 'mayor' | 'fund';
  /** Az érintett tisztség vagy szabály kulcsa (`G:NJ`, `S:FL-3`, `M:3651000`, `fund.until`). */
  key: string;
  /** A teendő: `in` hivatalba lépés, `out` megüresedés, `term` új ciklus, `event` esemény. */
  act: 'in' | 'out' | 'term' | 'event';
  /** Az érintett személy közös sorszáma; −1 = nincs vagy nincs megnevezve. */
  gi: number;
  party: string; st: number;
  /** A tény minősége; `d`, ha a nap szabályból következik. */
  grade: Grade;
  source: string[];
  /** `doc` az állapotnapig eldőlt tény; `proj` az állapotnap utáni nap: dokumentált eredményből következő előrejelzés, nem megtörtént esemény. */
  status: 'doc' | 'proj';
  /** A nap dokumentált (`w`, illetve kitűzött) vagy szabályból számolt (`r`), vagy a forrás bizonytalan (`i`, `exp`: várható, a kimenetel nem dőlt el). */
  dateStatus: 'w' | 'i' | 'r' | 'exp';
}
/**
 * A dokumentáltan eldőlt változások a kezdőnaptól (azt is beleértve), nap szerint, a szövetségi és a tagállami táblákból egyesítve. A 2026-12-30 utáni sorok mind `proj` állapotúak.
 * Nem szerepel: a tagállami törvényhozások megalakulása (a nap nincs dokumentálva; összetétel: `chamberInfo().totals2027`), a dokumentált nap nélküli városvezetők (`mayorRows().next.day` = −1),
 * a házelnök és az ideiglenes szenátusi elnök megválasztása (nem dőlt el), és a népszavazások szabálymódosításai (azok 2026-11-03-tól a szabálycellákban állnak).
 * Levezetett megüresedés (`out`, minősége `d`, `dateStatus` = `r`): aki szövetségi, kormányzói, tagállami vagy polgármesteri tisztségbe lép, a másik tagállami vagy helyi tisztségét ugyanazon a napon hagyja el; a megüresedés napja nem dokumentált.
 * Ha ugyanarra a tisztségre addig a napig dokumentált utód (`in`) is van, külön `out` sor nincs. Választáson átesett törvényhozási helynél (`up2026` ≠ 0) a hely a kamara megújulásával is új betöltőt kap.
 * HIÁNYOS a 2026 novemberében megválasztott főügyészek, államtitkárok, kincstárnokok és számvevők névsora: a csomag csak egy-egy megválasztott főügyészt, államtitkárt és számvevőt nevez meg, kincstárnokot egyet sem. Egy tisztségnél
 * a hiányzó `in` sor ezért nem jelenti, hogy a hivatalban lévő marad, és az `out` sor utáni betöltő „nincs dokumentált adat”.
 * A főváros polgármestere kétszer szerepel, mert két táblának is tagja: `G:DC` (a kormányzók között) és `M:1150000` (a településvezetők között) ugyanaz a hivatal.
 */
export function pendingTransitions(startDay: number = START_DAY): PendingRow[] {
  return once('pend', () => {
    const out: PendingRow[] = [], U = (s: number): string => stInfo(s).usps, SS = (a: string): string[] => sourceOf('people-state', a);
    const push = (day: number, kind: PendingRow['kind'], key: string, act: PendingRow['act'], gi: number, party: string, st: number, dateStatus: PendingRow['dateStatus'], grade: Grade, source: string[]): void => { out.push({ day, kind, key, act, gi, party, st, grade: dateStatus === 'r' ? 'd' : grade, source, status: day > AS_OF_DAY ? 'proj' : 'doc', dateStatus }); };
    for (const p of FD.fedPending()) { const m = /:([A-Z]{2})/.exec(p.office), src = ['people-fed:' + p.src]; push(p.day, p.kind, p.office || p.key, p.action === 'convene' ? 'event' : p.action === 'vacate' ? 'out' : 'in', p.row, '', m ? stIdx(m[1]) : -1, p.status === 'exp' ? 'exp' : p.status === 'ann' ? 'i' : 'w', worstOf(src), src); }
    for (const s of FD.fedSpecialElections()) push(s.day, 'special', s.key, 'event', -1, '', stIdx(s.key.slice(2, 4)), 'i', gradeOf('people-fed', 'C120.sp'), sourceOf('people-fed', 'C120.sp'));
    for (const g of governorRows()) if (g.next) push(g.next.day, g.next.reelected ? 'govterm' : 'gov', 'G:' + U(g.st), g.next.reelected ? 'term' : 'in', g.next.gi, g.next.party, g.st, g.next.dateStatus, 't', SS(g.next.reelected ? 'gov.re' : 'gov.el'));
    for (const o of SP.incomingOfficers()) push(o.start, 'officer', `${o.kind}O:${U(o.st)}`, 'in', giOfState(o.person), stPar(o.party), o.st, o.dateStatus, 't', SS('inc'));
    const ch = SP.stateChambers(); for (const l of legLeaders()) if (l.start > HOLDERS_DAY) push(l.start, 'leader', `${l.role}:${U(ch[l.chamber].st)}-${ch[l.chamber].kind}`, 'in', l.gi, '', ch[l.chamber].st, 'w', 't', SS('lead'));
    const ct = SP.cityHeads(); mayorRows().forEach((m, i) => { if (m.next && m.next.day > 0) push(m.next.day, 'mayor', 'M:' + ct[i].geoid, 'in', m.next.gi, m.next.party, m.st, ct[i].incoming?.source === 'w' ? 'w' : 'i', 't', SS('city')); });
    const KIND: Record<string, PendingRow['kind']> = { U: 'legseat', L: 'legseat', M: 'mayor', G: 'gov', CX: 'county', CJ: 'court', C: 'cabinet' };
    for (const v of vacated()) if (!out.some((r) => r.key === v.term.code && r.act === 'in' && r.day <= v.day)) push(v.day, KIND[v.term.code.slice(0, v.term.code.indexOf(':'))] ?? 'officer', v.term.code, 'out', v.gi, v.term.party, v.term.st, 'r', 'd', [...new Set([...v.next.src, ...v.term.src])]);
    const f = ruleCell(-1, 'fund.until'); if (f && typeof f.v === 'string') push(parseDay(f.v), 'fund', 'fund.until', 'event', -1, '', -1, 'w', f.grade, f.src);
    return out.sort((a, b) => a.day - b.day || (a.key < b.key ? -1 : a.key > b.key ? 1 : a.act < b.act ? 1 : -1));
  }).filter((r) => r.day >= startDay);
}

// ================================================================ 10. Települések

/** Egy település becsült 2024-es pártállása. */
export interface PlaceLean {
  /** Kétpárti logit (ln(D/R)) és arány (0–1) soronként; `NaN`: 25 000 fő alatti település, terület, vagy nincs adat. */
  logit: Float64Array; share: Float64Array;
  /** Az alap: 0 nincs, 1 a fő megye eredménye + társadalmi eltérés, 2 a várossal azonos megyék összege (New York City, eltérés nélkül). */
  basis: Uint8Array;
}
/** New York City öt megyéje: a város területe pontosan ezekből áll. */
const NYC = ['36005', '36047', '36061', '36081', '36085'];
/**
 * A legalább 25 000 lakosú települések becsült kétpárti pártállása 2024-ben, itt számolva: a fő megye 2024-es kétpárti logitja + Σ g_k · (z_település − z_megye), ahol `g` a pártállásmodell megyén belüli gradiense
 * (`leanWithinGradient`: a 2024-es megyei együtthatókból a körzeti eredményekhez kalibrálva). Hat dimenzió vesz részt (végzettség, fekete, spanyol ajkú, ázsiai, 65 év felettiek, jövedelem); a népsűrűség és az
 * amerikai indián arány a településekre nincs a csomagban, ezért ezek eltérése 0. Hiányzó jövedelemnél a jövedelmi tag is 0. A főváros a saját megyéje, ezért ott az eredmény a dokumentált. Pontossága gyenge: a település pontjára eső lap becslésétől átlagosan 6 százalékponttal tér el, kisebb elővárosokban 20 pont fölött is;
 * a több megyére kiterjedő városoknál csak a fő megye számít (Amarillo). Rangsorból a `placeIsOverlay` sorokat ki kell hagyni. Becslés (`d`): dokumentált településszintű eredmény nincs a csomagban.
 */
export function placeLean(): PlaceLean {
  return once('plean', () => {
    const n = PL.placeCount(), m = PL.placeProfiledCount(), logit = new Float64Array(n).fill(NAN), basis = new Uint8Array(n), dims = LN.leanDims(), sc = LN.leanDimScale(), g = LN.leanWithinGradient(), cty = PL.placeCol('cty'), base = LN.leanCountyLogit(), nyc = PL.placeIndexByGeoid('3651000');
    const keys = dims.map((d) => PLACE_KEY[d as UN.ProfileKey]), cp = keys.map((k, j) => (k ? UN.profileColumn('cty', dims[j] as UN.ProfileKey) : null)), pp = keys.map((k) => (k ? PL.placeProfile(k) : null)), imp = new Map(LN.leanIncomeEstimates().map((r) => [r.row, r.inc]));
    const raw = (j: number, v: number): number => (dims[j] === 'inc' ? dlog(v) : v / 1000), v24 = LN.leanCountyVotes(2024);
    for (let i = 0; i < m; i++) {
      const c = cty[i];
      if (i === nyc) { let d = 0, r = 0; for (const id of NYC) { const k = ctyIdx(id); d += v24.d[k]; r += v24.r[k]; } logit[i] = dlog(d / r); basis[i] = 2; continue; }
      if (!Number.isFinite(base[c])) continue; let x = base[c];
      for (let j = 0; j < dims.length; j++) { const p = pp[j], q = cp[j]; if (!p || !q || p[i] < 0) continue; let cv = q[c]; if (dims[j] === 'inc' && !(cv > 0)) cv = imp.get(c) ?? NAN; if (!Number.isFinite(cv) || (dims[j] === 'inc' && !(p[i] > 0))) continue; x += (g[j] * (raw(j, p[i]) - raw(j, cv))) / sc.sd[j]; }
      logit[i] = x; basis[i] = 1;
    }
    return { logit, share: logit.map((x) => 1 / (1 + dexp(-x))), basis };
  });
}
