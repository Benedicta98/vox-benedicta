/**
 * Közös fogalmak: a pedagógiai tér dimenziói, képességek, jellemvonások, stílusok, tantervi területek, szakok, tanszékek, pályák.
 * A pedagógiai profil a GPS pártprofiljának mintájára tízdimenziós, 0…1 közötti vektor: négy irány-tengely (a térkép tengelyei)
 * és hat működési jellemző. A címkék modellcímkék: a szimuláció pillanatnyi állapotát írják le, nem egy intézmény önmeghatározását.
 */
import { clamp } from '../engine/index.ts';

// ---------------------------------------------------------------- pedagógiai tér
export const PDIMS = ['canon', 'integ', 'auton', 'creat', 'breadth', 'select', 'intl', 'tech', 'reform', 'colleg'] as const;
export type PDim = (typeof PDIMS)[number];
export const PD = Object.fromEntries(PDIMS.map((d, i) => [d, i])) as Record<PDim, number>;
export const NPD = PDIMS.length;
export const PAXES: PDim[] = ['canon', 'integ', 'auton', 'creat'];
export const PDIM: Record<PDim, { name: string; lo: string; hi: string; axis: boolean; note: string }> = {
  canon: { name: 'Repertoár', lo: 'kánonközpontú', hi: 'nyitott, kortárs', axis: true, note: 'a klasszikus törzsrepertoár elsőbbsége, illetve kortárs, régi és határterületi zene befogadása' },
  integ: { name: 'Tanítási mód', lo: 'elkülönített tárgyak', hi: 'integrált, repertoáralapú', axis: true, note: 'technika, elmélet és előadás külön tárgyként, illetve egy mű köré szervezve' },
  auton: { name: 'Tanár és hallgató', lo: 'mesterközpontú', hi: 'hallgatói önállóság', axis: true, note: 'a mester mintája és tekintélye, illetve a hallgató saját útja és döntései' },
  creat: { name: 'Alkotás', lo: 'reproduktív előadás', hi: 'rögtönzés és komponálás', axis: true, note: 'a leírt mű hű megszólaltatása, illetve rögtönzés, hangszerelés és saját mű' },
  breadth: { name: 'Pályakép', lo: 'szólista- és versenyközpontú', hi: 'sokoldalú pályák', axis: false, note: 'a versenyeredmény és a szólópálya elsőbbsége, illetve kamarazene, tanítás, közösségi és alkotói pályák egyenrangúsága' },
  select: { name: 'Szelektivitás', lo: 'széles hozzáférés', hi: 'elitképzés', axis: false, note: 'a felvétel szigora és a létszám szűkítése' },
  intl: { name: 'Nyitottság', lo: 'nemzeti iskola', hi: 'nemzetközi', axis: false, note: 'a saját hagyomány ápolása, illetve külföldi hallgatók, vendégtanárok és cserék' },
  tech: { name: 'Technológia', lo: 'hagyományos', hi: 'digitális', axis: false, note: 'felvétel, távoktatás, digitális kottatár és hangtechnika szerepe' },
  reform: { name: 'Reformkészség', lo: 'őrző', hi: 'megújító', axis: false, note: 'hajlandóság a tanterv és a módszerek megváltoztatására' },
  colleg: { name: 'Kollegialitás', lo: 'tekintélyelvű vezetés', hi: 'testületi döntés', axis: false, note: 'a döntések egy kézben, illetve a szenátus és a tanszékek bevonásával' },
};
/** Távolság két pedagógiai profil között a négy irány-tengelyen és a pályaképen (0 = azonos, 1 ≈ átellenes sarkok). */
export function pdist(a: readonly number[], b: readonly number[]): number {
  let s = 0; for (let i = 0; i < 5; i++) { const d = a[i] - b[i]; s += (i === 4 ? 0.6 : 1) * d * d; } return Math.sqrt(s / 4.6);
}
/** Rövid, semleges leírás a profilból, például „hagyományőrző mesteriskola” vagy „integrált alkotóműhely”. Modellcímke. */
export function plabel(v: readonly number[]): string {
  const c = v[PD.canon], g = v[PD.integ], a = v[PD.auton], k = v[PD.creat], b = v[PD.breadth];
  const mean = (c + g + a + k) / 4, tags: string[] = [];
  let core = k > 0.66 ? 'alkotóműhely' : g > 0.66 ? 'integrált műhely' : a < 0.34 && c < 0.42 ? 'mesteriskola' : b < 0.3 ? 'versenyműhely' : a > 0.66 ? 'hallgatóközpontú iskola' : '';
  if (!core) { // nincs kiugró vonás: a legnagyobb eltérés ad nevet
    const dev: [number, string, string][] = [[c - 0.5, 'kánonközpontú iskola', 'kortárs irányú iskola'], [g - 0.5, 'tantárgyakra tagolt iskola', 'integráló iskola'], [a - 0.5, 'mesterközpontú iskola', 'hallgatóközpontú iskola'], [k - 0.5, 'előadóképző iskola', 'alkotó szemléletű iskola'], [b - 0.5, 'szólistaképző iskola', 'sokoldalú képzés']];
    const top = dev.sort((x, y) => Math.abs(y[0]) - Math.abs(x[0]))[0]; core = Math.abs(top[0]) < 0.06 ? 'kiegyensúlyozott iskola' : top[0] < 0 ? top[1] : top[2];
  }
  if (mean < 0.36) tags.push('hagyományőrző'); else if (mean > 0.64) tags.push('megújító');
  if (c > 0.68 && !/alkotó|kortárs/.test(core)) tags.push('kortárs felé nyitott'); else if (c < 0.26 && !/mesteriskola|kánon/.test(core)) tags.push('kánonhű');
  if (b > 0.7 && !/sokoldalú/.test(core)) tags.push('sokoldalú'); else if (b < 0.3 && !/verseny|szólista/.test(core)) tags.push('szólistaképző');
  return [...tags.slice(0, 2), core].join(' ');
}
export const fmtDelta = (x: number): string => `${x >= 0 ? '+' : '−'}${Math.abs(Math.round(x * 100))}`;
export const c01 = (x: number): number => clamp(x, 0.02, 0.98);

// ---------------------------------------------------------------- személyek: képességek és jellemvonások
/** Időben fejlődő képességek (0…1). */
export const SKILLS = ['tech', 'mus', 'ai', 'creat', 'theory', 'ens', 'ped', 'lead', 'net'] as const;
export type Skill = (typeof SKILLS)[number];
export const SK = Object.fromEntries(SKILLS.map((d, i) => [d, i])) as Record<Skill, number>;
export const SKILL_HU: Record<Skill, string> = { tech: 'Hangszeres vagy énektechnika', mus: 'Zenei képesség', ai: 'Művészi intelligencia', creat: 'Kreativitás', theory: 'Elméleti tudás', ens: 'Kamarazenei készség', ped: 'Pedagógiai készség', lead: 'Vezetői képesség', net: 'Szakmai kapcsolatok' };
/** Jellemvonások (0…1); lassan változnak. Valós személynél mind semleges (0,5): a program nem állít jellemet valós emberről. */
export const TRAITS = ['amb', 'innov', 'trad', 'coop', 'drive', 'resil'] as const;
export type Trait = (typeof TRAITS)[number];
export const TR = Object.fromEntries(TRAITS.map((d, i) => [d, i])) as Record<Trait, number>;
export const TRAIT_HU: Record<Trait, string> = { amb: 'Szakmai ambíció', innov: 'Innovációs hajlandóság', trad: 'Hagyománytisztelet', coop: 'Együttműködési készség', drive: 'Szorgalom', resil: 'Terhelhetőség' };

/** Művészeti érdeklődés és repertoár: nyolc stíluskör; az egyéni érdeklődés és a világ trendje is ezekben mozog. */
export const STYLES = ['early', 'classic', 'romantic', 'modern', 'contemp', 'opera', 'folk', 'jazz'] as const;
export type Style = (typeof STYLES)[number];
export const STYLE_HU: Record<Style, string> = { early: 'régizene', classic: 'bécsi klasszika', romantic: 'romantika', modern: '20. századi modernség', contemp: 'kortárs zene', opera: 'opera és dal', folk: 'népzene, világzene', jazz: 'jazz, rögtönzött zene' };
export const NST = STYLES.length;

// ---------------------------------------------------------------- oktatás
/** A tanterv területei; a kreditarányok összege 1. */
export const AREAS = ['main', 'chamber', 'orch', 'theory', 'history', 'improv', 'comp', 'pedag', 'free'] as const;
export type Area = (typeof AREAS)[number];
export const AR = Object.fromEntries(AREAS.map((d, i) => [d, i])) as Record<Area, number>;
export const AREA_HU: Record<Area, string> = { main: 'Főtárgy (egyéni óra)', chamber: 'Kamarazene', orch: 'Zenekar, kórus', theory: 'Zeneelmélet, szolfézs', history: 'Zenetörténet, elemzés', improv: 'Improvizáció', comp: 'Zeneszerzés, hangszerelés', pedag: 'Pedagógia, módszertan', free: 'Szabadon választható' };
export const NAR = AREAS.length;
/** Egy területen töltött idő hatása a képességekre (sor: terület, oszlop: SKILLS sorrendje). Modellfeltevés. */
export const AREA_FX: Record<Area, number[]> = {
  //        tech  mus   ai    creat theory ens  ped   lead  net
  main:    [1.00, 0.70, 0.20, 0.05, 0.05, 0.00, 0.05, 0.00, 0.05],
  chamber: [0.25, 0.55, 0.20, 0.10, 0.05, 1.00, 0.05, 0.20, 0.30],
  orch:    [0.20, 0.30, 0.10, 0.00, 0.05, 0.70, 0.00, 0.10, 0.25],
  theory:  [0.00, 0.25, 0.45, 0.10, 1.00, 0.00, 0.10, 0.00, 0.00],
  history: [0.00, 0.20, 0.70, 0.05, 0.50, 0.00, 0.10, 0.00, 0.05],
  improv:  [0.20, 0.45, 0.35, 1.00, 0.30, 0.25, 0.10, 0.05, 0.05],
  comp:    [0.00, 0.30, 0.50, 0.90, 0.60, 0.05, 0.05, 0.05, 0.05],
  pedag:   [0.00, 0.10, 0.25, 0.10, 0.15, 0.10, 1.00, 0.30, 0.10],
  free:    [0.10, 0.20, 0.30, 0.30, 0.15, 0.15, 0.15, 0.15, 0.30],
};
export const PROGS = ['BA', 'MA', 'DLA'] as const;
export type Prog = (typeof PROGS)[number];
export const PROG_YEARS: Record<Prog, number> = { BA: 3, MA: 2, DLA: 3 };
export const PROG_HU: Record<Prog, string> = { BA: 'alapképzés', MA: 'mesterképzés', DLA: 'doktori képzés' };

// ---------------------------------------------------------------- szakok és tanszékek
export const MAJORS = ['piano', 'organ', 'harpsichord', 'harp', 'guitar', 'accordion', 'cimbalom', 'violin', 'viola', 'cello', 'bass', 'flute', 'oboe', 'clarinet', 'bassoon', 'sax', 'horn', 'trumpet', 'trombone', 'tuba', 'perc', 'voice', 'choir', 'conducting', 'composition', 'musicology', 'pedagogy', 'church', 'folk', 'jazz', 'early', 'pop', 'film'] as const;
export type Major = (typeof MAJORS)[number];
export const MAJOR_HU: Record<Major, string> = { piano: 'zongora', organ: 'orgona', harpsichord: 'csembaló', harp: 'hárfa', guitar: 'gitár', accordion: 'harmonika', cimbalom: 'cimbalom', violin: 'hegedű', viola: 'brácsa', cello: 'gordonka', bass: 'nagybőgő', flute: 'fuvola', oboe: 'oboa', clarinet: 'klarinét', bassoon: 'fagott', sax: 'szaxofon', horn: 'kürt', trumpet: 'trombita', trombone: 'harsona', tuba: 'tuba', perc: 'ütőhangszerek', voice: 'ének', choir: 'karvezetés', conducting: 'karmesterképzés', composition: 'zeneszerzés', musicology: 'zenetudomány', pedagogy: 'zenepedagógia', church: 'egyházzene', folk: 'népzene', jazz: 'jazz', early: 'régizene', pop: 'könnyűzene (pop, rock, elektronikus)', film: 'filmzene, alkalmazott zeneszerzés' };
/** A tanszékek alapkészlete (játékmodell). Egy intézmény ezek részhalmazával indul; új tanszék alapítható, meglévők összevonhatók, megszüntethetők. */
export interface DeptDef { id: string; name: string; majors: Major[]; fac: string; /** műfaji tanszék: az alapításáról a szavazók a szakmai profiljuk műfaji dimenziói szerint is döntenek */ genre?: 'jazz' | 'early' | 'pop' | 'film'; /** részesedés a hallgatói helyekből */ share: number; /** a tanszék jellegéből adódó eltolás a pedagógiai profilban */ lean: Partial<Record<PDim, number>>; /** mikortól jellemző (a korábbi kezdőpontokon nincs) */ from?: number }
export const DEPTS: DeptDef[] = [
  { id: 'key', name: 'Billentyűs Tanszék', majors: ['piano', 'organ', 'harpsichord', 'accordion'], fac: 'inst', share: 0.17, lean: { canon: -0.06, breadth: -0.08 } },
  { id: 'str', name: 'Vonós és Pengetős Tanszék', majors: ['violin', 'viola', 'cello', 'bass', 'harp', 'guitar', 'cimbalom'], fac: 'inst', share: 0.2, lean: { canon: -0.05, breadth: -0.04 } },
  { id: 'wnd', name: 'Fúvós és Ütőhangszeres Tanszék', majors: ['flute', 'oboe', 'clarinet', 'bassoon', 'horn', 'trumpet', 'trombone', 'tuba', 'perc', 'sax'], fac: 'inst', share: 0.17, lean: { breadth: 0.06 } },
  { id: 'voc', name: 'Ének és Opera Tanszék', majors: ['voice'], fac: 'voc', share: 0.1, lean: { auton: -0.05 } },
  { id: 'cnd', name: 'Karmester- és Karvezetőképző Tanszék', majors: ['conducting', 'choir'], fac: 'voc', share: 0.05, lean: { auton: -0.04 } },
  { id: 'cmp', name: 'Zeneszerzés Tanszék', majors: ['composition'], fac: 'theo', share: 0.04, lean: { canon: 0.22, creat: 0.3, auton: 0.1 } },
  { id: 'mus', name: 'Zenetudományi és Zeneelméleti Tanszék', majors: ['musicology'], fac: 'theo', share: 0.05, lean: { integ: -0.05, breadth: 0.1 } },
  { id: 'ped', name: 'Zenepedagógiai Tanszék', majors: ['pedagogy'], fac: 'theo', share: 0.08, lean: { breadth: 0.2, integ: 0.08, select: -0.12 } },
  { id: 'chm', name: 'Kamarazene Tanszék', majors: [], fac: 'inst', share: 0, lean: { breadth: 0.15, auton: 0.06 } },
  { id: 'chu', name: 'Egyházzene Tanszék', majors: ['church'], fac: 'voc', share: 0.03, lean: { canon: -0.12, creat: 0.08 } },
  { id: 'flk', name: 'Népzene Tanszék', majors: ['folk'], fac: 'open', share: 0.04, lean: { canon: 0.1, creat: 0.18, intl: -0.12 }, from: 1990 },
  { id: 'jaz', name: 'Jazz Tanszék', majors: ['jazz'], fac: 'open', share: 0.05, lean: { canon: 0.2, creat: 0.34, auton: 0.14 }, from: 1965, genre: 'jazz' },
  { id: 'ear', name: 'Régizene Tanszék', majors: ['early'], fac: 'open', share: 0.02, lean: { canon: 0.12, creat: 0.12, integ: 0.06 }, from: 1975, genre: 'early' },
  // A két alábbi tanszék egyetlen kezdőállapotban sincs jelen: csak a játék során, szenátusi döntéssel alapítható (lásd gov.ts, aiGenre).
  { id: 'pop', name: 'Könnyűzenei Tanszék', majors: ['pop'], fac: 'open', share: 0.04, lean: { canon: 0.2, creat: 0.25, breadth: 0.15 }, from: 1990, genre: 'pop' },
  { id: 'flm', name: 'Film- és Médiazene Tanszék', majors: ['film'], fac: 'theo', share: 0.03, lean: { canon: 0.18, creat: 0.3, tech: 0.25 }, from: 1995, genre: 'film' },
];
/**
 * Az első számú vezető megnevezése. Alapértelmezés a rektor; ahol a kutatási réteg a kezdőévre más korabeli címet dokumentál (igazgató, főigazgató, elnök, dékán),
 * ott a játék szövegei azt használják. A cím a játszma végéig az intézmény kezdőnapi megnevezése marad: a kezdés utáni valós címváltást a szimuláció nem veszi át.
 */
export const HEAD_FORMS: Record<string, { acc: string; va: string; nak: string; adj: string }> = {
  rektor: { acc: 'rektort', va: 'rektorrá', nak: 'rektorának', adj: 'rektori' }, igazgató: { acc: 'igazgatót', va: 'igazgatóvá', nak: 'igazgatójának', adj: 'igazgatói' },
  főigazgató: { acc: 'főigazgatót', va: 'főigazgatóvá', nak: 'főigazgatójának', adj: 'főigazgatói' }, elnök: { acc: 'elnököt', va: 'elnökké', nak: 'elnökének', adj: 'elnöki' }, dékán: { acc: 'dékánt', va: 'dékánná', nak: 'dékánjának', adj: 'dékáni' },
};
export const headOf = (i?: { head?: string } | null): string => (i?.head && HEAD_FORMS[i.head] ? i.head : 'rektor');
export const headForm = (i: { head?: string } | null | undefined, k: 'acc' | 'va' | 'nak' | 'adj'): string => HEAD_FORMS[headOf(i)][k];
export const capFirst = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
/** Az első számú vezető helyettesének megnevezése a vezető címéhez igazodik (az igazgató mellett igazgatóhelyettes, az elnök mellett alelnök áll); a terület a játék modelljének fogalma. */
const VICE_BASE: Record<string, string> = { rektor: 'rektorhelyettes', igazgató: 'igazgatóhelyettes', főigazgató: 'főigazgató-helyettes', elnök: 'alelnök', dékán: 'dékánhelyettes' }, VICE_AREA: Record<string, string> = { edu: 'oktatási', art: 'művészeti', intl: 'nemzetközi' };
export const viceBase = (i?: { head?: string } | null): string => VICE_BASE[headOf(i)];
export const viceTitle = (i: { head?: string } | null | undefined, area?: string): string => (area && VICE_AREA[area] ? `${VICE_AREA[area]} ${viceBase(i)}` : viceBase(i));
export const FACS: Record<string, string> = { inst: 'Hangszeres Kar', voc: 'Vokális és Karmesteri Kar', theo: 'Elméleti és Alkotóművészeti Kar', open: 'Nyitott Műfajok Kara' };
/** A szak melyik stíluskörökhöz húz (kiinduló érdeklődés). */
export const MAJOR_STYLE: Partial<Record<Major, Partial<Record<Style, number>>>> = { voice: { opera: 0.5 }, choir: { opera: 0.2, early: 0.15 }, church: { early: 0.45 }, folk: { folk: 0.7 }, jazz: { jazz: 0.7 }, early: { early: 0.7 }, harpsichord: { early: 0.5 }, organ: { early: 0.3 }, composition: { contemp: 0.4, modern: 0.2 }, cimbalom: { folk: 0.35 }, sax: { jazz: 0.3 }, perc: { contemp: 0.2 }, guitar: { early: 0.1 }, pop: { jazz: 0.25, folk: 0.1, contemp: 0.1 }, film: { contemp: 0.25, romantic: 0.12, modern: 0.1 } };
/** Oktatói fokozatok. */
export const RANKS = ['tanársegéd', 'adjunktus', 'egyetemi docens', 'egyetemi tanár', 'professor emeritus'];
/** Bérszorzók fokozatonként (az országos oktatói átlagbérhez). */
export const RANK_PAY = [0.62, 0.8, 1.05, 1.45, 0.5];

// ---------------------------------------------------------------- pályák
/** Művészi és szakmai életpályák; mindegyiknek saját sikermércéje van. `fit`: a képességek súlya (SKILLS sorrendje), `tr`: jellemvonások súlya. */
export interface PathDef { id: string; name: string; fit: number[]; tr: Partial<Record<Trait, number>>; /** mennyire függ az ismertségtől és a versenyeredménytől */ fame: number; /** hány ilyen hely jut egy végzős évfolyamra (arány) */ room: number; majors?: Major[]; not?: Major[] }
export const PATHS: PathDef[] = [
  //                                                        tech  mus   ai    creat theory ens  ped   lead  net
  { id: 'solo', name: 'szólista', fit: [0.34, 0.3, 0.12, 0.04, 0, 0.02, 0, 0, 0.18], tr: { amb: 0.5, resil: 0.3 }, fame: 0.9, room: 0.05, not: ['musicology', 'pedagogy', 'composition', 'conducting', 'choir', 'film'] },
  { id: 'orch', name: 'zenekari muzsikus', fit: [0.32, 0.2, 0.06, 0, 0.04, 0.3, 0, 0, 0.08], tr: { coop: 0.4, resil: 0.3 }, fame: 0.2, room: 0.2, not: ['piano', 'organ', 'voice', 'musicology', 'pedagogy', 'composition', 'jazz', 'folk', 'church', 'guitar', 'accordion', 'cimbalom', 'harpsichord', 'pop', 'film'] },
  { id: 'chamber', name: 'kamarazenész', fit: [0.22, 0.26, 0.1, 0.06, 0, 0.3, 0, 0, 0.06], tr: { coop: 0.5 }, fame: 0.5, room: 0.1, not: ['musicology', 'pedagogy', 'conducting', 'choir'] },
  { id: 'opera', name: 'operaénekes, énekművész', fit: [0.3, 0.3, 0.12, 0.04, 0, 0.1, 0, 0, 0.14], tr: { amb: 0.4, resil: 0.3 }, fame: 0.7, room: 0.07, majors: ['voice'] },
  { id: 'composer', name: 'zeneszerző', fit: [0, 0.18, 0.24, 0.36, 0.16, 0, 0, 0, 0.06], tr: { innov: 0.5, drive: 0.3 }, fame: 0.5, room: 0.03 },
  { id: 'conductor', name: 'karmester, karnagy', fit: [0.06, 0.26, 0.2, 0.04, 0.12, 0.08, 0.04, 0.2, 0], tr: { amb: 0.4, coop: 0.2 }, fame: 0.6, room: 0.03 },
  { id: 'teacher', name: 'zeneiskolai és középfokú tanár', fit: [0.1, 0.16, 0.12, 0.08, 0.12, 0.06, 0.36, 0, 0], tr: { coop: 0.4, drive: 0.2 }, fame: 0, room: 0.28 },
  { id: 'academic', name: 'egyetemi oktató', fit: [0.14, 0.2, 0.16, 0.06, 0.1, 0.04, 0.26, 0.04, 0], tr: { drive: 0.3, amb: 0.2 }, fame: 0.4, room: 0.04 },
  { id: 'scholar', name: 'zenetudós, kritikus, szerkesztő', fit: [0, 0.08, 0.44, 0.08, 0.36, 0, 0.04, 0, 0], tr: { drive: 0.4 }, fame: 0.2, room: 0.04 },
  { id: 'manager', name: 'kulturális vezető, szervező', fit: [0, 0.06, 0.2, 0.06, 0.04, 0.04, 0.04, 0.34, 0.22], tr: { amb: 0.3, coop: 0.3 }, fame: 0.2, room: 0.04 },
  { id: 'crossover', name: 'jazz-, nép- és stúdiózenész', fit: [0.22, 0.2, 0.06, 0.3, 0.04, 0.14, 0, 0, 0.04], tr: { innov: 0.5 }, fame: 0.4, room: 0.07 },
  { id: 'community', name: 'közösségi zenész, kórusvezető, zeneterapeuta', fit: [0.04, 0.16, 0.14, 0.16, 0.04, 0.14, 0.24, 0.08, 0], tr: { coop: 0.6 }, fame: 0, room: 0.08 },
  { id: 'church', name: 'egyházzenész, orgonista', fit: [0.22, 0.2, 0.12, 0.16, 0.14, 0.04, 0.08, 0.04, 0], tr: { trad: 0.4 }, fame: 0.1, room: 0.03, majors: ['organ', 'church', 'choir'] },
  { id: 'left', name: 'más pályára lépett', fit: [0, 0, 0.3, 0.2, 0, 0, 0, 0.2, 0.3], tr: {}, fame: 0, room: 1 },
];
export const PATH: Record<string, PathDef> = Object.fromEntries(PATHS.map((p) => [p.id, p]));
