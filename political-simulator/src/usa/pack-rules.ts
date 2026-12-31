/**
 * rules.json olvasója: az Egyesült Államok szövetségi, tagállami és helyi intézményi szabályai rövid kódokkal és számokkal
 * (építő: tools/data/us/build-rules.mjs, leírás: tools/data/us/README-rules.md).
 *
 * Három réteg:
 *  1. kulcskatalógus – `RULE_KEYS` (tagállami kulcsok) és `FED_RULE_KEYS` (szövetségi kulcsok): magyar megnevezés, értéktípus, mértékegység vagy
 *     értéktartomány magyar címkékkel, alapérték. A két szint külön névtér, mert több kulcs mindkettőben szerepel (pl. `veto.override`, `fy.start`);
 *  2. cellák – tagállamonként (56 egység a közös sorrendben: 50 tagállam, Columbia kerület, 5 terület) és szövetségi szinten kulcsonként egy érték,
 *     bizonyítási betűvel, évjárattal és forrásazonosítókkal; mellettük dátumozott változáslisták a korábbi értékekkel (a történelmi kezdőpontokhoz);
 *  3. táblák – a szövetségi szabályok hivatkozásjegyzéke, az elnöki utódlás rendje, finanszírozási hézagok és leállások, az adósságplafon története,
 *     vétók, vitalezárások, vádemelési eljárások, a jelölési naptár 2012–2024, az FEC előválasztási napjai 2012–2026, az évtized közbeni új
 *     körzettérképek 2025–2026, a 2026-os intézményi népszavazások.
 *
 * Adatállapot (`RuleStatus`): `doc` dokumentált (a cella betűje `o` megnyitott hivatalos forrás vagy `c` másodlagos forrás erősíti meg), `est` nem igazolt
 * (`u` betű: a játék modellfeltevésként mutatja), `none` nincs dokumentált adat (a felület ezt írja ki: „nincs dokumentált adat”; az olvasó ilyenkor a
 * katalógus alapértékét adja), `na` a kulcs az egységben nem értelmezhető. A harmadlagos forrásból (Wikipedia, keresési összefoglaló) vett cella betűje
 * legfeljebb `c`, a forrás `kind` mezője `tertiary`; a gondozott gyűjteményé (congress-legislators) `academic`.
 * A dátumok napsorszámok (1970-01-01 = 0), ugyanúgy, mint a src/core/calendar.ts-ben. A visszafejtés az első használatkor történik; import idején nincs munka.
 */
import raw from '../../data/usa/rules.json' with { type: 'json' };
import type { IntCol, StrCol } from './pack.ts';
import { col, sourceKind, txt } from './pack.ts';

// ------------------------------------------------------------------ a fájl szerkezete

/** Forrásleírás a csomag fejlécében (`kind`: `official` hivatalos, `academic` gondozott vagy tudományos gyűjtemény, `tertiary` harmadlagos). */
export interface RulesSource { id: string; pub: string; title: string; url: string; got: string; lic: string; kind: string }
/**
 * A csomag fejléce: változat, állapotnap, források, státuszok (`doc` | `est` | `mixed`), megjegyzések. A státuszkulcsok: `st.<kulcs>` a tagállami,
 * `fed.<kulcs>` a szövetségi szabálykulcsokra, `ch.v` és `fch.v` a változáslistákra, a többi táblára `<tábla>.<oszlop>` vagy a tábla neve.
 */
export interface RulesMeta { v: number; asOf: string; sources: RulesSource[]; status: Record<string, string>; notes: string[] }

/** Cellatábla: kulcsonként egy sor; a tagállami táblában soronként 56 cella (kulcs-fő sorrend), a szövetségiben egy. */
export interface RuleCellTable {
  /** Csak a tagállami táblában: az 56 egység kétbetűs postai rövidítése a közös sorrendben; dokumentált. */
  u?: string[];
  /** A kulcsok a tábla sorrendjében. */
  keys: StrCol;
  /** Kulcsonként egy betű: `n` szám, `b` igen/nem (1/0), `e` felsorolás kódja, `x` szabad kód (dátumminta, körzetlista). */
  t: string;
  /** Kulcsonként a felsorolás megengedett kódjai szóközzel elválasztva (más típusnál üres). */
  dom: StrCol;
  /** Az értékek szövegként; üres, ahol nincs érték. Mértékegység és jelentés kulcsonként a katalógusban. */
  v: StrCol;
  /** Cellánként egy betű: `o` megnyitott hivatalos forrás, `c` másodlagos forrás erősíti meg, `u` nem igazolt, `-` nincs dokumentált adat, `n` nem értelmezhető. */
  p: string;
  /** Cellánként a forráscsoport sorszáma az `ss` listában (0 = nincs forrás). */
  s: IntCol;
  /** Csak a szövetségi táblában: az értéket igazoló előkészített szabályok azonosítói vesszővel elválasztva (az `ir` tábla `id` oszlopa). */
  r?: StrCol;
}
/** Változáslista: egy sor egy korábbi érték az [f, t) időszakban. */
export interface RuleChangeTable {
  /** A kulcs sorszáma a cellatábla `keys` oszlopában. */
  k: IntCol;
  /** Csak a tagállami listában: az egység sorszáma (0…55). */
  st?: IntCol;
  /** Az időszak kezdete ééééhhnn alakban; 0 = ismeretlen kezdet; 00 hónap vagy nap = a forrás csak évet vagy hónapot ad. */
  f: IntCol;
  /** Az időszak vége (az első nap, amikor már a következő érték érvényes) ugyanebben az alakban. */
  t: IntCol;
  /** A korábbi érték szövegként; üres = a korábbi érték nincs dokumentálva. */
  v: StrCol;
  /** Soronként a korábbi érték bizonyítási betűje (`o`, `c`, `u`). */
  p: string;
  /** Soronként a forráscsoport sorszáma az `ss` listában. */
  s: IntCol;
}
/** A szövetségi szabályok hivatkozásjegyzéke (52 sor; szöveg nélkül). Minden oszlop dokumentált. */
export interface InstRuleTable {
  /** Az előkészített szabály azonosítója. */
  id: StrCol;
  /** Témakör (angol kód, pl. impeachment, cloture, electoral_college). */
  topic: StrCol;
  /** Jogszabályi vagy forráshivatkozás (pl. „U.S. Const. art. I, §2, cl. 5”). */
  cit: StrCol;
  /** Soronként `1`, ha az elsődleges szöveget megnyitották, `0`, ha nem volt elérhető. */
  op: string;
  /** A forrás sorszáma a fejléc `sources` listájában. */
  s: IntCol;
}
/** Az elnökjelölő versenyek 2012–2024 (Wikipedia; harmadlagos forrásból dokumentált). 364 sor év, párt, nap, egység szerint rendezve. */
export interface NomTable {
  /** Év (2012, 2016, 2020, 2024). */
  y: IntCol;
  /** Soronként a párt: `D` demokrata, `R` republikánus. */
  pa: string;
  /** Az egység sorszáma (0…55); 56 = a külföldön élő demokraták szervezete. */
  st: IntCol;
  /** A verseny napja hhnn alakban (többnapos versenynél a kezdőnap); 0 = nincs nap (elmaradt vagy a forrás nem adja meg). */
  d: IntCol;
  /** Soronként a verseny fajtája: `P` előválasztás, `C` kaukusz, `V` konvenció, `X` elmaradt, `?` a forrás nem adja meg. */
  k: string;
  /** Soronként a részvétel köre: `c` zárt, `s` félig zárt, `o` nyílt, `e` félig nyílt, `-` a forrás nem adja meg. */
  ac: string;
  /** Küldöttek száma, fő; −1 = a forrás nem adja meg (nem kötelező erejű verseny). */
  del: IntCol;
  /** Soronként az egész egységre szóló küldöttek elosztása: `p` arányos, `w` a győztes mindent visz, `m` a győztes viszi a többséget, `n` nincs elosztás, `d` közvetlenül választott küldöttek, `-` nincs adat. */
  al: string;
  /** Soronként a körzeti küldöttek elosztása ugyanezekkel a kódokkal. */
  dl: string;
  /** Bejutási küszöb század százalékban (1500 = 15%); −1 = nincs vagy a forrás nem adja meg. */
  th: IntCol;
}
/** Az FEC elnöki előválasztási és kaukusznapjai (hivatalos; dokumentált): évenként 56 cella, hhnn alakban, 0 = nem volt ilyen verseny. */
export interface FecPresTable {
  /** Az évek (2012, 2016, 2020, 2024). */
  y: number[];
  /** Demokrata előválasztás napja. */
  pd: IntCol;
  /** Republikánus előválasztás napja. */
  pr: IntCol;
  /** Demokrata kaukusz vagy konvenció napja. */
  cd: IntCol;
  /** Republikánus kaukusz vagy konvenció napja. */
  cr: IntCol;
}
/** Az FEC kongresszusi előválasztási napjai (hivatalos; dokumentált): évenként 56 cella, hhnn alakban; 0 = nincs ilyen nap, −1 = az egység nem szerepel a táblában. */
export interface FecCongTable {
  /** Az évek (2012, 2014, … 2026). */
  y: number[];
  /** Az előválasztás napja. */
  p: IntCol;
  /** Az előválasztási második forduló napja („ha szükséges”). */
  r: IntCol;
  /** A több dátumú cellák további napjai: [év, egység, 0 előválasztás | 1 második forduló, hhnn, hatókör: `H` a képviselőházi helyek, `D` a körzetek egy része]. */
  x: [number, number, number, number, string][];
}
/** A törvényi adósságplafon története (OMB, Historical Tables 7.3; dokumentált), időrendben. */
export interface DebtTable {
  /** A törvény napja ééééhhnn alakban. */
  d: IntCol;
  /** A hatálybalépés napja ééééhhnn alakban; 0 = a törvény napja. */
  e: IntCol;
  /** A plafon tized milliárd dollárban; −1 = a plafon felfüggesztve, −2 = átmeneti mentesítés (a korábbi plafon érvényes). */
  l: IntCol;
  /** Felfüggesztésnél az utolsó nap ééééhhnn alakban; különben 0. */
  u: IntCol;
}
/** Vétók elnöki időszakonként (szenátusi összesítés; dokumentált), darab. */
export interface VetoTable { f: IntCol; t: IntCol; reg: IntCol; pk: IntCol; ov: IntCol }
/** Vitalezárási indítványok kongresszusonként (szenátusi összesítés; dokumentált), darab; az első sor a `c0` sorszámú kongresszus. */
export interface ClotureTable { c0: number; filed: IntCol; votes: IntCol; inv: IntCol }
/** Szenátusi vádemelési eljárások (dokumentált): év, soronként a tisztség (`P` elnök, `J` bíró, `S` szenátor, `C` miniszter) és az eredmény (`g` elítélték, `a` felmentették, `r` lemondott, `d` megszüntették). */
export interface ImpeachTable { y: IntCol; o: string; r: string }
/** A 2026-os intézményi népszavazások (kutatási jegyzet; harmadlagos forrásból dokumentált). */
export interface MeasureTable {
  /** Az egység sorszáma. */
  st: IntCol;
  /** A szavazás napja ééééhhnn alakban. */
  d: IntCol;
  /** Kétbetűs témakód (`RULE_CODES_HU.measureTheme`). */
  th: StrCol;
  /** A kérdés megnevezése a tagállam neve nélkül (angol tulajdonnév). */
  nm: StrCol;
  /** Soronként `1` elfogadták, `0` elutasították. */
  ok: string;
  /** Az igen szavazatok aránya század százalékban tárolva (a visszafejtett érték százalék). */
  yes: IntCol;
  /** Soronként az eredet: `L` törvényhozás, `C` választói kezdeményezés, `A` kötelező időszakos kérdés, `V` törvény elleni népszavazás. */
  og: string;
  /** A megváltoztatott tagállami szabálykulcs, vagy üres. */
  rk: StrCol;
  /** A kulcs új értéke, vagy üres. */
  rv: StrCol;
}
/** A teljes csomag. */
export interface RulesPack {
  meta: RulesMeta;
  /** Tagállami cellák. */
  st: RuleCellTable;
  /** Forráscsoportok: [évjárat (év; 0 = nincs), a források sorszámai a fejléc `sources` listájában…]. */
  ss: number[][];
  /** Tagállami változáslista. */
  ch: RuleChangeTable;
  /** Szövetségi cellák. */
  fed: RuleCellTable;
  /** Szövetségi változáslista. */
  fch: RuleChangeTable;
  ir: InstRuleTable;
  /** Az elnöki utódlás rendje tisztségkódokkal (`SUCCESSION_HU`); dokumentált (3 U.S.C. §19). */
  succ: string[];
  nom: NomTable;
  fecp: FecPresTable;
  fecc: FecCongTable;
  debt: DebtTable;
  /** Finanszírozási hézagok (CRS; dokumentált): [pénzügyi év, első nap ééééhhnn | 0, a lezárás napja | 0, teljes napok, az érintett rendes előirányzati törvények száma | −1]. */
  gaps: number[][];
  /** Leállások (Wikipedia; harmadlagos forrásból dokumentált): [év, napok, `a` teljes | `p` részleges, kényszerszabadságra küldöttek száma | −1]. */
  shut: (number | string)[][];
  veto: VetoTable;
  clot: ClotureTable;
  imp: ImpeachTable;
  /** Évtized közbeni új kongresszusi térképek 2025–2026: [egység, az elfogadás napja ééééhhnn, rajzoló `L`/`C`/`J`, ok]. */
  maps: (number | string)[][];
  /** Meghiúsult vagy későbbre szóló újrarajzolási kísérletek 2025–2026: [egység, kimenet]. */
  mapTry: (number | string)[][];
  bm: MeasureTable;
}

const P = raw as unknown as RulesPack;
/** Az egységek száma a tagállami táblában. */
export const RULE_UNITS = 56;

// ------------------------------------------------------------------ kulcskatalógus

/** Szabályérték: szám vagy rövid kód. */
export type RuleValue = number | string;
/** Értéktípus: `n` szám, `b` igen/nem (1/0), `e` felsorolás kódja, `x` szabad kód. */
export type RuleType = 'n' | 'b' | 'e' | 'x';
/** Bizonyítási betű: `o` megnyitott hivatalos forrás, `c` másodlagos forrás erősíti meg, `u` nem igazolt. */
export type RuleProof = 'o' | 'c' | 'u';
/** Adatállapot: dokumentált, nem igazolt (modellfeltevés), nincs dokumentált adat, nem értelmezhető. */
export type RuleStatus = 'doc' | 'est' | 'none' | 'na';

/** A kulcsok csoportjai a felületen. */
export const RULE_GROUPS = {
  status: 'Jogállás', gov: 'Kormányzó', veto: 'Vétó', leg: 'Törvényhozás', exec: 'Választott tagállami tisztségek', court: 'Bíróságok',
  con: 'Alkotmány és közvetlen demokrácia', fin: 'Költségvetés és adók', elec: 'Választási rendszer', vote: 'A szavazás rendje', local: 'Megyék, városok, iskolakörzetek',
  cong: 'Kongresszus', pres: 'Elnök', ec: 'Elektori kollégium', amend: 'Alkotmánymódosítás', jud: 'Szövetségi bíróságok', nom: 'Elnökjelölés',
} as const;
export type RuleGroup = keyof typeof RULE_GROUPS;

/** Egy kulcs leírása. */
export interface RuleKeyDef {
  /** Magyar megnevezés. */
  hu: string;
  /** Értéktípus. */
  t: RuleType;
  /** Csoport (`RULE_GROUPS`). */
  grp: RuleGroup;
  /** Számnál a mértékegység magyarul. */
  unit?: string;
  /** Felsorolásnál: kód → magyar címke. */
  dom?: Record<string, string>;
  /** Alapérték: ezt adja az olvasó, ha a cellának nincs dokumentált értéke vagy nem értelmezhető (modellfeltevés, soha nem dokumentált adat). */
  def: RuleValue;
}
const N = (grp: RuleGroup, hu: string, unit: string, def: number): RuleKeyDef => ({ hu, t: 'n', grp, unit, def });
const B = (grp: RuleGroup, hu: string, def: 0 | 1): RuleKeyDef => ({ hu, t: 'b', grp, def });
const E = (grp: RuleGroup, hu: string, dom: Record<string, string>, def: string): RuleKeyDef => ({ hu, t: 'e', grp, dom, def });
const X = (grp: RuleGroup, hu: string, def: string): RuleKeyDef => ({ hu, t: 'x', grp, def });

/** A törtkódok magyar címkéje. */
export const RULE_FRACTION_HU: Record<string, string> = { '1/2': 'egyszerű többség', '3/5': 'háromötöd', '2/3': 'kétharmad', '3/4': 'háromnegyed' };
const FR = RULE_FRACTION_HU;
const TERM_LIMIT = { 0: 'nincs', t2: 'két ciklus', t3: 'három ciklus', t4: 'négy ciklus', t6: 'hat ciklus', c2: 'két egymást követő ciklus', c3: 'három egymást követő ciklus', c4: 'négy egymást követő ciklus',
  y12: 'tizenkét év a két házban együtt', y16: 'tizenhat év a két házban együtt' };
const OFFICE = { e: 'közvetlenül választott', l: 'a törvényhozás választja', a: 'kinevezett', x: 'nincs ilyen tisztség' };
const JUDGE_SEL = {
  gn: 'a kormányzó nevezi ki a jelölőbizottság listájáról', gnl: 'a kormányzó nevezi ki a jelölőbizottság listájáról, a törvényhozás jóváhagyásával',
  gne: 'a kormányzó nevezi ki a jelölőbizottság listájáról, a választott végrehajtó tanács jóváhagyásával', gl: 'a kormányzó nevezi ki a törvényhozás jóváhagyásával',
  ge: 'a kormányzó nevezi ki a választott végrehajtó tanács jóváhagyásával', gu: 'a kormányzó nevezi ki', np: 'pártjelölés nélküli választás', pe: 'pártalapú választás',
  la: 'a törvényhozás választja', re: 'megtartó szavazás', jn: 'a bírói jelölőbizottság nevezi ki', cs: 'a bíróság választja',
};
const PRIMARY = {
  o: 'nyílt', c: 'zárt', m: 'zárt, de a párt beengedheti a párton kívülieket', s: 'félig zárt (a párton kívüliek választhatnak pártot)', t2: 'közös előválasztás, az első két jelölt jut tovább',
  t4: 'közös előválasztás, az első négy jelölt jut tovább, rangsoros általános választással', j: 'minden jelölt egy listán, többségi szabállyal (louisianai rendszer)',
  b: 'vegyes listás előválasztás (a választó tisztségenként más párt jelöltjére is szavazhat)', pp: 'pártonkénti szavazólap, a részvételről a pártok döntenek',
  po: 'részben nyílt (a párthovatartozás az előválasztás napján módosítható)',
};
const PARTISAN = { n: 'pártjelölés nélküli', p: 'pártalapú', mn: 'többnyire pártjelölés nélküli', mp: 'többnyire pártalapú', m: 'vegyes' };
const DELEGATES = { p: 'arányos', w: 'a győztes mindent visz', m: 'a győztes viszi a többséget', x: 'a tagállami pártok döntenek' };

const ST_KEYS = {
  // ---- jogállás
  status: E('status', 'Jogállás', { s: 'tagállam', d: 'szövetségi kerület', t: 'terület' }, 's'),
  'status.cong': E('status', 'Képviselet a Kongresszusban', { v: 'szavazati jogú képviselők és szenátorok', d: 'szavazati jog nélküli küldött', r: 'szavazati jog nélküli állandó biztos', '0': 'nincs képviselet' }, 'v'),
  'status.pres': B('status', 'Elektorokat állít az elnökválasztáson', 1),
  // ---- kormányzó
  'gov.title': E('gov', 'A végrehajtó hatalom vezetője', { g: 'kormányzó', m: 'polgármester' }, 'g'),
  'gov.term': N('gov', 'A kormányzó hivatali ideje', 'év', 4),
  'gov.limit': E('gov', 'A kormányzó újraválaszthatósága', {
    0: 'nincs korlát', '1c': 'egy ciklus, közvetlenül nem választható újra', '2c': 'két egymást követő ciklus, négy év szünet után újra választható', '2a': 'összesen két ciklus',
    '2in12': 'két ciklus: tizenkét évből legfeljebb nyolc', '2in16': 'két ciklus: tizenhat évből legfeljebb nyolc', '2u': 'két ciklus (a forrás nem részletezi)' }, '2c'),
  'gov.cycle': E('gov', 'A kormányzóválasztás éve', { m: 'félidős években (2026, 2030)', p: 'elnökválasztási években (2028, 2032)', ob: 'az elnökválasztás előtti páratlan évben (2027, 2031)',
    oa: 'az elnökválasztás utáni páratlan évben (2025, 2029)', e2: 'kétévente, páros években' }, 'm'),
  'gov.lg': B('gov', 'Van kormányzóhelyettes', 1),
  'gov.lg.elect': E('gov', 'A kormányzóhelyettes megválasztása', { j: 'közös jelöléssel a kormányzóval', s: 'külön választják', x: 'a szenátus elnöke viseli a címet', n: 'nincs kormányzóhelyettes' }, 'j'),
  'gov.succ': E('gov', 'A kormányzó első utódja', { lg: 'a kormányzóhelyettes', ps: 'a szenátus elnöke', ss: 'a tagállam államtitkára', sp: 'a szenátus házelnöke' }, 'lg'),
  'gov.budget': E('gov', 'A kormányzó szerepe a költségvetés előkészítésében', { f: 'teljes felelősség', s: 'megosztott felelősség' }, 'f'),
  // ---- vétó
  'veto.item': B('veto', 'Tételes vétó', 1),
  'veto.item.amt': B('veto', 'Tételes vétó az előirányzati törvények összegeire', 1),
  'veto.item.lang': B('veto', 'Tételes vétó az előirányzati törvények szövegére', 0),
  'veto.amend': B('veto', 'Módosító javaslattal visszaküldhető törvény (módosító vétó)', 0),
  'veto.days': N('veto', 'A kormányzó határideje az ülésszak alatt', 'nap', 10),
  'veto.days.adj': N('veto', 'Határidő az ülésszak után (lejártával a javaslat aláírás nélkül törvény lesz)', 'nap', 10),
  'veto.pocket': B('veto', 'Zsebvétó (az ülésszak után aláírás nélkül elhal a javaslat)', 0),
  'veto.pocket.days': N('veto', 'A zsebvétó határideje az ülésszak után', 'nap', 10),
  'veto.override': E('veto', 'A vétó felülbírálásához szükséges többség mindkét házban', FR, '2/3'),
  'veto.override.base': E('veto', 'A felülbírálási többség alapja', { e: 'a megválasztott tagok', p: 'a jelen lévő tagok' }, 'e'),
  // ---- törvényhozás
  'leg.name': E('leg', 'A törvényhozás neve', { l: 'Legislature', ga: 'General Assembly', gc: 'General Court', la: 'Legislative Assembly', c: 'Council' }, 'l'),
  'leg.u.name': E('leg', 'A felsőház neve', { s: 'szenátus', l: 'Legislature (egykamarás)', c: 'Council (egykamarás)' }, 's'),
  'leg.l.name': E('leg', 'Az alsóház neve', { h: 'House of Representatives', a: 'Assembly', d: 'House of Delegates', ga: 'General Assembly' }, 'h'),
  'leg.uni': B('leg', 'Egykamarás törvényhozás', 0),
  'leg.np': B('leg', 'Pártjelölés nélkül választott törvényhozás', 0),
  'leg.u.seats': N('leg', 'A felsőház helyeinek száma', 'hely', 35),
  'leg.l.seats': N('leg', 'Az alsóház helyeinek száma', 'hely', 100),
  'leg.u.dist': N('leg', 'A felsőházi körzetek száma', 'körzet', 35),
  'leg.l.dist': N('leg', 'Az alsóházi körzetek száma', 'körzet', 100),
  'leg.u.term': N('leg', 'A felsőházi megbízatás hossza', 'év', 4),
  'leg.l.term': N('leg', 'Az alsóházi megbízatás hossza', 'év', 2),
  'leg.u.term2': B('leg', 'A felsőházban kétéves megbízatás is előfordul (a körzetek újrarajzolásához igazodva)', 0),
  'leg.u.stagger': E('leg', 'A felsőházi választások rendje', { h: 'kétévente a helyek fele', e2: 'kétévente minden hely', p: 'minden hely az elnökválasztási években', m: 'minden hely a félidős években',
    ob: 'minden hely az elnökválasztás előtti páratlan évben', 244: 'három csoport, tízévenként 2-4-4 éves megbízatások eltolva (Illinois)',
    a244: 'minden hely együtt, tízévenként 2-4-4 éves megbízatások, páros években (Minnesota)', o244: 'minden hely együtt, tízévenként 2-4-4 éves megbízatások, páratlan években (New Jersey)' }, 'h'),
  'leg.l.stagger': E('leg', 'Az alsóházi választások rendje', { e2: 'kétévente minden hely', m: 'minden hely a félidős években', ob: 'minden hely az elnökválasztás előtti páratlan évben',
    o2: 'kétévente minden hely, páratlan években', h: 'kétévente a helyek fele', p: 'minden hely az elnökválasztási években' }, 'e2'),
  'leg.limit.u': E('leg', 'Cikluskorlát a felsőházban', TERM_LIMIT, '0'),
  'leg.limit.l': E('leg', 'Cikluskorlát az alsóházban', TERM_LIMIT, '0'),
  'leg.limit.ret': B('leg', 'A törvényhozási cikluskorlát elérése után, kihagyással újra megválasztható (0 = a korlát egy életre szól)', 1),
  'leg.session': E('leg', 'Az ülésszakok rendje', { a: 'évente', b: 'kétéves ülésszak évenkénti ülésezéssel', o: 'kétévente' }, 'a'),
  'leg.sess.days': N('leg', 'A rendes ülésszak hosszának korlátja páratlan évben vagy általában (0 = nincs korlát)', 'nap', 0),
  'leg.sess.days2': N('leg', 'A rendes ülésszak hosszának korlátja páros évben, ha eltér', 'nap', 0),
  'leg.sess.unit': E('leg', 'Az ülésszakkorlát egysége', { c: 'naptári nap', l: 'ülésnap' }, 'c'),
  'leg.budget.vote': E('leg', 'A költségvetés elfogadásához szükséges többség', FR, '1/2'),
  'leg.tax.super': E('leg', 'Minősített többség az adóemeléshez', { 0: 'nincs', ...FR }, '0'),
  'leg.u.mmd': X('leg', 'A felsőházi körzetek szerkezete (körzetek száma x körzetenkénti helyek száma, szóközzel elválasztva; pl. 35x1 = 35 egyéni körzet)', ''),
  'leg.l.mmd': X('leg', 'Az alsóházi körzetek szerkezete (körzetek száma x körzetenkénti helyek száma, szóközzel elválasztva; pl. 30x2 = 30 kétmandátumos körzet)', ''),
  // ---- választott tagállami tisztségek
  'exec.ag': E('exec', 'A tagállami főügyész kiválasztása', OFFICE, 'e'),
  'exec.sos': E('exec', 'Az államtitkár kiválasztása', OFFICE, 'e'),
  'exec.treas': E('exec', 'A kincstárnok kiválasztása', OFFICE, 'e'),
  'exec.aud': E('exec', 'A számvevő kiválasztása', OFFICE, 'e'),
  'exec.comp': E('exec', 'A pénzügyi ellenőr kiválasztása', OFFICE, 'a'),
  'exec.edu': E('exec', 'Az oktatási vezető kiválasztása', OFFICE, 'a'),
  'exec.agri': E('exec', 'A mezőgazdasági biztos kiválasztása', OFFICE, 'a'),
  'exec.ins': E('exec', 'A biztosítási biztos kiválasztása', OFFICE, 'a'),
  'exec.labor': E('exec', 'A munkaügyi biztos kiválasztása', OFFICE, 'a'),
  'exec.util': E('exec', 'A közműfelügyeleti bizottság kiválasztása', OFFICE, 'a'),
  // ---- bíróságok
  'court.seats': N('court', 'A tagállami legfelsőbb bíróság bíráinak száma', 'fő', 7),
  'court.crim': N('court', 'A külön büntetőügyi legfelsőbb bíróság bíráinak száma (0 = nincs ilyen bíróság)', 'fő', 0),
  'court.term': N('court', 'A legfelsőbb bírósági megbízatás hossza (0 = nincs meghatározott ciklus)', 'év', 6),
  'court.tenure': E('court', 'A bírói megbízatás jellege', { t: 'meghatározott ciklus', a: '70 éves korig', l: 'élethosszig', i: 'első ciklus, utána 70 éves korig' }, 't'),
  'court.sel': E('court', 'A legfelsőbb bírósági bírák kiválasztása teljes ciklusra', JUDGE_SEL, 'gn'),
  'court.ret': E('court', 'A bírák megtartásának módja a ciklus végén', JUDGE_SEL, 're'),
  'court.vac': E('court', 'A megüresedett bírói hely betöltése', JUDGE_SEL, 'gn'),
  'court.basis': E('court', 'A bírák választási alapja', { sw: 'az egész tagállam', ds: 'körzetek', m: 'vegyes' }, 'sw'),
  'court.cj': E('court', 'A főbíró kiválasztása', { c: 'a bíróság választja', e: 'közvetlen választás', s: 'rangidősség', g: 'a kormányzó nevezi ki', j: 'a bírói jelölőbizottság', l: 'a törvényhozás' }, 'c'),
  'court.retire': N('court', 'Kötelező bírói nyugdíjkorhatár (0 = nincs)', 'életév', 0),
  'jud.ret': E('court', 'Megtartó bírói szavazások', { 0: 'nincs', a: 'csak a fellebbviteli bíróságokon', b: 'a fellebbviteli és az elsőfokú bíróságokon' }, '0'),
  'jud.ret.pct': N('court', 'A megtartáshoz szükséges igen arány', '%', 50),
  // ---- alkotmány és közvetlen demokrácia
  'const.year': N('con', 'A hatályos alkotmány elfogadásának éve', '', 0),
  'const.amends': N('con', 'Az elfogadott alkotmánymódosítások száma', 'db', 0),
  'amend.vote': E('con', 'A törvényhozás többsége alkotmánymódosítás javaslásához', { ...FR, x: 'a két házban eltérő (a szenátusban kétharmad, a képviselőházban többség)' }, '2/3'),
  'amend.sessions': E('con', 'Két egymást követő ülésszak szükséges a javaslathoz', { 0: 'nem', 1: 'igen', a: 'minősített többséggel egy ülésszak, egyszerű többséggel kettő' }, '0'),
  'amend.ratify': E('con', 'Az alkotmánymódosítás megerősítése népszavazáson', { m: 'a kérdésre szavazók többsége', e: 'a választáson szavazók többsége', eg: 'a kormányzóválasztáson szavazók többsége',
    p55: 'a kérdésre szavazók 55%-a', p60: 'a kérdésre szavazók 60%-a', p67: 'a kérdésre szavazók kétharmada', n: 'nem kell népszavazás',
    me60: 'a választáson szavazók többsége vagy a kérdésre szavazók 60%-a' }, 'm'),
  'init.con': E('con', 'Alkotmánymódosító választói kezdeményezés', { 0: 'nincs', d: 'közvetlen', i: 'közvetett (a törvényhozáson át)', b: 'közvetlen és közvetett', o: 'van, de nem alkalmazható' }, '0'),
  'init.stat': E('con', 'Törvényalkotó választói kezdeményezés', { 0: 'nincs', d: 'közvetlen', i: 'közvetett (a törvényhozáson át)', b: 'közvetlen és közvetett' }, '0'),
  'ref.veto': B('con', 'Elfogadott törvény ellen népszavazás kezdeményezhető', 0),
  'ref.leg': B('con', 'A törvényhozás népszavazásra bocsáthat törvényt', 0),
  'ref.con': B('con', 'A törvényhozás népszavazásra bocsáthat alkotmánymódosítást', 1),
  recall: B('con', 'Tagállami tisztségviselők visszahívhatók', 0),
  conv: B('con', 'Az alkotmány rendelkezik alkotmányozó gyűlésről', 1),
  'conv.vote': E('con', 'A törvényhozás többsége az alkotmányozó gyűlés összehívásához', FR, '2/3'),
  'conv.pop': E('con', 'Népszavazás az alkotmányozó gyűlés összehívásáról', { 0: 'nem kell', m: 'a kérdésre szavazók többsége', e: 'a választáson szavazók többsége', p67: 'a kérdésre szavazók kétharmada',
    me60: 'a választáson szavazók többsége vagy a kérdésre szavazók 60%-a' }, 'm'),
  'conv.period': N('con', 'Kötelező időszakos népszavazás az alkotmányozó gyűlésről (ennyi évente; 0 = nincs)', 'év', 0),
  'conv.q': N('con', 'Az időszakos kérdés legutóbbi feltevésének éve', '', 0),
  // ---- költségvetés és adók
  'fy.start': N('fin', 'A tagállami pénzügyi év kezdőhónapja', '. hónap', 7),
  'budget.cycle': E('fin', 'Költségvetési ciklus', { a: 'éves', b: 'kétéves' }, 'a'),
  'budget.bal': B('fin', 'Kiegyensúlyozott költségvetés követelménye', 1),
  'tax.inc': B('fin', 'Személyi jövedelemadó-bevétele van (2025-ös pénzügyi év)', 1),
  'tax.sales': B('fin', 'Általános forgalmiadó-bevétele van (2025-ös pénzügyi év)', 1),
  'tax.corp': B('fin', 'Társaságijövedelemadó-bevétele van (2025-ös pénzügyi év)', 1),
  'tax.inc.top': N('fin', 'A személyi jövedelemadó legfelső kulcsa', '%', 0),
  'tax.sales.rate': N('fin', 'A tagállami forgalmi adó kulcsa', '%', 0),
  'tax.corp.top': N('fin', 'A társasági jövedelemadó legfelső kulcsa', '%', 0),
  medicaid: B('fin', 'Kiterjesztette a Medicaid programot', 1),
  // ---- választási rendszer
  'ec.alloc': E('elec', 'Az elektorok elosztása', { w: 'a győztes mindent visz', d: 'kongresszusi körzetenként egy, a tagállami győztesnek kettő' }, 'w'),
  npv: B('elec', 'Tagja az országos népszavazati megállapodásnak (NPVIC)', 0),
  'prim.type': E('elec', 'Az előválasztás fajtája (tagállami tisztségek)', PRIMARY, 'o'),
  'prim.type.sen': E('elec', 'Az előválasztás fajtája (szövetségi szenátor)', PRIMARY, 'o'),
  'prim.type.house': E('elec', 'Az előválasztás fajtája (szövetségi képviselő)', PRIMARY, 'o'),
  'prim.reg': B('elec', 'A választók a regisztrációkor pártot jelölnek meg', 1),
  'prim.runoff': N('elec', 'Második forduló az előválasztáson, ha senki sem éri el ezt az arányt (0 = nincs)', '%', 0),
  'gen.runoff': N('elec', 'Második forduló az általános választáson, ha senki sem éri el ezt az arányt (0 = nincs)', '%', 0),
  'gen.runoff.scope': E('elec', 'Az általános választás második fordulójának köre', { sw: 'csak az egész tagállamban választott tagállami tisztségek', all: 'a törvényhozási és a kongresszusi helyek is' }, 'all'),
  'gen.runoff.wk': N('elec', 'Az általános választás második fordulója ennyi héttel később', 'hét', 4),
  rcv: E('elec', 'Rangsoros szavazás', { 0: 'nincs az egész tagállamra kiterjedő használat', s: 'az egész tagállamban használják', x: 'csak időközi választásokon', b: 'törvény tiltja' }, '0'),
  'prim.month.mid': N('elec', 'A kongresszusi előválasztás hónapja félidős évben (a 2026-os ciklus szerint)', '. hónap', 6),
  'prim.month.pres': N('elec', 'A kongresszusi előválasztás hónapja elnökválasztási évben (a 2024-es ciklus szerint)', '. hónap', 6),
  'recount.auto': E('elec', 'Automatikus újraszámlálás', { 0: 'nincs', t: 'csak szavazategyenlőségnél', m: 'százalékos különbség alatt', v: 'szavazatszámban megadott különbség alatt' }, '0'),
  'recount.pct': N('elec', 'Az automatikus újraszámlálás küszöbe (a különbség aránya)', '%', 0.5),
  'recount.req': E('elec', 'Kérhető újraszámlálás', { 0: 'nem kérhető', a: 'feltétel nélkül kérhető', m: 'csak szoros eredménynél kérhető', x: 'más módon korlátozott (bíróság dönt, vagy csak egyes választásokon)' }, 'a'),
  'recount.req.pct': N('elec', 'A kérhető újraszámlálás küszöbe (a különbség aránya)', '%', 0.5),
  'sen.vac': E('elec', 'Megüresedett szövetségi szenátori hely betöltése', { a: 'a kormányzó kinevez a következő általános választásig', x: 'kinevezés, majd előrehozott időközi választás', s: 'csak időközi választás' }, 'a'),
  'sen.vac.party': E('elec', 'A kinevezett szenátor pártkötöttsége', { 0: 'nincs megkötés', p: 'az előd pártjából', l: 'az előd pártjának háromfős listájáról', r: 'az előd pártjánál regisztrált választó' }, '0'),
  'leg.vac': E('elec', 'Megüresedett törvényhozási hely betöltése', { s: 'időközi választás', g: 'a kormányzó nevez ki', c: 'a megyei testület nevez ki', p: 'a párt nevez ki', k: 'a ház frakciója választ',
    h: 'a megyei testület nevez ki, majd választás' }, 's'),
  'red.cong': E('elec', 'A kongresszusi körzetek megrajzolója', { l: 'a törvényhozás', c: 'bizottság', 1: 'egyetlen körzet (nincs mit rajzolni)' }, 'l'),
  'red.leg': E('elec', 'A törvényhozási körzetek megrajzolója', { l: 'a törvényhozás', c: 'bizottság' }, 'l'),
  'red.mid': E('elec', 'Az évtized közbeni újrarajzolás tilalma', { 0: 'nincs ismert tilalom', tl: 'az alkotmány tiltja a törvényhozási körzeteknél', tb: 'az alkotmány tiltja a kongresszusi és a törvényhozási körzeteknél',
    jl: 'bírósági döntés tiltja a törvényhozási körzeteknél', jc: 'bírósági döntés tiltja a kongresszusi körzeteknél' }, '0'),
  // ---- a szavazás rendje
  avr: B('vote', 'Automatikus választói regisztráció', 0),
  sdr: B('vote', 'Aznapi regisztráció', 0),
  mail: E('vote', 'Levélszavazás', { a: 'minden választáson mindenki levélben kap szavazólapot', g: 'az általános választásokon mindenki levélben kap szavazólapot', n: 'nem mindenki kap levélben szavazólapot' }, 'n'),
  early: E('vote', 'Előzetes személyes szavazás', { y: 'van', n: 'nincs', x: 'csak indokkal vagy nincs' }, 'y'),
  vid: E('vote', 'Személyazonosítás a szavazáskor', { 0: 'nem kérnek igazolványt', n: 'fénykép nélküli igazolványt kérnek', p: 'fényképes igazolványt kérnek', sn: 'fénykép nélküli igazolvány kötelező',
    sp: 'fényképes igazolvány kötelező', pr: 'fényképes igazolvány kötelező (2026-os alkotmánymódosítás)' }, 'p'),
  odd: E('vote', 'Tagállami választások páratlan években', { 0: 'nincs', g: 'kormányzóválasztás', b: 'kormányzó- és törvényhozási választás' }, '0'),
  // ---- helyi szint
  'cty.unit': E('local', 'A megyei szintű egység', { c: 'megye (county)', b: 'borough', p: 'parish', x: 'megye önkormányzat nélkül', 0: 'nincs megyei szint' }, 'c'),
  'cty.body': E('local', 'A megyei testület neve', { bcc: 'Board of County Commissioners', bos: 'Board of Supervisors', cc: 'County Commission', 0: 'nincs', ccl: 'County Council', asm: 'Assembly',
    qc: 'Quorum Court', lc: 'Levy Court', cb: 'County Board', bc: 'Board of Commissioners', fc: 'Fiscal Court', pj: 'Police Jury', cbc: 'County Board of Commissioners', bcf: 'Board of Chosen Freeholders',
    clb: 'County Legislative Body', ct: 'Commissioners Court', aj: 'Assistant Judges', cbs: 'County Board of Supervisors' }, 'bcc'),
  'cty.exec': E('local', 'Választott megyei vezető', { a: 'minden megyében', s: 'egyes megyékben', 0: 'nincs', n: 'nincs megyei önkormányzat' }, '0'),
  'sheriff.sel': E('local', 'A seriff kiválasztása', { e: 'választott', x: 'választott, kivételekkel', 0: 'nincs seriff' }, 'e'),
  'sheriff.term': N('local', 'A seriff hivatali ideje', 'év', 4),
  'da.title': E('local', 'A helyi ügyész címe', { da: 'District Attorney', dag: 'District Attorney General', pa: 'Prosecuting Attorney', ca: 'County Attorney', cpa: 'County and Prosecuting Attorney',
    cp: 'County Prosecutor', sa: "State's Attorney", sta: 'State Attorney', ag: 'Attorney General', cwa: "Commonwealth's Attorney", cs: 'Circuit Solicitor' }, 'da'),
  'da.sel': E('local', 'A helyi ügyész kiválasztása', { e: 'választott', s: 'a tagállami főügyész jár el', a: 'kinevezett', m: 'vegyes' }, 'e'),
  'da.term': N('local', 'A helyi ügyész hivatali ideje', 'év', 4),
  'da.unit': E('local', 'Az ügyész illetékességi területe', { c: 'megye', j: 'bírósági körzet (judicial district)', r: 'bírósági kerület (judicial circuit)', s: 'az egész tagállam', d: 'ügyészi körzet',
    m: 'megye vagy több megye' }, 'c'),
  'sb.sel': E('local', 'Az iskolaszékek kiválasztása', { e: 'választott', x: 'többnyire választott', m: 'vegyes vagy polgármesteri irányítás', a: 'egyetlen tagállami iskolarendszer' }, 'e'),
  'sb.part': E('local', 'Az iskolaszéki választások pártjellege', PARTISAN, 'n'),
  'muni.part': E('local', 'A városi választások pártjellege', PARTISAN, 'n'),
  'muni.time': E('local', 'A városi választások időzítése', { o: 'páratlan évek novemberében', e: 'páros években, a tagállami választásokkal együtt', v: 'változó' }, 'v'),
  'twp.n': N('local', 'Községi (town és township) önkormányzatok száma (2012)', 'db', 0),
  'sd.n': N('local', 'Önálló iskolakörzeti önkormányzatok száma (2012)', 'db', 0),
  'sd.dep': N('local', 'Más önkormányzathoz tartozó iskolarendszerek száma (2012)', 'db', 0),
};
/** Tagállami szabálykulcs. */
export type StRuleKey = keyof typeof ST_KEYS;
/** A tagállami kulcsok katalógusa (kulcs → megnevezés, típus, tartomány, alapérték). */
export const RULE_KEYS: Record<StRuleKey, RuleKeyDef> = ST_KEYS;

const FED_KEYS = {
  // ---- Kongresszus
  states: N('cong', 'A tagállamok száma', 'db', 50),
  'house.size': N('cong', 'A képviselőház szavazati jogú helyeinek száma', 'hely', 435),
  'house.size.law': N('cong', 'A létszámot rögzítő törvény éve', '', 1929),
  'house.size.act': N('cong', 'A 435 fős létszámot először megállapító törvény éve', '', 1911),
  'house.deleg': N('cong', 'Szavazati jog nélküli küldöttek száma', 'fő', 6),
  'house.term': N('cong', 'A képviselői megbízatás hossza', 'év', 2),
  'senate.size': N('cong', 'A szenátus létszáma', 'fő', 100),
  'senate.term': N('cong', 'A szenátori megbízatás hossza', 'év', 6),
  'senate.classes': N('cong', 'Szenátusi osztályok száma (kétévente egy osztály helyeiről választanak)', 'db', 3),
  'senate.vac': E('cong', 'Megüresedett szenátori hely', { g: 'a kormányzó ideiglenesen kinevezhet, ha a tagállami törvényhozás megengedi' }, 'g'),
  'vp.tie': B('cong', 'Az alelnök szavazategyenlőségnél dönt a szenátusban', 1),
  quorum: E('cong', 'Határozatképesség a két házban', FR, '1/2'),
  expel: E('cong', 'Tag kizárásához szükséges többség', FR, '2/3'),
  'house.vac': E('cong', 'Megüresedett képviselőházi hely', { s: 'csak időközi választás' }, 's'),
  // ---- elnök
  'pres.term': N('pres', 'Az elnöki megbízatás hossza', 'év', 4),
  'pres.limit': N('pres', 'Ennyiszer választható meg az elnök', 'alkalom', 2),
  'pres.start': X('pres', 'Az elnöki megbízatás kezdőnapja (hh-nn)', '01-20'),
  'cong.start': X('cong', 'A kongresszusi megbízatás kezdőnapja (hh-nn)', '01-03'),
  'veto.override': E('pres', 'Az elnöki vétó felülbírálása mindkét házban', FR, '2/3'),
  'veto.days': N('pres', 'Az elnök határideje az aláírásra (vasárnapok nélkül)', 'nap', 10),
  'veto.pocket': B('pres', 'Zsebvétó (ha a Kongresszus elnapolása megakadályozza a visszaküldést)', 1),
  'impeach.house': E('cong', 'Vádemelés a képviselőházban', FR, '1/2'),
  'impeach.senate': E('cong', 'Elítélés a szenátusban (a jelen lévők aránya)', FR, '2/3'),
  confirm: E('cong', 'Kinevezések megerősítése a szenátusban', FR, '1/2'),
  treaty: E('cong', 'Szerződések jóváhagyása a szenátusban (a jelen lévők aránya)', FR, '2/3'),
  'cloture.leg': E('cong', 'A vita lezárása törvényjavaslatnál (az összes szenátor aránya)', FR, '3/5'),
  'cloture.nom': E('cong', 'A vita lezárása kinevezésnél', FR, '1/2'),
  'cloture.sc': E('cong', 'A vita lezárása legfelsőbb bírósági jelöltnél', FR, '1/2'),
  reconcile: E('cong', 'Költségvetési egyeztető törvény elfogadása a szenátusban', FR, '1/2'),
  'approps.n': N('cong', 'Rendes előirányzati törvények száma évente', 'db', 12),
  'budget.due': X('pres', 'Az elnöki költségvetési javaslat határideje (dátumminta)', 'feb-mon1'),
  'fy.start': N('cong', 'A szövetségi pénzügyi év kezdőhónapja', '. hónap', 10),
  // ---- alkotmánymódosítás
  'amend.prop': E('amend', 'Alkotmánymódosítás javaslása a Kongresszus mindkét házában', FR, '2/3'),
  'amend.conv': E('amend', 'Alkotmányozó konvenció összehívása (a tagállami törvényhozások aránya)', FR, '2/3'),
  'amend.ratify': E('amend', 'Megerősítés (a tagállamok aránya)', FR, '3/4'),
  amendments: N('amend', 'Az alkotmánykiegészítések száma', 'db', 27),
  'a25.vp': E('pres', 'Új alelnök megerősítése mindkét házban (25. kiegészítés)', FR, '1/2'),
  'a25.4': E('pres', 'Az elnök akadályoztatásának kimondása vita esetén, mindkét házban (25. kiegészítés)', FR, '2/3'),
  // ---- elektori kollégium
  'ec.size': N('ec', 'Az elektorok száma', 'fő', 538),
  'ec.maj': N('ec', 'A győzelemhez szükséges elektori szavazatok száma', 'db', 270),
  'ec.dc': N('ec', 'Columbia kerület elektorainak száma', 'fő', 3),
  'ec.cont.h': E('ec', 'Elektori többség híján az elnököt a képviselőház választja', { st: 'tagállamonként egy szavazattal' }, 'st'),
  'ec.cont.top': N('ec', 'A képviselőház a legtöbb elektori szavazatot kapott ennyi jelölt közül választ', 'fő', 3),
  'ec.cont.quorum': E('ec', 'Határozatképesség ilyenkor (a tagállamok aránya)', FR, '2/3'),
  'ec.cont.vp': N('ec', 'A szenátus ennyi jelölt közül választ alelnököt', 'fő', 2),
  'ec.day': X('ec', 'A választás napja (dátumminta)', 'nov-tue-after-mon1'),
  'ec.meet': X('ec', 'Az elektorok szavazásának napja (dátumminta)', 'dec-tue-after-wed2'),
  'ec.cert': N('ec', 'Az elektorok igazolásának határideje az elektorok ülése előtt', 'nap', 6),
  'ec.count': X('ec', 'Az elektori szavazatok megszámlálása a Kongresszusban (hh-nn)', '01-06'),
  'ec.object': E('ec', 'Kifogáshoz szükséges támogatás mindkét házban', { ...FR, '1/5': 'a tagok egyötöde', '1m': 'egy képviselő és egy szenátor' }, '1/5'),
  'ec.bind': E('ec', 'Az elektorok kötöttsége', { b: 'a tagállamok kötelezhetik az elektorokat' }, 'b'),
  'npv.members': N('ec', 'Az országos népszavazati megállapodás (NPVIC) tagjainak száma', 'db', 19),
  'npv.ev': N('ec', 'Az NPVIC tagjainak elektori szavazatai', 'db', 222),
  'npv.need': N('ec', 'Az NPVIC hatálybalépéséhez szükséges elektori szavazatok', 'db', 270),
  // ---- szövetségi bíróságok
  'scotus.size': N('jud', 'A Legfelsőbb Bíróság bíráinak száma', 'fő', 9),
  'scotus.quorum': N('jud', 'A Legfelsőbb Bíróság határozatképessége', 'fő', 6),
  'judges.tenure': E('jud', 'A szövetségi bírák megbízatása', { l: 'kifogástalan magatartás idejére (élethosszig)' }, 'l'),
  // ---- költségvetés a kezdőnapon
  'debt.limit': N('cong', 'A törvényi adósságplafon', 'milliárd dollár', 41104),
  'debt.susp': B('cong', 'Az adósságplafon fel van függesztve', 0),
  'fund.fy': N('cong', 'A folyó pénzügyi év', '', 2027),
  'fund.status': E('cong', 'A szövetségi kormány finanszírozása', { ok: 'egész évre elfogadott előirányzatok', cr: 'ideiglenes finanszírozás (átmeneti határozat)', lapse: 'finanszírozási hézag (leállás)' }, 'cr'),
  'fund.until': X('cong', 'Az ideiglenes finanszírozás lejárta (éééé-hh-nn)', '2027-03-19'),
  // ---- elnökjelölés
  'dnc.alloc': E('nom', 'A demokrata küldöttek elosztása', DELEGATES, 'p'),
  'dnc.thr': N('nom', 'A demokrata küldöttszerzés küszöbe', '%', 15),
  'dnc.auto1': B('nom', 'Az automatikus küldöttek szavaznak a demokrata konvenció első fordulójában', 0),
  'rnc.alloc': E('nom', 'A republikánus küldöttek elosztása', DELEGATES, 'x'),
};
/** Szövetségi szabálykulcs. */
export type FedRuleKey = keyof typeof FED_KEYS;
/** A szövetségi kulcsok katalógusa. */
export const FED_RULE_KEYS: Record<FedRuleKey, RuleKeyDef> = FED_KEYS;

/** A táblák kódjainak magyar címkéi. */
export const RULE_CODES_HU = {
  nomKind: { P: 'előválasztás', C: 'kaukusz', V: 'konvenció', X: 'elmaradt', '?': 'a forrás nem adja meg' },
  nomAccess: { c: 'zárt', s: 'félig zárt', o: 'nyílt', e: 'félig nyílt', '-': 'a forrás nem adja meg' },
  nomAlloc: { p: 'arányos', w: 'a győztes mindent visz', m: 'a győztes viszi a többséget', n: 'nincs elosztás', d: 'közvetlenül választott küldöttek', '-': 'a forrás nem adja meg' },
  mapBy: { L: 'a törvényhozás', C: 'bizottság', J: 'bíróság' },
  mapWhy: { l: 'önkéntes törvényhozási újrarajzolás', v: 'a választók népszavazáson hagyták jóvá', r: 'az alkotmány által előírt újrarajzolás', j: 'bíróság rendelte el',
    s: 'a Legfelsőbb Bíróság megsemmisítette a korábbi térképet', i: 'feloldott bírósági tilalom után' },
  mapTry: { r: 'elfogadták, de a választók népszavazáson elutasították', v: 'a választók jóváhagyták, de a tagállami legfelsőbb bíróság megsemmisítette', f: 'elakadt a törvényhozásban',
    a: 'nincs új térkép; jövőre szóló alkotmánymódosítás', j: 'bírósági úton nem jött létre új térkép', b: 'elbukott népszavazás' },
  measureTheme: { es: 'választási rendszer', cf: 'kampányfinanszírozás', cv: 'állampolgársághoz kötött szavazás', of: 'tisztségek', vi: 'személyazonosítás a szavazáskor', rc: 'visszahívás',
    rd: 'körzetrajzolás', bm: 'a népszavazások szabályai', je: 'bíróválasztás', ja: 'bírói kinevezések', js: 'a bírák kiválasztása', ju: 'igazságszolgáltatás', ip: 'a választói kezdeményezés szabályai',
    ap: 'az alkotmánymódosítás rendje', ts: 'minősített többség az adóknál', gp: 'kormányzói hatáskörök', tl: 'cikluskorlát', tr: 'átláthatóság', ps: 'előválasztási rendszer', vr: 'választói regisztráció',
    cc: 'alkotmányozó gyűlés', lg: 'törvényhozás', vt: 'a szavazati jog visszaállítása' },
  measureOrigin: { L: 'a törvényhozás bocsátotta népszavazásra', C: 'választói kezdeményezés', A: 'kötelező időszakos kérdés', V: 'törvény elleni népszavazás' },
  impeachOffice: { P: 'elnök', J: 'bíró', S: 'szenátor', C: 'miniszter' },
  impeachResult: { g: 'elítélték', a: 'felmentették', r: 'lemondott, az eljárás megszűnt', d: 'az eljárást megszüntették' },
  shutdownScope: { a: 'teljes', p: 'részleges' },
} as const;
/** Az elnöki utódlás tisztségkódjainak magyar megnevezése. */
export const SUCCESSION_HU: Record<string, string> = {
  vp: 'alelnök', spk: 'a képviselőház elnöke', ppt: 'a szenátus ideiglenes elnöke', state: 'külügyminiszter', treas: 'pénzügyminiszter', def: 'védelmi miniszter', ag: 'igazságügyi miniszter',
  int: 'belügyminiszter', agri: 'mezőgazdasági miniszter', comm: 'kereskedelmi miniszter', labor: 'munkaügyi miniszter', hhs: 'egészségügyi és szociális miniszter',
  hud: 'lakásügyi és városfejlesztési miniszter', dot: 'közlekedési miniszter', energy: 'energiaügyi miniszter', edu: 'oktatási miniszter', va: 'veteránügyi miniszter', dhs: 'belbiztonsági miniszter',
};

// ------------------------------------------------------------------ belső segédek

/** Napsorszám (1970-01-01 = 0); megegyezik a src/core/calendar.ts `dayOf` függvényével. */
function dayOf(y: number, m: number, d: number): number {
  const a = y - (m <= 2 ? 1 : 0), era = Math.floor(a / 400), yoe = a - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  return era * 146097 + yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy - 719468;
}
/** A napsorszám éve, hónapja, napja. */
function ymdOf(day: number): [number, number, number] {
  const z = day + 719468, era = Math.floor(z / 146097), doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100)), mp = Math.floor((5 * doy + 2) / 153), m = mp + (mp < 10 ? 3 : -9);
  return [yoe + era * 400 + (m <= 2 ? 1 : 0), m, doy - Math.floor((153 * mp + 2) / 5) + 1];
}
/** A hét napja (0 = vasárnap). */
const weekdayOf = (day: number): number => (((day + 4) % 7) + 7) % 7;
/** Az ééééhhnn szám napsorszáma; az ismeretlen (00) hónap vagy nap helyén az első áll. */
const numDay = (n: number): number => dayOf(Math.floor(n / 10000), Math.floor(n / 100) % 100 || 1, n % 100 || 1);
/** A hónap n-edik adott hétköznapja (n = 1…5; ha az ötödik nincs meg, az utolsó). */
function nthWeekday(y: number, m: number, wd: number, n: number): number {
  const first = dayOf(y, m, 1); let d = first + ((wd - weekdayOf(first) + 7) % 7) + (n - 1) * 7;
  while (ymdOf(d)[1] !== m) d -= 7;
  return d;
}

interface Cells { keys: string[]; idx: Map<string, number>; type: string; val: (RuleValue | null)[]; proof: string; ss: Float64Array; refs: string[] }
function decode(t: RuleCellTable, per: number): Cells {
  const keys = txt(t.keys), v = txt(t.v), val: (RuleValue | null)[] = new Array(keys.length * per).fill(null);
  for (let k = 0; k < keys.length; k++) {
    const num = t.t[k] === 'n' || t.t[k] === 'b';
    for (let j = 0; j < per; j++) { const i = k * per + j, p = t.p[i]; if (p !== '-' && p !== 'n') val[i] = num ? Number(v[i]) : v[i]; }
  }
  return { keys, idx: new Map(keys.map((k, i) => [k, i])), type: t.t, val, proof: t.p, ss: col(t.s), refs: t.r ? txt(t.r) : [] };
}
let stCells: Cells | undefined, fedCells: Cells | undefined;
const ST = (): Cells => (stCells ??= decode(P.st, RULE_UNITS));
const FED = (): Cells => (fedCells ??= decode(P.fed, 1));
function keyIndex(c: Cells, key: string): number { const i = c.idx.get(key); if (i === undefined) throw new Error('ismeretlen szabálykulcs: ' + key); return i; }
function unit(st: number): number { if (!Number.isInteger(st) || st < 0 || st >= RULE_UNITS) throw new RangeError('nincs ilyen egység: ' + st); return st; }
const srcIds = (set: number): string[] => P.ss[set].slice(1).map((j) => P.meta.sources[j].id);

// ------------------------------------------------------------------ fejléc, egységek

/** A csomag fejléce (források, státuszok, megjegyzések). */
export function rulesMeta(): RulesMeta { return P.meta; }
/** Egy forrás leírása az azonosítója alapján. */
export function ruleSource(id: string): RulesSource | undefined { return P.meta.sources.find((s) => s.id === id); }
/** Az 56 egység kétbetűs postai rövidítése a közös sorrendben (stage/spine.json): 50 tagállam és Columbia kerület FIPS-sorrendben, majd AS, GU, MP, PR, VI. */
export function ruleStates(): string[] { return P.st.u ?? []; }
/** Egy egység sorszáma a rövidítése alapján; −1, ha nincs ilyen. */
export function ruleStateIndex(usps: string): number { return ruleStates().indexOf(usps); }

// ------------------------------------------------------------------ cellák

/** Egy cella: érték, bizonyítási betű, állapot, évjárat, források. */
export interface RuleCell {
  /** A dokumentált vagy nem igazolt érték; `null`, ha nincs adat vagy a kulcs nem értelmezhető. */
  v: RuleValue | null;
  /** Bizonyítási betű; `null`, ha nincs érték. */
  proof: RuleProof | null;
  /** Adatállapot. */
  status: RuleStatus;
  /** Az érték évjárata (az az év, amelynek állapotát a forrás rögzíti); 0, ha nincs érték. */
  asOf: number;
  /** A források azonosítói (`ruleSource`); a nem igazolt cellánál üres lehet. */
  src: string[];
}
function cellAt(c: Cells, i: number): RuleCell {
  const p = c.proof[i];
  if (p === '-') return { v: null, proof: null, status: 'none', asOf: 0, src: [] };
  if (p === 'n') return { v: null, proof: null, status: 'na', asOf: 0, src: [] };
  const set = c.ss[i];
  return { v: c.val[i], proof: p as RuleProof, status: p === 'u' ? 'est' : 'doc', asOf: P.ss[set][0], src: srcIds(set) };
}

/**
 * Egy cella (`RuleCell`) vagy egy adott napi érték (`RuleAt`) forrásminősége a motor betűivel, a cella ELSŐ forrása szerint: az első az, amelyik az értéket kimondja, a többi csak ellenőrzés
 * (például a `prim.runoff` küszöbe a Wikipediából való, a FEC csak a pótválasztás napjait közli, ezért `t`). `o` megnyitott hivatalos forrás, `c` hivatalos forrásra
 * támaszkodó, de csak megerősített, vagy gondozott gyűjteményből (`academic`) való érték, `t` harmadlagos forrás (Wikipedia, Open States, keresési összefoglaló) mondja ki, `u` nem igazolt;
 * `null`, ha nincs dokumentált vagy nem igazolt érték (ilyenkor a katalógus alapértéke modellfeltevés).
 */
export function ruleGrade(c: { proof: RuleProof | null; src: string[] }): 'o' | 'c' | 't' | 'u' | null {
  if (c.proof === null) return null;
  if (c.proof === 'u') return 'u';
  const s = c.src.length ? ruleSource(c.src[0]) : undefined, k = s && sourceKind(s);
  return k === 'official' ? c.proof : k === 'academic' ? 'c' : 't';
}

/** A tagállami kulcsok a csomag sorrendjében. */
export function stRuleKeys(): StRuleKey[] { return ST().keys as StRuleKey[]; }
/** Tagállami kulcs-e a szöveg. */
export function isStRuleKey(k: string): k is StRuleKey { return Object.hasOwn(ST_KEYS, k); }
/** Tagállami cella teljes leírása (`st`: 0…55). */
export function stRuleCell(st: number, key: StRuleKey): RuleCell { const c = ST(); return cellAt(c, keyIndex(c, key) * RULE_UNITS + unit(st)); }
/** Tagállami szabály mai (2026. december 30-i állapotú) értéke; ha nincs dokumentált adat vagy a kulcs nem értelmezhető, a katalógus alapértéke. */
export function stRuleValue(st: number, key: StRuleKey): RuleValue { const c = ST(); return c.val[keyIndex(c, key) * RULE_UNITS + unit(st)] ?? ST_KEYS[key].def; }
/** Egy kulcs 56 értéke a közös sorrendben; `null`, ahol nincs érték. */
export function stRuleColumn(key: StRuleKey): (RuleValue | null)[] { const c = ST(), k = keyIndex(c, key) * RULE_UNITS; return c.val.slice(k, k + RULE_UNITS); }
/** Egy kulcs 56 bizonyítási betűje egy szövegben (`o`, `c`, `u`, `-` nincs adat, `n` nem értelmezhető). */
export function stRuleProofs(key: StRuleKey): string { const c = ST(), k = keyIndex(c, key) * RULE_UNITS; return c.proof.slice(k, k + RULE_UNITS); }

/** A szövetségi kulcsok a csomag sorrendjében. */
export function fedRuleKeys(): FedRuleKey[] { return FED().keys as FedRuleKey[]; }
/** Szövetségi kulcs-e a szöveg. */
export function isFedRuleKey(k: string): k is FedRuleKey { return Object.hasOwn(FED_KEYS, k); }
/** Szövetségi cella teljes leírása. */
export function fedRuleCell(key: FedRuleKey): RuleCell { const c = FED(); return cellAt(c, keyIndex(c, key)); }
/** Szövetségi szabály mai értéke (hiány esetén a katalógus alapértéke). */
export function fedRuleValue(key: FedRuleKey): RuleValue { const c = FED(); return c.val[keyIndex(c, key)] ?? FED_KEYS[key].def; }
/** Az értéket igazoló előkészített szövetségi szabályok azonosítói (`institutionalRules`). */
export function fedRuleRefs(key: FedRuleKey): string[] { const c = FED(), r = c.refs[keyIndex(c, key)]; return r ? r.split(',') : []; }

// ------------------------------------------------------------------ változáslisták és korábbi állapotok

/**
 * Egy korábbi érték a változáslistából. Ahol a forrás a változásnak csak az évét vagy a hónapját adja meg, ott az olvasó a megnevezett év (hónap) végéig
 * a korábbi értéket adja, pontatlan jelöléssel, és a következő év (hónap) első napjától az újat: a dokumentált változások túlnyomó részét az adott év
 * folyamán fogadták el, ezért az év első napján (a történelmi kezdőnapokon) még a korábbi érték volt érvényben.
 */
export interface RuleChange {
  /** A kulcs. */
  key: string;
  /** Az egység sorszáma; −1 = szövetségi. */
  st: number;
  /** Az időszak kezdete ééééhhnn alakban (0 = ismeretlen kezdet; 00 hónap vagy nap = a forrás csak évet vagy hónapot ad). */
  from: number;
  /** Az időszak vége ugyanebben az alakban (a változás napja, hónapja vagy éve). */
  to: number;
  /** A korábbi érték; `null` = nincs dokumentálva. */
  v: RuleValue | null;
  /** A korábbi érték bizonyítási betűje. */
  proof: RuleProof;
  /** Források. */
  src: string[];
  /** Az első nap (napsorszám), amelyre az olvasó ezt az értéket adja: pontos kezdetnél maga a nap, csak évre vagy hónapra ismert kezdetnél a következő év (hónap) első napja; ismeretlen kezdetnél −∞. */
  lo: number;
  /** Az első nap, amelyre az olvasó már a következő értéket adja (a végből ugyanígy számítva). */
  hi: number;
  /** A csak évre vagy hónapra ismert vég évének (hónapjának) első napja: ettől `hi`-ig az érték pontatlan; pontos végnél egyenlő `hi`-vel. */
  soft: number;
}
/** Egy határ két napja: [az első nap, amelytől az új érték biztosan érvényes, a pontatlan időszak első napja]. */
function bound(n: number): [number, number] {
  if (n === 0) return [-Infinity, -Infinity];
  const y = Math.floor(n / 10000), m = Math.floor(n / 100) % 100, d = n % 100;
  if (m === 0) return [dayOf(y + 1, 1, 1), dayOf(y, 1, 1)];
  if (d === 0) return [dayOf(m === 12 ? y + 1 : y, m === 12 ? 1 : m + 1, 1), dayOf(y, m, 1)];
  const x = dayOf(y, m, d);
  return [x, x];
}
function decodeChanges(t: RuleChangeTable, c: Cells): Map<number, RuleChange[]> {
  const k = col(t.k), st = t.st ? col(t.st) : null, f = col(t.f), to = col(t.t), v = txt(t.v), s = col(t.s), out = new Map<number, RuleChange[]>();
  for (let i = 0; i < k.length; i++) {
    const num = c.type[k[i]] === 'n' || c.type[k[i]] === 'b', [lo] = bound(f[i]), [hi, soft] = bound(to[i]), u = st ? st[i] : -1;
    const row: RuleChange = { key: c.keys[k[i]], st: u, from: f[i], to: to[i], v: v[i] === '' ? null : num ? Number(v[i]) : v[i], proof: t.p[i] as RuleProof, src: srcIds(s[i]), lo, hi, soft };
    const id = k[i] * 64 + (u < 0 ? 63 : u); let a = out.get(id); if (!a) out.set(id, (a = [])); a.push(row);
  }
  return out;
}
let stCh: Map<number, RuleChange[]> | undefined, fedCh: Map<number, RuleChange[]> | undefined;
const STCH = (): Map<number, RuleChange[]> => (stCh ??= decodeChanges(P.ch, ST()));
const FEDCH = (): Map<number, RuleChange[]> => (fedCh ??= decodeChanges(P.fch, FED()));

/** Egy szabály állapota egy adott napon. */
export interface RuleAt {
  /** Az érték: a változáslista dokumentált korábbi értéke, különben a mai cella értéke, ennek híján a katalógus alapértéke. */
  v: RuleValue;
  /**
   * Adatállapot az adott napra: `doc` csak akkor, ha az érték dokumentált, a nap nem esik csak évre vagy hónapra ismert változás évébe (hónapjába),
   * és az érték nem a mai cella visszavetítése az évjárata előtti időre; `est` a nem igazolt, a pontatlan dátumú és a visszavetített érték;
   * `none`, ha az időszakra nincs dokumentált érték (ilyenkor `v` a mai érték vagy az alapérték, modellfeltevésként); `na` nem értelmezhető.
   */
  status: RuleStatus;
  /** Hamis, ha a nap egy csak évre vagy hónapra ismert változás évébe (hónapjába) esik: `v` ilyenkor a korábbi érték, az új az `alt` mezőben áll. */
  exact: boolean;
  /** Pontatlan napon a változás utáni érték (ha dokumentált), különben `null`. */
  alt: RuleValue | null;
  /** Igaz, ha az érték a mai cella visszavetítése: a nap éve korábbi a cella évjáratánál, és a változáslista nem dokumentálja az időszakot. */
  back: boolean;
  /** Igaz, ha az érték a változáslista egy sorából való (nem a mai cellából). */
  hist: boolean;
  /** Az érték bizonyítási betűje (a változáslista sorából vagy a mai cellából); `null`, ha az értéknek nincs forrása (`none`, `na`: `v` csak alapérték vagy feltevés). */
  proof: RuleProof | null;
  /** Az érték forrásainak azonosítói (`ruleSource`); üres, ha nincs forrás. */
  src: string[];
  /** Az érték évjárata: a mai cellánál a cella évjárata, a változáslista soránál a lekérdezett nap éve; 0, ha nincs forrás. */
  asOf: number;
}
function valueAt(rows: RuleChange[] | undefined, cur: RuleCell, def: RuleValue, day: number): RuleAt {
  let hit: RuleChange | undefined, last: RuleChange | undefined, later = false;
  if (rows) for (const r of rows) {
    if (day >= r.lo && day < r.hi) hit = r; else if (r.hi <= day) { if (!last || r.hi > last.hi) last = r; } else later = true;
  }
  const fall = cur.v ?? def;
  if (hit) {
    const exact = day < hit.soft, to = hit.to, next = rows!.find((r) => r.from === to);
    const alt = exact ? null : next ? next.v : cur.v;
    if (hit.v === null) return { v: fall, status: 'none', exact, alt, back: false, hist: true, proof: null, src: [], asOf: 0 };
    return { v: hit.v, status: hit.proof === 'u' || !exact ? 'est' : 'doc', exact, alt, back: false, hist: true, proof: hit.proof, src: hit.src, asOf: ymdOf(day)[0] };
  }
  if (later) return { v: fall, status: 'none', exact: true, alt: null, back: false, hist: false, proof: null, src: [], asOf: 0 };
  const back = !last && cur.asOf > 0 && ymdOf(day)[0] < cur.asOf;
  return { v: fall, status: cur.status === 'doc' && back ? 'est' : cur.status, exact: true, alt: null, back, hist: false, proof: cur.proof, src: cur.src, asOf: cur.asOf };
}
/**
 * Tagállami szabály értéke egy adott napon (napsorszám), a változáslista alapján – a történelmi kezdőpontokhoz.
 * A lista csak a dokumentált változásokat tartalmazza: ahol egy kulcsnak nincs sora, ott a mai érték áll, az évjárata előtti napokra `back` jelzéssel.
 * Az alapértelmezett kezdőnaphoz (2027. január 1.) a mai cellákat (`stRuleValue`, `stRuleCell`) kell használni.
 */
export function stRuleAt(st: number, key: StRuleKey, day: number): RuleAt {
  const k = keyIndex(ST(), key);
  return valueAt(STCH().get(k * 64 + unit(st)), stRuleCell(st, key), ST_KEYS[key].def, day);
}
/** A csomag állapotnapjának pillanatképét leíró szövetségi kulcsok: korábbi évre nem vetíthetők vissza. */
const SNAPSHOT_KEYS: ReadonlySet<string> = new Set(['fund.fy', 'fund.status', 'fund.until', 'npv.members', 'npv.ev']);
/**
 * Szövetségi szabály értéke egy adott napon. Az adósságplafon két kulcsa (`debt.limit`, `debt.susp`) az OMB dokumentált történetéből áll elő (`debtLimitAt`):
 * felfüggesztés idején a `debt.limit` állapota `na`, az első törvény előtt `none`. A csomag állapotnapjának pillanatképét leíró kulcsok (`fund.fy`, `fund.status`,
 * `fund.until`, `npv.members`, `npv.ev`) az évjáratuk előtti napokra `none` állapotot adnak (nincs dokumentált adat; `v` ilyenkor csak a mai érték): a megállapodás
 * tagjai bármely napra a tagállami `npv` kulcs napra pontos változáslistájából számolhatók. A többi, változási sor nélküli kulcs a mai értéket adja `back` jelzéssel.
 */
export function fedRuleAt(key: FedRuleKey, day: number): RuleAt {
  if (key === 'debt.limit' || key === 'debt.susp') {
    const s = debtLimitAt(day), h = debtLimitHistory(), hist = day < h[h.length - 1].effective, cur = fedRuleCell(key);
    const known = key === 'debt.susp' ? s.suspended || s.limit !== null : s.limit !== null;
    const tail = { exact: true, alt: null, back: false, hist, proof: known ? cur.proof : null, src: known ? cur.src : [], asOf: known ? ymdOf(day)[0] : 0 };
    if (key === 'debt.susp') return { v: s.suspended ? 1 : 0, status: known ? 'doc' : 'none', ...tail };
    return { v: s.limit ?? fedRuleValue(key), status: known ? 'doc' : s.suspended ? 'na' : 'none', ...tail };
  }
  const a = valueAt(FEDCH().get(keyIndex(FED(), key) * 64 + 63), fedRuleCell(key), FED_KEYS[key].def, day);
  return a.back && SNAPSHOT_KEYS.has(key) ? { ...a, status: 'none', back: false, proof: null, src: [], asOf: 0 } : a;
}
/** A tagállami változáslista sorai (kulcs és egység szerint szűrhető), kulcs, egység, kezdet szerint rendezve. */
export function stRuleChanges(key?: StRuleKey, st?: number): RuleChange[] {
  const out: RuleChange[] = [];
  for (const a of STCH().values()) for (const r of a) if ((key === undefined || r.key === key) && (st === undefined || r.st === st)) out.push(r);
  return out;
}
/** A szövetségi változáslista sorai (kulcs szerint szűrhető). */
export function fedRuleChanges(key?: FedRuleKey): RuleChange[] {
  const out: RuleChange[] = [];
  for (const a of FEDCH().values()) for (const r of a) if (key === undefined || r.key === key) out.push(r);
  return out;
}

// ------------------------------------------------------------------ értékek megjelenítése és átváltása

/** A dátumminták magyar felirata. */
export const RULE_PATTERN_HU: Record<string, string> = {
  'nov-tue-after-mon1': 'a november első hétfőjét követő kedd', 'dec-tue-after-wed2': 'a december második szerdáját követő kedd',
  'dec-mon-after-wed2': 'a december második szerdáját követő hétfő', 'feb-mon1': 'február első hétfője',
};
const MONTHS_HU = ['január', 'február', 'március', 'április', 'május', 'június', 'július', 'augusztus', 'szeptember', 'október', 'november', 'december'];
/** Egy érték magyar felirata a kulcs leírása szerint (igen/nem, a felsorolás címkéje, szám mértékegységgel, dátumminta szöveggel). */
export function ruleLabel(def: RuleKeyDef, v: RuleValue): string {
  if (def.t === 'b') return Number(v) ? 'igen' : 'nem';
  if (def.t === 'e') return def.dom?.[String(v)] ?? String(v);
  if (def.t === 'n') { const n = String(v).replace('.', ','), u = def.unit ?? ''; return u === '' ? n : u.startsWith('.') || u === '%' ? n + u : n + ' ' + u; }
  const s = String(v);
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); if (m) return `${m[1]}. ${MONTHS_HU[Number(m[2]) - 1]} ${Number(m[3])}.`;
  m = /^(\d{2})-(\d{2})$/.exec(s); if (m) return `${MONTHS_HU[Number(m[1]) - 1]} ${Number(m[2])}.`;
  return RULE_PATTERN_HU[s] ?? s;
}
/** Törtkód számértéke (`'2/3'` → 0,666…); `NaN`, ha a kód nem tört (pl. `'1m'`, `'x'`, `'0'`). */
export function ruleFraction(code: RuleValue): number {
  const m = /^(\d+)\/(\d+)$/.exec(String(code));
  return m && Number(m[2]) > 0 ? Number(m[1]) / Number(m[2]) : NaN;
}
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
/**
 * Dátumkód napsorszáma a megadott évben. Kódok: `hh-nn` (rögzített nap), `éééé-hh-nn` (az év nem számít), `feb-mon1` (február első hétfője),
 * `nov-tue-after-mon1` (a november első hétfőjét követő kedd), `dec-tue-after-wed2` (a december második szerdáját követő kedd). Ismeretlen kódra `NaN`.
 */
export function ruleDate(code: RuleValue, year: number): number {
  const s = String(code);
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); if (m) return dayOf(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{2})-(\d{2})$/.exec(s); if (m) return dayOf(year, Number(m[1]), Number(m[2]));
  m = /^([a-z]{3})-([a-z]{3})(\d)$/.exec(s);
  if (m) { const mo = MONTHS.indexOf(m[1]), wd = WEEKDAYS.indexOf(m[2]); return mo < 0 || wd < 0 ? NaN : nthWeekday(year, mo + 1, wd, Number(m[3])); }
  m = /^([a-z]{3})-([a-z]{3})-after-([a-z]{3})(\d)$/.exec(s);
  if (m) { const mo = MONTHS.indexOf(m[1]), wd = WEEKDAYS.indexOf(m[2]), base = WEEKDAYS.indexOf(m[3]); if (mo < 0 || wd < 0 || base < 0) return NaN; return nthWeekday(year, mo + 1, base, Number(m[4])) + (((wd - base + 7) % 7) || 7); }
  return NaN;
}
/** Egy nap megfelelője egy másik évben: ugyanannak a hónapnak ugyanannyiadik ugyanolyan hétköznapja (ha az ötödik nincs meg, az utolsó). Modellszabály a jövőbeli naptárakhoz. */
export function sameWeekdayInYear(day: number, year: number): number {
  const [, m, d] = ymdOf(day);
  return nthWeekday(year, m, weekdayOf(day), Math.floor((d - 1) / 7) + 1);
}

// ------------------------------------------------------------------ szövetségi táblák

/** Egy előkészített szövetségi szabály hivatkozása. */
export interface InstRule { id: string; topic: string; citation: string; opened: boolean; src: string }
/** A szövetségi szabályok hivatkozásjegyzéke (52 sor): azonosító, témakör, jogszabályi hivatkozás, megnyitották-e az elsődleges szöveget, forrásazonosító. */
export function institutionalRules(): InstRule[] {
  const t = P.ir, id = txt(t.id), topic = txt(t.topic), cit = txt(t.cit), s = col(t.s);
  return id.map((x, i) => ({ id: x, topic: topic[i], citation: cit[i], opened: t.op[i] === '1', src: P.meta.sources[s[i]].id }));
}
/** Az elnöki utódlás rendje tisztségkódokkal (18 tisztség; feliratok: `SUCCESSION_HU`). */
export function successionOrder(): string[] { return P.succ; }

/** Finanszírozási hézag (CRS): pénzügyi év, első és lezáró nap (napsorszám; `null`, ha a forrás csak a hosszt adja), teljes napok, az érintett rendes előirányzati törvények száma a 12-ből (`null`, ha a forrás nem közli). */
export interface FundingGap { fy: number; from: number | null; to: number | null; days: number; bills: number | null }
/** A CRS összefoglalójában napra megadott finanszírozási hézagok az 1996-os pénzügyi évtől (8 sor; a forrás 1977 óta 23 hézagot számol, a többit nem részletezi). */
export function fundingGaps(): FundingGap[] {
  return P.gaps.map((g) => ({ fy: g[0], from: g[1] ? numDay(g[1]) : null, to: g[2] ? numDay(g[2]) : null, days: g[3], bills: g[4] < 0 ? null : g[4] }));
}
/** Leállás (Wikipedia): év, napok száma, kiterjedés (`a` teljes, `p` részleges), kényszerszabadságra küldöttek száma (`null`, ha a forrás nem adja meg). */
export interface Shutdown { year: number; days: number; scope: 'a' | 'p'; furloughed: number | null }
/** A kényszerszabadsággal járó leállások 1980-tól (13 sor; harmadlagos forrás, a napok számolása eltér a CRS teljes napjaitól). */
export function shutdowns(): Shutdown[] {
  return P.shut.map((s) => ({ year: Number(s[0]), days: Number(s[1]), scope: s[2] as 'a' | 'p', furloughed: Number(s[3]) < 0 ? null : Number(s[3]) }));
}

/** Az adósságplafon egy lépése: a törvény napja, a hatálybalépés napja (napsorszám), a fajta, a plafon milliárd dollárban (`null`, ha felfüggesztés vagy mentesítés), felfüggesztésnél az utolsó nap. */
export interface DebtStep { enacted: number; effective: number; kind: 'limit' | 'suspended' | 'exempt'; limit: number | null; until: number | null }
let debtSteps: DebtStep[] | undefined;
/** A törvényi adósságplafon története 1940-től (124 lépés, időrendben; OMB, dokumentált). */
export function debtLimitHistory(): DebtStep[] {
  if (!debtSteps) {
    const d = col(P.debt.d), e = col(P.debt.e), l = col(P.debt.l), u = col(P.debt.u);
    debtSteps = Array.from(d, (x, i) => ({ enacted: numDay(x), effective: numDay(e[i] || x), kind: l[i] === -1 ? 'suspended' : l[i] === -2 ? 'exempt' : 'limit',
      limit: l[i] < 0 ? null : l[i] / 10, until: u[i] ? numDay(u[i]) : null }));
  }
  return debtSteps;
}
/** Az adósságplafon állapota egy napon: a plafon milliárd dollárban (`null`, ha fel van függesztve, vagy a nap az első törvény előtti), a felfüggesztés ténye és utolsó napja. */
export interface DebtState { limit: number | null; suspended: boolean; until: number | null }
/** Az adott napon hatályos adósságplafon: a napig hatályba lépett lépések közül a legkésőbbi törvényé számít; az átmeneti mentesítések a plafont nem változtatják. */
export function debtLimitAt(day: number): DebtState {
  let cur: DebtStep | undefined;
  for (const s of debtLimitHistory()) if (s.kind !== 'exempt' && s.effective <= day) cur = s;
  if (!cur) return { limit: null, suspended: false, until: null };
  return cur.kind === 'suspended' ? { limit: null, suspended: true, until: cur.until } : { limit: cur.limit, suspended: false, until: null };
}

/** Vétók egy elnöki időszakban (a szenátus összesítése): kezdő és záró év, rendes vétók, zsebvétók, felülbírált vétók száma. */
export interface VetoCount { from: number; to: number; regular: number; pocket: number; overridden: number }
/** Vétók elnöki időszakonként 1789-től (47 sor, időrendben). */
export function vetoCounts(): VetoCount[] {
  const t = P.veto, f = col(t.f), to = col(t.t), reg = col(t.reg), pk = col(t.pk), ov = col(t.ov);
  return Array.from(f, (x, i) => ({ from: x, to: to[i], regular: reg[i], pocket: pk[i], overridden: ov[i] }));
}
/** Vitalezárás egy kongresszusban: a kongresszus sorszáma, a benyújtott indítványok, a szavazások és a sikeres lezárások száma. */
export interface ClotureCount { congress: number; filed: number; votes: number; invoked: number }
/** Vitalezárási indítványok kongresszusonként a 65. kongresszustól (1917) a 119.-ig (55 sor). */
export function clotureCounts(): ClotureCount[] {
  const t = P.clot, filed = col(t.filed), votes = col(t.votes), inv = col(t.inv);
  return Array.from(filed, (x, i) => ({ congress: t.c0 + i, filed: x, votes: votes[i], invoked: inv[i] }));
}
/** Szenátusi vádemelési eljárás: a szenátus végső döntésének éve, a tisztség és az eredmény kódja (`RULE_CODES_HU.impeachOffice`, `impeachResult`). */
export interface ImpeachmentTrial { year: number; office: 'P' | 'J' | 'S' | 'C'; result: 'g' | 'a' | 'r' | 'd' }
/** A szenátus vádemelési eljárásai 1799-től (22 sor; nevek nélkül). */
export function impeachmentTrials(): ImpeachmentTrial[] {
  const y = col(P.imp.y);
  return Array.from(y, (x, i) => ({ year: x, office: P.imp.o[i] as ImpeachmentTrial['office'], result: P.imp.r[i] as ImpeachmentTrial['result'] }));
}

// ------------------------------------------------------------------ jelölési naptár és előválasztási napok

/** Egy elnökjelölő verseny (Wikipedia, 2012–2024). */
export interface NominatingContest {
  year: number; party: 'D' | 'R';
  /** Az egység sorszáma; 56 = a külföldön élő demokraták. */
  st: number;
  /** A verseny napja (napsorszám); `null`, ha elmaradt vagy nincs megadva. */
  day: number | null;
  /** Fajta: `P`, `C`, `V`, `X`, `?` (`RULE_CODES_HU.nomKind`). */
  kind: string;
  /** A részvétel köre (`RULE_CODES_HU.nomAccess`). */
  access: string;
  /** Küldöttek száma; `null`, ha a forrás nem adja meg. */
  delegates: number | null;
  /** Az egész egységre szóló és a körzeti küldöttek elosztása (`RULE_CODES_HU.nomAlloc`). */
  atLarge: string; district: string;
  /** Bejutási küszöb százalékban; `null`, ha nincs vagy nincs megadva. */
  threshold: number | null;
}
let nomRows: NominatingContest[] | undefined;
/**
 * Az elnökjelölő versenyek (364 sor: 2012 R, 2016 D és R, 2020 D és R, 2024 D és R), évre és pártra szűrhetően, nap szerint rendezve.
 * A 2020-as republikánus tábla hiányos (25 sor), a 2012-es demokrata naptár nincs meg. A jövőbeli ciklusok alapmintája a legutóbbi dokumentált ciklus
 * (2024) sora, a napot a `sameWeekdayInYear` vetíti át – az modellbecslés.
 */
export function nominatingContests(year?: number, party?: 'D' | 'R'): NominatingContest[] {
  if (!nomRows) {
    const t = P.nom, y = col(t.y), st = col(t.st), d = col(t.d), del = col(t.del), th = col(t.th);
    nomRows = Array.from(y, (x, i) => ({ year: x, party: t.pa[i] as 'D' | 'R', st: st[i], day: d[i] ? dayOf(x, Math.floor(d[i] / 100), d[i] % 100) : null, kind: t.k[i], access: t.ac[i],
      delegates: del[i] < 0 ? null : del[i], atLarge: t.al[i], district: t.dl[i], threshold: th[i] < 0 ? null : th[i] / 100 }));
  }
  return nomRows.filter((r) => (year === undefined || r.year === year) && (party === undefined || r.party === party));
}

/** Előválasztási napok állapota: `doc` az FEC dokumentált napja, `est` más ciklusból átvetített minta, `none` nincs adat. */
export type PrimaryStatus = 'doc' | 'est' | 'none';
/** Egy egység elnöki előválasztása és kaukusza egy párt számára (napsorszám vagy `null`). */
export interface PresidentialContestDates { primary: number | null; caucus: number | null; status: PrimaryStatus }
/**
 * Az FEC szerinti elnöki előválasztás és kaukusz (konvenció) napja egy egységben, egy pártnak. A 2012–2024 közötti elnökválasztási években dokumentált;
 * más elnökválasztási évre a legközelebbi dokumentált ciklus (2024 utánra a 2024-es, 2012 előttre a 2012-es) napjának megfelelő hétköznap (`est`);
 * nem elnökválasztási évre `none`.
 */
export function presidentialContestDates(st: number, year: number, party: 'D' | 'R'): PresidentialContestDates {
  const t = P.fecp, u = unit(st);
  if (year % 4 !== 0) return { primary: null, caucus: null, status: 'none' };
  const yi = t.y.indexOf(year), base = yi >= 0 ? yi : year > t.y[t.y.length - 1] ? t.y.length - 1 : 0, by = t.y[base];
  const p = col(party === 'D' ? t.pd : t.pr)[base * RULE_UNITS + u], c = col(party === 'D' ? t.cd : t.cr)[base * RULE_UNITS + u];
  const day = (x: number): number | null => { if (!x) return null; const d0 = dayOf(by, Math.floor(x / 100), x % 100); return yi >= 0 ? d0 : sameWeekdayInYear(d0, year); };
  return { primary: day(p), caucus: day(c), status: yi >= 0 ? 'doc' : 'est' };
}
/** Egy egység kongresszusi előválasztása: az előválasztás és a második forduló napja, valamint a több dátumú cellák további napjai (`scope`: `H` a képviselőházi helyek, `D` a körzetek egy része). */
export interface CongressionalPrimaryDates { primary: number | null; runoff: number | null; extra: { runoff: boolean; day: number; scope: 'H' | 'D' }[]; status: PrimaryStatus }
/**
 * Az FEC szerinti kongresszusi előválasztási nap egy egységben. 2012–2026 páros éveire dokumentált (`none`, ha az egység nem szerepel az FEC táblájában);
 * más páros évre a legközelebbi azonos fajtájú (félidős vagy elnökválasztási) dokumentált ciklus napjának megfelelő hétköznap (`est`); páratlan évre `none`.
 * Jövőbeli évnél, ha az azonos fajtájú utolsó ciklusban az egységnek nem volt előválasztása, de a legutóbbi dokumentált ciklusban (2026) volt, az utóbbi a minta
 * (Louisiana 2026-tól tart pártonkénti kongresszusi előválasztást).
 */
export function congressionalPrimaryDates(st: number, year: number): CongressionalPrimaryDates {
  const t = P.fecc, u = unit(st), n = t.y.length;
  if (year % 2 !== 0) return { primary: null, runoff: null, extra: [], status: 'none' };
  let yi = t.y.indexOf(year); const doc = yi >= 0;
  if (!doc) {
    const same = t.y.map((y, i) => [y, i]).filter(([y]) => y % 4 === year % 4);
    yi = (year > t.y[n - 1] ? same[same.length - 1] : same[0])[1];
    if (year > t.y[n - 1] && col(t.p)[yi * RULE_UNITS + u] === 0 && col(t.p)[(n - 1) * RULE_UNITS + u] > 0) yi = n - 1;
  }
  const by = t.y[yi], p = col(t.p)[yi * RULE_UNITS + u], r = col(t.r)[yi * RULE_UNITS + u];
  if (p < 0) return { primary: null, runoff: null, extra: [], status: 'none' };
  const day = (x: number): number | null => { if (x <= 0) return null; const d0 = dayOf(by, Math.floor(x / 100), x % 100); return doc ? d0 : sameWeekdayInYear(d0, year); };
  const extra = doc ? t.x.filter((x) => x[0] === year && x[1] === u).map((x) => ({ runoff: x[2] === 1, day: dayOf(year, Math.floor(x[3] / 100), x[3] % 100), scope: x[4] as 'H' | 'D' })) : [];
  return { primary: day(p), runoff: day(r), extra, status: doc ? 'doc' : 'est' };
}

// ------------------------------------------------------------------ 2025–2026: új térképek és népszavazások

/** Évtized közbeni új kongresszusi térkép: egység, az elfogadás (hatályba helyezés) napja, a rajzoló (`RULE_CODES_HU.mapBy`) és az ok (`mapWhy`). */
export interface MidDecadeMap { st: number; day: number; by: 'L' | 'C' | 'J'; why: string }
/** A 2025–2026-ban elfogadott és 2026 novemberében használt új kongresszusi térképek (9 tagállam, időrendben). */
export function midDecadeMaps(): MidDecadeMap[] {
  return P.maps.map((m) => ({ st: Number(m[0]), day: numDay(Number(m[1])), by: m[2] as 'L' | 'C' | 'J', why: String(m[3]) }));
}
/** A 2025–2026-os újrarajzolási kísérletek, amelyekből 2026-ra nem lett új térkép: egység és kimenet (`RULE_CODES_HU.mapTry`). */
export function mapAttempts(): { st: number; outcome: string }[] { return P.mapTry.map((m) => ({ st: Number(m[0]), outcome: String(m[1]) })); }

/** Egy 2026-os intézményi népszavazás. */
export interface RuleMeasure {
  /** Az egység sorszáma. */
  st: number;
  /** A szavazás napja (napsorszám). */
  day: number;
  /** Témakód (`RULE_CODES_HU.measureTheme`). */
  theme: string;
  /** A kérdés megnevezése a tagállam neve nélkül. */
  name: string;
  /** Elfogadták-e. */
  passed: boolean;
  /** Az igen szavazatok aránya százalékban, két tizedesre. */
  yes: number;
  /** Eredet (`RULE_CODES_HU.measureOrigin`). */
  origin: 'L' | 'C' | 'A' | 'V';
  /** A megváltoztatott tagállami szabálykulcs és új értéke; `null`, ha a népszavazás nem módosított szabálycellát. */
  ruleKey: StRuleKey | null; ruleValue: RuleValue | null;
}
/** A 2026-os intézményi tárgyú tagállami népszavazások (53 sor); a szabálycellát módosító elfogadott kérdések a kulccsal és az új értékkel. */
export function ruleMeasures2026(): RuleMeasure[] {
  const t = P.bm, st = col(t.st), d = col(t.d), th = txt(t.th), nm = txt(t.nm), yes = col(t.yes), rk = txt(t.rk), rv = txt(t.rv);
  return Array.from(st, (x, i) => {
    const key = isStRuleKey(rk[i]) ? rk[i] as StRuleKey : null, num = key !== null && (ST_KEYS[key].t === 'n' || ST_KEYS[key].t === 'b');
    return { st: x, day: numDay(d[i]), theme: th[i], name: nm[i], passed: t.ok[i] === '1', yes: Math.round(yes[i] * 100) / 100, origin: t.og[i] as RuleMeasure['origin'],
      ruleKey: key, ruleValue: key === null ? null : num ? Number(rv[i]) : rv[i] };
  });
}
