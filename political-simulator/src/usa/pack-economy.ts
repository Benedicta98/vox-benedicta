/**
 * economy.json olvasója (építő: tools/data/us/build-economy.mjs): tagállami gazdasági idősorok, ágazati szerkezet, friss helyzetkép,
 * tagállami és helyi közpénzügyek, adónemek és adókulcsok, a szövetségi költségvetés története, országos népesség-előreszámítás.
 *
 * Közös szabályok:
 *  - minden tagállami oszlop a közös gerinc 56 soros sorrendjében áll (50 tagállam és DC FIPS szerint, majd AS, GU, MP, PR, VI);
 *  - −1 = nincs dokumentált adat (a felület ezt „nincs dokumentált adat”-ként mutatja, a motor nem számol vele);
 *  - saját becslés nincs a fájlban; a közzétett becslések és előreszámítások jelölve vannak: a szövetségi költségvetés 2026–2027-es évei az
 *    OMB becslései (`fed.est` = 1), a népesség-előreszámítás (`proj`) a Census hivatalos vetítése; az arányok dokumentált számok hányadosai;
 *  - a visszafejtés az első használatkor történik (import idején nincs munka).
 */
import raw from '../../data/usa/economy.json' with { type: 'json' };
import type { IntCol } from './pack.ts';
import { col } from './pack.ts';

/** Forrásleírás a csomag fejlécében. */
export interface EconSource { id: string; pub: string; title: string; url: string; got: string; lic: string; kind: string }
/** A csomag fejléce: változat, állapotnap, források, oszloponkénti státusz, megjegyzések. */
/** `src`: oszlop → forrásazonosítók; egy oszlopra a leghosszabb illeszkedő előtag érvényes (lásd `economySourcesOf`). */
export interface EconMeta { v: number; asOf: string; sources: EconSource[]; status: Record<string, string>; src: Record<string, string[]>; notes: string[] }

/** Az éves tagállami sorok kulcsai. */
export type SeriesKey = 'gdp' | 'rgdp' | 'pci' | 'pop' | 'jobs' | 'tax';
/** Éves tagállami sorok; index = tagállam × n + (év − y0). */
export interface EconSeries {
  /** Az első év (1998). */
  y0: number;
  /** Az évek száma (28: 1998–2025). */
  n: number;
  /** Folyó áras GDP, millió USD (BEA SAGDP1); dokumentált. */
  gdp: IntCol;
  /** Reál GDP, 2017-es láncolt millió USD (BEA SAGDP1); dokumentált. */
  rgdp: IntCol;
  /** Egy főre jutó személyes jövedelem, USD (BEA SAINC1); dokumentált. */
  pci: IntCol;
  /** Évközepi népesség, fő (BEA SAINC1, a Census becslése); dokumentált. */
  pop: IntCol;
  /** Összes foglalkoztatás: teljes és részmunkaidős állások száma (BEA SAINC4); dokumentált. */
  jobs: IntCol;
  /** Tagállami adóbevétel a pénzügyi évben, millió USD (Census STC); DC-re csak 2025; dokumentált. */
  tax: IntCol;
  /** Országos sorok ugyanezekkel a kulcsokkal (n elem); az országos GDP a külföldi szövetségi tevékenységet is tartalmazza. */
  us: Record<SeriesKey, number[]>;
}
/** Ágazati megoszlás egy mutatóra: index = (tagállam × 9 + ágazat) × n + (év − y0). */
export interface EconSectorBlock {
  /** Az első év. */
  y0: number;
  /** Az évek száma. */
  n: number;
  /** Az ágazatcsoport aránya, 0,1 %; −1 = nincs adat vagy titkosított cella; dokumentált (hányados). */
  v: IntCol;
  /** Országos arányok, index = ágazat × n + (év − y0), 0,1 %. */
  us: number[];
}
export interface EconSectors {
  /** A kilenc ágazatcsoport kódja az oszlopok sorrendjében. */
  k: string[];
  /** A GDP megoszlása 1998–2025 (BEA SAGDP2); dokumentált. */
  g: EconSectorBlock;
  /** A foglalkoztatás megoszlása 2001–2022 (BEA CAEMP25N tagállami sorai; a tábla megszűnt); dokumentált. */
  e: EconSectorBlock;
  /** A foglalkoztatott lakosok megoszlása, ACS 2025; index = tagállam × 9 + ágazat, 0,1 %; dokumentált. */
  a: IntCol;
}
/** A friss helyzetkép oszlopai. */
export type NowKey = 'gq' | 'rq' | 'rpp' | 'rph' | 'tr' | 'mcaid' | 'mcare' | 'ss' | 'snap' | 'ui' | 'psl' | 'pst' | 'pbe' | 'pas' | 'og' | 'fg'
  | 'mhi' | 'une' | 'lfp' | 'pov' | 'gini' | 'mhv' | 'rent' | 'own' | 'unins' | 'govw' | 'spov' | 'spovc' | 'smhi' | 'spovn';
export interface EconNow {
  /** Folyó áras GDP, 2026. III. negyedév, évesített, millió USD (BEA SQGDP1); dokumentált. */
  gq: IntCol;
  /** Reál GDP, 2026. III. negyedév, évesített, 2017-es láncolt millió USD; dokumentált. */
  rq: IntCol;
  /** Regionális árparitás, összes tétel, 2025; 0,1 pont, ország = 1000 (BEA SARPP); dokumentált. */
  rpp: IntCol;
  /** Regionális árparitás, lakhatás, 2025; 0,1 pont; dokumentált. */
  rph: IntCol;
  /** Személyes folyó transzferek összesen, 2025, millió USD (BEA SAINC35); dokumentált. */
  tr: IntCol;
  /** Medicaid-juttatások, 2025, millió USD (szövetségi és tagállami rész együtt); dokumentált. */
  mcaid: IntCol;
  /** Medicare-juttatások, 2025, millió USD; dokumentált. */
  mcare: IntCol;
  /** Társadalombiztosítási (Social Security) juttatások, 2025, millió USD; dokumentált. */
  ss: IntCol;
  /** SNAP (élelmiszer-támogatás), 2025, millió USD; dokumentált. */
  snap: IntCol;
  /** Munkanélküli-biztosítási juttatások, 2025, millió USD; dokumentált. */
  ui: IntCol;
  /** A tagállami és helyi közalkalmazottak együttes bértömege, 2025, millió USD (BEA SAINC6N); dokumentált. */
  psl: IntCol;
  /** Ebből a tagállami kormányzat bértömege, millió USD; DE, DC, SD, WY: −1 (a BEA nem bontja meg); dokumentált. */
  pst: IntCol;
  /** A tagállami és helyi nyugdíjalapok kötelezettsége, 2025, millió USD (BEA SAINC70); dokumentált. */
  pbe: IntCol;
  /** A nyugdíjalapok eszközei, 2025, millió USD; a fedezettség pas / pbe; dokumentált. */
  pas: IntCol;
  /** Az olaj- és gázkitermelés aránya a GDP-ben, 2025; 0,01 %; dokumentált (hányados). */
  og: IntCol;
  /** A szövetségi kormányzat (polgári és katonai) aránya a GDP-ben, 2025; 0,01 %; dokumentált (hányados). */
  fg: IntCol;
  /** Háztartások mediánjövedelme, USD (ACS 2025, egyéves; Puerto Ricóra is); dokumentált. */
  mhi: IntCol;
  /** Munkanélküliségi ráta, 0,1 % (ACS 2025; nem a BLS hivatalos rátája); dokumentált. */
  une: IntCol;
  /** Munkaerő-piaci részvétel a 16 éves és idősebb népességben, 0,1 % (ACS 2025); dokumentált. */
  lfp: IntCol;
  /** Szegénységi ráta, 0,1 % (ACS 2025); dokumentált. */
  pov: IntCol;
  /** Gini-együttható × 1000 (ACS 2025); dokumentált. */
  gini: IntCol;
  /** A saját tulajdonú lakások mediánértéke, USD (ACS 2025); dokumentált. */
  mhv: IntCol;
  /** A bruttó lakbér mediánja, USD/hó (ACS 2025); dokumentált. */
  rent: IntCol;
  /** A saját tulajdonú lakásban élő háztartások aránya, 0,1 % (ACS 2025); dokumentált. */
  own: IntCol;
  /** Egészségbiztosítás nélküliek aránya, 0,1 % (ACS 2025); dokumentált. */
  unins: IntCol;
  /** A közszférában dolgozók aránya a foglalkoztatottak között, 0,1 % (ACS 2025); dokumentált. */
  govw: IntCol;
  /** Szegénységi ráta, minden életkor, 0,1 % (SAIPE 2025, modellalapú hivatalos becslés); dokumentált. */
  spov: IntCol;
  /** Gyermekszegénységi ráta (0–17 év), 0,1 % (SAIPE 2025); dokumentált. */
  spovc: IntCol;
  /** Háztartások mediánjövedelme, USD (SAIPE 2025); dokumentált. */
  smhi: IntCol;
  /** Szegénységben élők száma, fő (SAIPE 2025); dokumentált. */
  spovn: IntCol;
  /** Országos értékek ugyanezekkel a kulcsokkal, ahol a forrás közli (az ACS-oszlopokra nincs országos sor). */
  us: Partial<Record<NowKey, number>>;
}
/** A tagállami kormányzat pénzügyi oszlopai (millió USD, 2024-es pénzügyi év; DC és a területek: −1). */
export type FinStateKey = 'rev' | 'fed' | 'own' | 'tax' | 'exp' | 'igx' | 'dgx' | 'edu' | 'hed' | 'k12' | 'wel' | 'hos' | 'hea' | 'hwy' | 'pol' | 'cor' | 'int' | 'debt' | 'ret' | 'cap';
/** A helyi önkormányzatok együttes pénzügyi oszlopai (millió USD, 2024-es pénzügyi év; DC is; a területek: −1). */
export type FinLocalKey = 'rev' | 'fed' | 'sta' | 'tax' | 'ptx' | 'stx' | 'itx' | 'dgx' | 'edu' | 'wel' | 'hos' | 'hea' | 'hwy' | 'pol' | 'cor' | 'int' | 'debt';
/**
 * Közpénzügyek (Census, Annual Survey of State and Local Government Finances), minden oszlop millió USD és dokumentált.
 * Tagállami kormányzat (`s`): rev általános bevétel, fed szövetségi támogatás, own saját forrású általános bevétel, tax adók,
 * exp összes kiadás (biztosítási alapok nélkül), igx más kormányzatoknak átadott pénz, dgx közvetlen általános kiadás, ebből
 * edu oktatás (hed felsőoktatás, k12 köznevelés), wel szociális ellátás (a Medicaid kifizetéseivel), hos kórházak, hea egészségügy,
 * hwy utak, pol rendőrség, cor büntetés-végrehajtás, int adósságkamat; debt adósságállomány, ret nyugdíjkifizetés, cap beruházás.
 * Helyi önkormányzatok (`l`): rev, fed, sta a tagállamtól kapott támogatás, tax, ptx vagyonadó, stx általános forgalmi adó,
 * itx személyi jövedelemadó, dgx és a funkciók, int, debt.
 */
export interface EconFin {
  /** A pénzügyi év (2024). */
  fy: number;
  s: Record<FinStateKey, IntCol>;
  l: Record<FinLocalKey, IntCol>;
  /** Országos összegek, millió USD. */
  us: { s: Record<FinStateKey, number>; l: Record<FinLocalKey, number> };
}
/** Tagállami adóbevétel adócsoportonként (Census STC). */
export interface EconStc {
  /** A közölt pénzügyi évek (2000, 2008, 2016, 2020, 2024, 2025). */
  fy: number[];
  /** A tíz adócsoport kódja: vagyon-, általános forgalmi, üzemanyag-, alkohol- és dohány-, egyéb szelektív forgalmi adó, engedélyek, személyi jövedelem-, társasági nyereségadó, bányajáradék, egyéb. */
  k: string[];
  /** Millió USD; index = (tagállam × 10 + adócsoport) × 6 + év sorszáma; a nem kivetett adó 0; DC-re csak 2025; dokumentált. */
  v: IntCol;
  /** Országos összegek (50 tagállam), index = adócsoport × 6 + év sorszáma, millió USD. */
  us: number[];
  /** Az adónem megléte a 2025-ös táblában, bitek: `TAX_BIT`; −1 = nincs adat; a Census besorolása szerinti beszedés; dokumentált. */
  lev: number[];
}
/** Egy 2026-ban hatályos, dokumentált adókulcs. */
export interface Rate2026 {
  /** A tagállam sorszáma. */
  s: number;
  /** `i` = személyi jövedelemadó, `c` = társasági nyereségadó. */
  t: string;
  /** Alsó kulcs ezred százalékban; −1 = nincs dokumentálva, −2 = nincs ilyen adó. */
  lo: number;
  /** Felső kulcs ezred százalékban; −2 = nincs ilyen adó. */
  hi: number;
}
/** Adókulcsok ezred százalékban (12 300 = 12,3 %); −2 = a forrás szerint nincs ilyen adó, −1 = nincs dokumentált kulcs. Harmadlagos forrás (The Book of the States 2021). */
export interface EconRates {
  /** A kulcsok éve (2021). */
  yr: number;
  /** Személyi jövedelemadó, legalsó kulcs; dokumentált (2021). */
  il: number[];
  /** Személyi jövedelemadó, legfelső kulcs; dokumentált (2021). */
  ih: number[];
  /** Általános forgalmi adó tagállami kulcsa; dokumentált (2021). */
  sl: number[];
  /** Társasági nyereségadó, legalsó kulcs; dokumentált (2021). */
  cl: number[];
  /** Társasági nyereségadó, legfelső kulcs; dokumentált (2021). */
  ch: number[];
  /** 2026-ban hatályos, dokumentált értékek (IN, MT, NC, NJ; NH: az adó megszűnt). */
  r26: Rate2026[];
}
/** A szövetségi költségvetés oszlopai (millió USD, kivéve fte és defl). */
export type FedKey = 'rc' | 'ot' | 'dg' | 'dp' | 'gdp' | 'grants' | 'fte' | 'defl' | 'alw'
  | 'def' | 'intl' | 'sci' | 'ener' | 'natr' | 'agr' | 'comm' | 'tran' | 'cdev' | 'educ' | 'hlth' | 'mcar' | 'insec' | 'socs' | 'vet' | 'just' | 'ggov' | 'nint' | 'uor'
  | 'rin' | 'rco' | 'rsi' | 'rex' | 'rot' | 'dd' | 'dn' | 'mn' | 'mc';
/**
 * Szövetségi költségvetés pénzügyi évenként (OMB Historical Tables, 2027-es költségvetés). Vegyes státusz: a 2025-ig tartó évek
 * tények, a 2026–2027-es évek az OMB 2026. áprilisi becslései (`est` = 1). Oszlopok, millió USD:
 * rc bevétel, ot kiadás (egyenleg = rc − ot), dg bruttó adósság, dp a köz által birtokolt adósság (becslési évekre −1),
 * gdp a pénzügyi év GDP-je, grants támogatás a tagállamoknak és önkormányzatoknak;
 * funkciók: def védelem, intl külügy, sci tudomány és űrkutatás, ener energia, natr természeti erőforrások, agr mezőgazdaság,
 * comm kereskedelem és lakáshitel, tran közlekedés, cdev terület- és közösségfejlesztés, educ oktatás és képzés, hlth egészségügy,
 * mcar Medicare, insec jövedelembiztonság, socs társadalombiztosítás, vet veteránok, just igazságszolgáltatás, ggov általános
 * kormányzat, nint nettó kamat, uor fel nem osztott ellentételező bevételek, alw tartalék és kerekítés (a funkciók összege = ot);
 * bevételi források: rin személyi jövedelemadó, rco társasági adó, rsi társadalombiztosítási járulék, rex jövedéki adó, rot egyéb;
 * dd, dn diszkrecionális védelmi és nem védelmi kiadás, mn kötelező kiadás, mc ebből Medicaid;
 * fte a végrehajtó hatalom polgári létszáma, ezer fő (1981-től, előtte −1); defl GDP-árindex, 2017 = 10 000.
 * A funkciók és az alw oszlop negatív is lehet (ott nincs hiányjel).
 */
export interface EconFed {
  /** Az első pénzügyi év (1977). */
  y0: number;
  /** A pénzügyi évek száma (51: 1977–2027). */
  n: number;
  /** 1 = az OMB becslése (nem tényadat), 0 = tény. */
  est: number[];
  rc: IntCol; ot: IntCol; dg: IntCol; dp: IntCol; gdp: IntCol; grants: IntCol; fte: IntCol; defl: IntCol; alw: IntCol;
  def: IntCol; intl: IntCol; sci: IntCol; ener: IntCol; natr: IntCol; agr: IntCol; comm: IntCol; tran: IntCol; cdev: IntCol; educ: IntCol; hlth: IntCol; mcar: IntCol;
  insec: IntCol; socs: IntCol; vet: IntCol; just: IntCol; ggov: IntCol; nint: IntCol; uor: IntCol;
  rin: IntCol; rco: IntCol; rsi: IntCol; rex: IntCol; rot: IntCol; dd: IntCol; dn: IntCol; mn: IntCol; mc: IntCol;
}
/** Az előreszámítás éves oszlopai. */
export type ProjKey = 'tfr' | 'e0' | 'e0m' | 'e0f' | 'b' | 'd' | 'nim' | 'pop' | 'a0' | 'a1' | 'a2' | 'a3' | 'popHi' | 'popLo' | 'popZero' | 'bHi' | 'bLo' | 'bZero';
/**
 * Országos népesség-előreszámítás (Census Bureau, 2023 National Population Projections), 2023–2100. Hivatalos előreszámítás, nem tény:
 * a motor a rátákat használja, a szinteket nem. Éves oszlopok: tfr teljes termékenységi arányszám × 10 000; e0, e0m, e0f születéskor
 * várható élettartam (együtt, férfi, nő) × 10 év; b születések, d halálozások, nim nettó nemzetközi vándorlás, pop népesség (fő változat, fő);
 * a0, a1, a2 a 0–17, 18–64 és 65 éves vagy idősebb népesség, a3 ebből a 85 éves és idősebb (fő); popHi, popLo, popZero és bHi, bLo, bZero
 * a magas, az alacsony és a nulla bevándorlású változat népessége és születésszáma (ezekre a halálozás és a vándorlás nincs kiemelve).
 */
export interface EconProj {
  /** Az első év (2023). */
  y0: number;
  /** Az évek száma (78). */
  n: number;
  /** A 2022. július 1-jei bázisnépesség, fő. */
  pop22: number;
  tfr: IntCol; e0: IntCol; e0m: IntCol; e0f: IntCol; b: IntCol; d: IntCol; nim: IntCol; pop: IntCol; a0: IntCol; a1: IntCol; a2: IntCol; a3: IntCol;
  popHi: IntCol; popLo: IntCol; popZero: IntCol; bHi: IntCol; bLo: IntCol; bZero: IntCol;
  /** A korspecifikus ráták horgonyévei (2023, 2030, 2040, 2050, 2060, 2080, 2100). */
  ay: number[];
  /** Korspecifikus termékenységi ráta × 10 000 (szülés/nő/év), index = horgonyév × 41 + (kor − 14), 14–54 év; dokumentált előreszámítás. */
  asfr: IntCol;
  /** Korspecifikus halálozási ráta × 10 000, index = (nem × 7 + horgonyév) × 101 + kor; nem: 0 együtt, 1 férfi, 2 nő; 0–100 év; dokumentált előreszámítás. */
  asdr: IntCol;
}
export interface EconomyPack { meta: EconMeta; ser: EconSeries; sec: EconSectors; now: EconNow; fin: EconFin; stc: EconStc; rate: EconRates; fed: EconFed; proj: EconProj }

const P = raw as unknown as EconomyPack;
const NST = 56;

/** A csomag fejléce (források, státuszok, megjegyzések). */
export function economyMeta(): EconMeta { return P.meta; }
/**
 * Egy oszlop (pl. `ser.gdp`, `now.mhi`, `rate.il`, `fin.s.rev`) forrásazonosítói: a fejléc `src` táblájának leghosszabb illeszkedő előtagja.
 * A `rate.*` oszlopok forrása harmadlagos (`kind: 'tertiary'`), ezek hivatalos adatként nem mutathatók.
 */
export function economySourcesOf(column: string): string[] {
  let best = '';
  for (const k of Object.keys(P.meta.src)) if ((column === k || column.startsWith(k + '.')) && k.length > best.length) best = k;
  return best ? P.meta.src[best] : [];
}

// ---- éves tagállami sorok -------------------------------------------------------------------------------------------
/** Az éves sorok első éve és hossza. */
export function seriesYears(): { y0: number; n: number } { return { y0: P.ser.y0, n: P.ser.n }; }
/** Egy éves sor minden tagállamra: index = tagállam × n + (év − y0); −1 = nincs dokumentált adat. */
export function stSeries(k: SeriesKey): Float64Array { return col(P.ser[k]); }
/** Egy tagállam egy évi értéke; −1, ha nincs adat vagy az év a tartományon kívül esik. */
export function stSeriesAt(k: SeriesKey, st: number, year: number): number {
  const t = year - P.ser.y0; return st < 0 || st >= NST || t < 0 || t >= P.ser.n ? -1 : col(P.ser[k])[st * P.ser.n + t];
}
/** Az országos sor (n elem, y0-tól). */
export function usSeries(k: SeriesKey): number[] { return P.ser.us[k]; }

// ---- ágazati szerkezet ----------------------------------------------------------------------------------------------
/** A kilenc ágazatcsoport kódja: mezőgazdaság; bányászat és energia; építőipar; feldolgozóipar; kereskedelem és szállítás; információ, pénzügy és üzleti szolgáltatás; oktatás és egészségügy; szabadidő és egyéb szolgáltatás; kormányzat. */
export const ECON_SECTORS = ['agri', 'mining_energy', 'construction', 'manufacturing', 'trade_transport', 'info_fin_prof', 'edu_health', 'leisure_other', 'government'] as const;
export type EconSector = (typeof ECON_SECTORS)[number];
/** Az ágazatcsoportok magyar neve (a felület ezt mutatja). */
export const ECON_SECTOR_HU: Record<EconSector, string> = {
  agri: 'mezőgazdaság, erdészet, halászat', mining_energy: 'bányászat és energiaellátás', construction: 'építőipar', manufacturing: 'feldolgozóipar', trade_transport: 'kereskedelem és szállítás',
  info_fin_prof: 'információ, pénzügy, ingatlan és üzleti szolgáltatások', edu_health: 'oktatás és egészségügy', leisure_other: 'szabadidő, vendéglátás és egyéb szolgáltatások', government: 'kormányzat',
};
function share(b: EconSectorBlock, st: number, sec: number, year: number): number {
  const t = year - b.y0; return st < 0 || st >= NST || sec < 0 || sec >= 9 || t < 0 || t >= b.n ? -1 : col(b.v)[(st * 9 + sec) * b.n + t];
}
/** A GDP ágazati megoszlásának évei (1998–2025), illetve a foglalkoztatásé (2001–2022). */
export function sectorYears(kind: 'g' | 'e'): { y0: number; n: number } { const b = P.sec[kind]; return { y0: b.y0, n: b.n }; }
/** Egy ágazatcsoport aránya a tagállam GDP-jében, 0,1 %; −1 = nincs adat. */
export function gdpShare(st: number, sec: number, year: number): number { return share(P.sec.g, st, sec, year); }
/** Egy ágazatcsoport aránya a tagállam foglalkoztatásában (BEA, 2001–2022), 0,1 %; −1 = nincs adat vagy titkosított cella. */
export function empShare(st: number, sec: number, year: number): number { return share(P.sec.e, st, sec, year); }
/** Országos arány ugyanarra: `kind` = `g` (GDP) vagy `e` (foglalkoztatás); 0,1 %; −1 a tartományon kívül. */
export function usShare(kind: 'g' | 'e', sec: number, year: number): number { const b = P.sec[kind], t = year - b.y0; return sec < 0 || sec >= 9 || t < 0 || t >= b.n ? -1 : b.us[sec * b.n + t]; }
/** A foglalkoztatott lakosok megoszlása az ACS 2025 szerint (lakóhely szerint; a „government” itt csak a közigazgatás), 0,1 %; −1 = nincs adat. */
export function acsEmpShare(st: number, sec: number): number { return st < 0 || st >= NST || sec < 0 || sec >= 9 ? -1 : col(P.sec.a)[st * 9 + sec]; }

// ---- friss helyzetkép -----------------------------------------------------------------------------------------------
/** A helyzetkép egy oszlopa mind az 56 területre; −1 = nincs dokumentált adat. */
export function stNow(k: NowKey): Float64Array { return col(P.now[k]); }
/** Az országos érték, ha a forrás közli (különben undefined). */
export function usNow(k: NowKey): number | undefined { return P.now.us[k]; }

// ---- közpénzügyek ---------------------------------------------------------------------------------------------------
/** A pénzügyi táblák pénzügyi éve. */
export function finYear(): number { return P.fin.fy; }
/** A tagállami kormányzat egy pénzügyi oszlopa, millió USD; DC és a területek: −1. */
export function stFinState(k: FinStateKey): Float64Array { return col(P.fin.s[k]); }
/** A terület helyi önkormányzatainak együttes pénzügyi oszlopa, millió USD; a területek: −1 (DC teljes költségvetése itt van). */
export function stFinLocal(k: FinLocalKey): Float64Array { return col(P.fin.l[k]); }
/** Országos összegek, millió USD. */
export function usFin(): EconFin['us'] { return P.fin.us; }

// ---- adónemek és adókulcsok -----------------------------------------------------------------------------------------
/** A tíz adócsoport kódja a `stTax` sorrendjében. */
export const TAX_GROUPS = ['prop', 'gsal', 'fuel', 'sin', 'osel', 'lic', 'iinc', 'cinc', 'sev', 'oth'] as const;
export type TaxGroup = (typeof TAX_GROUPS)[number];
/** Az adócsoportok magyar neve. */
export const TAX_GROUP_HU: Record<TaxGroup, string> = {
  prop: 'vagyonadó', gsal: 'általános forgalmi adó', fuel: 'üzemanyagadó', sin: 'alkohol- és dohányadó', osel: 'egyéb szelektív forgalmi adók', lic: 'engedélyek és illetékek',
  iinc: 'személyi jövedelemadó', cinc: 'társasági nyereségadó', sev: 'bányajáradék', oth: 'egyéb adók',
};
/** A `taxLevied` bitjei. */
export const TAX_BIT = { sales: 1, income: 2, corporate: 4, property: 8, severance: 16 } as const;
/** Az adónemenkénti tábla pénzügyi évei. */
export function taxYears(): number[] { return P.stc.fy; }
/** Egy adócsoport bevétele a tagállamban, millió USD; −1 = nincs adat (nem közölt pénzügyi év, DC 2025 előtt, területek). */
export function stTax(st: number, group: number, fy: number): number {
  const t = P.stc.fy.indexOf(fy), n = P.stc.fy.length; return st < 0 || st >= NST || group < 0 || group >= 10 || t < 0 ? -1 : col(P.stc.v)[(st * 10 + group) * n + t];
}
/** Egy adócsoport országos bevétele (50 tagállam), millió USD; −1 a nem közölt évekre. */
export function usTax(group: number, fy: number): number { const t = P.stc.fy.indexOf(fy); return group < 0 || group >= 10 || t < 0 ? -1 : P.stc.us[group * P.stc.fy.length + t]; }
/** Az adónemek megléte a 2025-ös tagállami adótáblában (bitek: `TAX_BIT`); −1 = nincs adat. A Census besorolását követi. */
export function taxLevied(st: number): number { return P.stc.lev[st] ?? -1; }
/** A 2021-es adókulcsok és a 2026-os dokumentált értékek (ezred százalék; −2 = nincs ilyen adó, −1 = nincs dokumentált kulcs). */
export function taxRates(): EconRates { return P.rate; }

// ---- szövetségi költségvetés ----------------------------------------------------------------------------------------
/** A szövetségi tábla első pénzügyi éve és hossza. */
export function fedYears(): { y0: number; n: number } { return { y0: P.fed.y0, n: P.fed.n }; }
/** Egy oszlop minden pénzügyi évre (index = pénzügyi év − y0). */
export function fedCol(k: FedKey): Float64Array { return col(P.fed[k]); }
/** Egy pénzügyi év értéke; a tartományon kívül NaN (a −1 itt csak a dg, dp és fte oszlopban hiányjel). */
export function fedAt(k: FedKey, fy: number): number { const t = fy - P.fed.y0; return t < 0 || t >= P.fed.n ? NaN : col(P.fed[k])[t]; }
/** Igaz, ha a pénzügyi év adata az OMB becslése (2026–2027), nem tényadat. */
export function fedIsEstimate(fy: number): boolean { return P.fed.est[fy - P.fed.y0] === 1; }
/** Költségvetési egyenleg (bevétel − kiadás), millió USD; negatív = hiány. A becslési évekre a becsült bevétel és kiadás különbsége. */
export function fedBalance(fy: number): number { return fedAt('rc', fy) - fedAt('ot', fy); }

// ---- népesség-előreszámítás -----------------------------------------------------------------------------------------
/** Az előreszámítás első éve és hossza. */
export function projYears(): { y0: number; n: number } { return { y0: P.proj.y0, n: P.proj.n }; }
/** A 2022-es bázisnépesség (fő). */
export function projBase(): number { return P.proj.pop22; }
/** Egy éves oszlop (index = év − y0). */
export function projCol(k: ProjKey): Float64Array { return col(P.proj[k]); }
/** A korspecifikus ráták horgonyévei. */
export function projAnchors(): number[] { return P.proj.ay; }
/** Korspecifikus termékenységi ráták az `a`-adik horgonyévre: 41 elem (14–54 év), × 10 000. */
export function projAsfr(a: number): Float64Array { return col(P.proj.asfr).subarray(a * 41, a * 41 + 41); }
/** Korspecifikus halálozási ráták az `a`-adik horgonyévre: 101 elem (0–100 év), × 10 000; `sex`: 0 együtt, 1 férfi, 2 nő. */
export function projAsdr(sex: 0 | 1 | 2, a: number): Float64Array { const o = (sex * P.proj.ay.length + a) * 101; return col(P.proj.asdr).subarray(o, o + 101); }
