/**
 * hist-fed.json olvasója: a szövetségi költségvetés és adósságplafon állapota, valamint a kongresszusi bizottságok – vezetők, arányok, névsorok, korabeli
 * nevek – az öt történelmi kezdőnapon (2001, 2009, 2017, 2021 és 2025 január 21.); a költségvetésnél ellenőrző napként 2027-01-01 is szerepel.
 * Építő: tools/data/us/build-hist-fed.mjs, leírás: tools/data/us/README-hist-fed.md.
 * Minden sor azt mondja, ami azon a napon dokumentált volt; a nem dokumentált adat értéke `null`, `-1`, `''` vagy `u`, sosem találgatás.
 * A betöltéskor semmi nem fejtődik vissza; minden függvény első hívásakor épül fel a táblája. A visszaadott tömbök közösek, nem módosíthatók.
 */
import raw from '../../data/usa/hist-fed.json' with { type: 'json' };
import { parseDay } from '../core/calendar.ts';
import type { IntCol, StrCol } from './pack.ts';
import { col, txt } from './pack.ts';
import type { HistMeta, HistSource } from './pack-history.ts';
import { fedCommittees, fedRowByKey } from './pack-people-fed.ts';

interface Dict { k: string[]; v: IntCol }
interface FisRaw { d: number; fy: number; v: Record<string, string | number>; g: Record<string, string>; s: Record<string, string[]>; f: Record<string, string[]> }
interface LawRaw { d: number; pl: string; k: string; b: string; t: string; e: string; x?: string; xg?: string; g: string; s: string[]; f?: string[] }
interface PendRaw { d: number; k: string; l: string; pl: string; e: string; g: string; s: string[]; f?: string[] }
interface Pack {
  meta: HistMeta;
  days: [number, number][];
  src: { r: IntCol; t: Dict };
  keys: string;
  fis: FisRaw[]; law: LawRaw[]; pend: PendRaw[];
  code: [string, string, number, string, ...(string | number)[]][];
  lead: { n: number; d: IntCol; c: IntCol; st: string; p: IntCol; q: Dict; from: StrCol; g: string; gs: string; k: IntCol; s: StrCol; ss: StrCol; f: Dict };
  ratio: { n: number; d: IntCol; c: IntCol; k: string; q: string; v: IntCol; g: string; s: StrCol; f: Dict };
  mem: { d: IntCol; c: IntCol; side: string; n: IntCol; at: StrCol; s: StrCol; part: string; aft: string; p: IntCol; vice: IntCol };
}
const P = raw as unknown as Pack;
const memo = new Map<string, unknown>();
const once = <T>(k: string, f: () => T): T => { if (!memo.has(k)) memo.set(k, f()); return memo.get(k) as T; };
const dayOrNull = (s: string | number | undefined): number | null => (typeof s === 'string' ? parseDay(s) : null);
const dic = (t: Dict): string[] => Array.from(col(t.v), (i) => t.k[i]);
const list = (s: string): string[] => (s ? s.split(';') : []);
/** Egy tábla sorai naponként csoportosítva; ismeretlen napra üres lista. */
const byDay = <T>(name: string, rows: () => [number, T][], day: number): readonly T[] => {
  const t = once(name, () => { const m = new Map<number, T[]>(P.days.map((s) => [s[0], []])); for (const [d, r] of rows()) m.get(P.days[d][0])!.push(r); return m; });
  return t.get(day) ?? [];
};
/** Személysorszámok a fájl kulcslistájának sorrendjében. */
const persons = (): Int32Array => once('persons', () => Int32Array.from({ length: P.keys.length / 7 }, (_, i) => fedRowByKey(P.keys.slice(i * 7, i * 7 + 7))));
/** Forrásazonosítók a közös sorszámukból: előbb a fejléc sorai (a gyűjtősor nélkül), majd a lapváltozatok. */
const srcIds = (t: string): string[] => { if (!t) return []; const n = P.meta.sources.length - 1, r = col(P.src.r); return t.split(',').map((x) => (+x < n ? P.meta.sources[+x].id : 'wp-' + r[+x - n])); };

/** A csomag fejléce (források, státuszok, megjegyzések). A Wikipédia-lapváltozatok tételes adatai: `histFedSource`. */
export function histFedMeta(): HistMeta { return P.meta; }
/** Egy oszlop (pl. `fis`, `lead.from`) forrásazonosítói: a fejléc `src` táblájának leghosszabb illeszkedő előtagja. */
export function histFedSourcesOf(column: string): string[] {
  let best = ''; for (const k of Object.keys(P.meta.src)) if ((column === k || column.startsWith(k + '.')) && k.length > best.length) best = k;
  return best ? P.meta.src[best] : [];
}
/** Egy sorban álló forrásazonosító teljes leírása: a fejléc sorai és a Wikipédia-lapváltozatok (`wp-<változat>`); `null`, ha nincs ilyen. */
export function histFedSource(id: string): HistSource | null {
  return once('src', () => {
    const m = new Map<string, HistSource>(P.meta.sources.map((s) => [s.id, s])), W = m.get('wikipedia')!, r = col(P.src.r);
    dic(P.src.t).forEach((title, i) => m.set('wp-' + r[i], { ...W, id: 'wp-' + r[i], title, url: W.url + r[i] }));
    return m;
  }).get(id) ?? null;
}

/** A sorok jelzőinek magyar szövege; más jelző nem fordul elő. */
export const HIST_FED_FLAG_HU: Record<string, string> = {
  // közös
  single_source: 'egyetlen forrás adja', conflict: 'egy másik forrás eltérő adatot közöl', not_documented: 'nincs dokumentált adat', unverified: 'nem igazolt adat',
  // költségvetés
  count_of_acts: 'a törvények tételes megszámlálásából', fiscal_year_end: 'a pénzügyi év végi állapot, a legutóbbi közölt adat a nap előtt', same_publisher: 'a források kiadója azonos', no_act_listed: 'a hivatalos törvénylistákban a napig nem szerepel ilyen törvény',
  whole_government: 'a teljes kormányzat finanszírozására vonatkozik', only_full_year_acts: 'csak az egész évre elfogadott rendes törvényekre vonatkozik',
  // bizottságok
  not_yet_organised: 'a bizottság a kezdőnapon még nem alakult újjá', carried_over: 'az előző Kongresszusból átvett állapot; a Szenátus a kezdőnapon még nem szervezte újjá a bizottságait', not_reappointed: 'a bizottság tagjait az új Kongresszusban még nem jelölték ki',
  wikipedia_only: 'csak Wikipédia-lapok adják', in_resolution: 'a bizottság szerepel a tagokat megválasztó házhatározatban', not_in_resolution: 'a szenátusi határozat ezt a tisztséget nem nevezi meg', designated_not_elected: 'a párt kijelölte, a Képviselőház a napig még nem választotta meg', holder_u: 'a tisztség betöltője a napra nem dokumentált', acting_not_stored: 'a tisztséget megbízott látta el (a csomag nem nevezi meg)',
  interim_on_one_page: 'egy további forrás a napra ideiglenes elnökként jelöli', changed_on_day: 'a tisztség a kezdőnap határozatával változott', vacant_on_page: 'a napra dátumozott lap betöltetlennek mutatja',
  since_noon: 'a tisztség déltől', since_organising: 'a kezdet a bizottságokat szervező határozat napja', since_election: 'a kezdet a bizottság tagjait megválasztó határozat napja', since_change_of_chairs: 'a kezdet az elnökségek cseréjének napja', since_day_u: 'a kezdet napja nem dokumentált', since_u: 'a kezdet nem dokumentált', since_conflict: 'a kezdetet a források eltérően adják meg',
  // arányok és névsorok
  equal: 'a két oldal helyeinek száma egyenlő; a helyek száma nem dokumentált', counted: 'a dátumozott névsor megszámlálásából', confirmed: 'egy másik lapváltozat ugyanezt az arányt adja', not_compared: 'más lapváltozattal nem volt összevethető', from_later_page: 'az arány egy kiegészített későbbi lapváltozatból való, mert a napra dátumozott névsor hiányos vagy pontatlan volt', infobox_differs: 'a lap összefoglaló táblája más arányt ad',
  after_resolution: 'a kezdőnapon elfogadott szervező határozat szerinti névsor, későbbi lapváltozatból', vacant_left_senate: 'az üres helyek a Szenátusból távozott tagokéi', no_roster: 'a napra nincs teljes névsor', roster_incomplete: 'a napra dátumozott névsor hiányos vagy pontatlan (korábbi tagot is tartalmazhat), a belőle számolt arány nem használható',
  later_count: 'becslés: egy későbbi lapváltozat névsorának megszámlálásából', former_congress_count: 'becslés: az előző Kongresszus utolsó névsorának megszámlálásából', former_congress_roster: 'a többségi oldal névsora a forrásban valószínűleg az előző Kongresszusé, ezért nincs tárolva',
};

// ---------------------------------------------------------------- költségvetés és adósságplafon

/** A költségvetési finanszírozás és az adósságplafon dokumentált állapota egy kezdőnapon (és 2027-01-01-jén, ahol a csomag mai tábláival egyezik). Összegek: milliárd dollár. */
export interface HistFiscal {
  day: number;
  /** Az ülésező Kongresszus; a napon futó pénzügyi év (október 1. – szeptember 30.). Mindkettő a napból következik. */
  congress: number; fy: number;
  /** A pénzügyi év rendes előirányzati törvényeinek száma, és ebből a napig (a napot is beleértve) kihirdetettek. */
  regularTotal: number; regularEnacted: number;
  /** `ok` minden rendes törvény hatályban, `cr` ideiglenes finanszírozás, `lapse` finanszírozási hézag. */
  fund: 'ok' | 'cr' | 'lapse';
  /** Az ideiglenes finanszírozás utolsó lefedett napja, törvényének száma és kihirdetésének napja; `null` / `''`, ha nincs ilyen. */
  crUntil: number | null; crPl: string; crEnacted: number | null;
  /** A pénzügyi év ideiglenes finanszírozási törvényeinek száma a napig (a már felváltottakkal együtt). */
  crCount: number;
  /** Az utolsó rendes törvény kihirdetésének napja és száma, ha a finanszírozás az egész évre teljes; `null` / `''`, ha még nem az. Az addig elfogadott egyes törvények: `histFiscalLaws`. */
  fullYear: number | null; fullYearPl: string;
  /** `limit` összegben megadott plafon, `susp` felfüggesztve; a hatályos szabály törvénye és hatálybalépésének napja. */
  debt: 'limit' | 'susp'; debtPl: string; debtEffective: number;
  /** A plafon összege (felfüggesztéskor `null`), illetve a felfüggesztés utolsó napja (`null`, ha nincs felfüggesztve). */
  debtLimitBn: number | null; debtSuspUntil: number | null;
  /** A plafon alá tartozó adósság legutóbbi közölt értéke a napig, és az érték napja (nem a kezdőnapi állapot). */
  debtSubjectBn: number | null; debtSubjectAsOf: number | null;
  /** Alkalmaztak-e rendkívüli intézkedéseket a plafon miatt; minden napon `u` = nem dokumentált. */
  extraordinary: 'y' | 'n' | 'u';
  /** Mezőnként: minősítés, forrásazonosítók, jelzők. Csak a dokumentált mezőknek van kulcsuk (a `day`, `congress`, `fy` mezőnek nincs). `flag`: a sor összes jelzője. */
  grade: Record<string, string>; src: Record<string, string[]>; flagOf: Record<string, string[]>; flag: string[];
}
/** A nap költségvetési állapota; `null`, ha a nap nem az öt kezdőnap vagy 2027-01-01 (csak pontos egyezés). */
export function histFiscal(day: number): HistFiscal | null {
  return byDay('fis', () => P.fis.map((r): [number, HistFiscal] => { const v = r.v, s = (k: string): string => (v[k] as string | undefined) ?? '', n = (k: string): number | null => (v[k] as number | undefined) ?? null, [d, congress] = P.days[r.d];
    return [r.d, { day: d, congress, fy: r.fy, regularTotal: v.regularTotal as number, regularEnacted: v.regularEnacted as number, fund: v.fund as HistFiscal['fund'], crUntil: dayOrNull(v.crUntil), crPl: s('crPl'), crEnacted: dayOrNull(v.crEnacted), crCount: v.crCount as number, fullYear: dayOrNull(v.fullYear), fullYearPl: s('fullYearPl'),
      debt: v.debt as HistFiscal['debt'], debtPl: s('debtPl'), debtEffective: dayOrNull(v.debtEffective)!, debtLimitBn: n('debtLimitBn'), debtSuspUntil: dayOrNull(v.debtSuspUntil), debtSubjectBn: n('debtSubjectBn'), debtSubjectAsOf: dayOrNull(v.debtSubjectAsOf), extraordinary: v.extraordinary as HistFiscal['extraordinary'], grade: r.g, src: r.s, flagOf: r.f, flag: [...new Set(Object.values(r.f).flat())] }]; }), day)[0] ?? null;
}
/** Egy törvény a kezdőnap költségvetési állapota mögött. */
export interface HistFiscalLaw {
  /** A törvény száma (`110-329`), a törvényjavaslaté (`H.R. 2638`) és a hivatalos angol cím. */
  pl: string; bill: string; title: string;
  /** `regular` egy vagy több rendes törvény, `omnibus` több rendes törvény egyben, `cr` ideiglenes finanszírozás, `cr+regular` mindkettő, `debt_limit` adósságplafon. */
  kind: 'regular' | 'omnibus' | 'cr' | 'cr+regular' | 'debt_limit';
  enacted: number;
  /** Az utolsó nap, amelyre a finanszírozás vagy a felfüggesztés szólt (`cr+regular`: az ideiglenes részé; korábbi, már felváltott törvénynél is az eredeti határidő); `null` = nincs, vagy nem dokumentált. */
  expires: number | null;
  /** A törvény és a lejárat minősége (utóbbi üres, ha nincs lejárat). */
  grade: string; gradeExpires: string;
  src: string[]; flag: string[];
}
/** A nap pénzügyi évének előirányzati törvényei és a hatályos adósságplafon törvénye; egyik sem későbbi a napnál. Más napra üres lista. */
export function histFiscalLaws(day: number): readonly HistFiscalLaw[] {
  return byDay('law', () => P.law.map((r): [number, HistFiscalLaw] => [r.d, { pl: r.pl, bill: r.b, title: r.t, kind: r.k as HistFiscalLaw['kind'], enacted: parseDay(r.e), expires: dayOrNull(r.x), grade: r.g, gradeExpires: r.xg ?? '', src: r.s, flag: r.f ?? [] }]), day);
}
/** Egy a napon már rögzített költségvetési határidő. */
export interface HistFiscalPending {
  kind: 'cr_expiry' | 'debt_suspension_end' | 'fiscal_year_end';
  /** Az utolsó lefedett nap. */
  lastDay: number;
  /** A határidőt rögzítő törvény száma és kihirdetésének napja. */
  pl: string; decided: number;
  grade: string; src: string[]; flag: string[];
}
/** A nap után lejáró, de addig már eldöntött határidők: ideiglenes finanszírozás, felfüggesztés vége, az egész évre elfogadott törvények éve. Más napra üres lista. */
export function histFiscalPending(day: number): readonly HistFiscalPending[] {
  return byDay('pend', () => P.pend.map((r): [number, HistFiscalPending] => [r.d, { kind: r.k as HistFiscalPending['kind'], lastDay: parseDay(r.l), pl: r.pl, decided: parseDay(r.e), grade: r.g, src: r.s, flag: r.f ?? [] }]), day);
}

// ---------------------------------------------------------------- bizottságok

/** Egy bizottság kódja és korabeli nevei. */
export interface HistCommitteeCode {
  code: string; ch: 'H' | 'S';
  /** `standing` állandó, `select` különbizottság vagy egyéb. */
  type: 'standing' | 'select';
  /** A csomag bizottsági kódja (`fedCommittees()`); üres = a csomagban nincs ilyen (GW00, csak 2009). */
  packCode: string;
  /** Magyar név (saját fordítás): a csomagé, a mai név szerint. */
  hu: string;
  /** Angol név Kongresszusonként (107, 111, 115, 117, 119), „Committee on” nélkül, a forrás alakjában; hiányzó kulcs = a bizottság akkor nem létezett. */
  names: Record<number, string>;
}
/** A 43 bizottság: 23 képviselőházi, 20 szenátusi. A közös bizottságok és a 2021-es ideiglenes képviselőházi különbizottságok nincsenek köztük. */
export function histCommitteeCodes(): readonly HistCommitteeCode[] {
  return once('code', () => { const hu = new Map(fedCommittees().map((k) => [k.code, k.hu]));
    return P.code.map(([code, ch, type, packCode, ...nm]) => { const names: Record<number, string> = {}; let cur = ''; nm.forEach((n, i) => { if (typeof n === 'string') cur = n; if (n !== 0) names[P.days[i][1]] = cur; });
      return { code, ch: ch as 'H' | 'S', type: type === 0 ? 'standing' : 'select', packCode, hu: hu.get(packCode) ?? 'Energiafüggetlenségi és Globális Felmelegedési Különbizottság', names }; }); });
}
/** Egy bizottság elnöke vagy rangidős kisebbségi tagja a kezdőnapon. */
export interface HistCommitteeLeader {
  code: string; ch: 'H' | 'S'; role: 'chair' | 'rank';
  /** `held` betöltött, `vacant` betöltetlen, `u` a betöltő nem dokumentált (három képviselőházi kisebbségi tisztség 2001-ben, és a szenátusi hírszerzési bizottság elnöke 2021-ben: ott megbízott elnök volt, akit a csomag nem nevez meg). */
  status: 'held' | 'vacant' | 'u';
  /** Személysorszám; −1, ha nincs dokumentált betöltő. */
  gi: number;
  /** A személy pártja a napon (`I` a frakcióval együtt ülő független); üres, ha nincs betöltő. */
  party: string;
  /** A megszakítás nélküli tisztség kezdete a dokumentált pontossággal (`YYYY` vagy `YYYY-MM-DD`; `sincePrec`: `y`, `d`); üres = nem dokumentált. Hónapra pontos adat most nincs. */
  since: string; sincePrec: 'd' | 'm' | 'y' | '';
  /** A betöltő, illetve a kezdet minősége; `u` = nem igazolt, illetve nem dokumentált. */
  grade: string; gradeSince: string;
  /** A betöltőt megerősítő források száma (0, ha nem dokumentált), a források, a kezdet forrásai és a jelzők. */
  n: number; src: string[]; srcSince: string[]; flag: string[];
}
/**
 * A bizottságok vezetői a kezdőnapon: minden bizottságnál egy `chair` és egy `rank` sor. Más napra (2027-re is) üres lista.
 * 2021-ben a Szenátus sorai az előző Kongresszuséi (`carried_over`): az elnökök republikánusok, noha a többség már demokrata.
 * 2001-ben tizenhárom képviselőházi kisebbségi vezető `u` minősítésű: a szolgálata a nap előtt és után dokumentált, magára a napra nem.
 */
export function histCommitteeLeaders(day: number): readonly HistCommitteeLeader[] {
  return byDay('lead', () => { const T = P.lead, d = col(T.d), c = col(T.c), p = col(T.p), q = dic(T.q), from = txt(T.from), k = col(T.k), s = txt(T.s), ss = txt(T.ss), f = dic(T.f), gi = persons(), ST = { h: 'held', v: 'vacant', u: 'u' } as const;
    return Array.from({ length: T.n }, (_, i): [number, HistCommitteeLeader] => { const C = P.code[c[i]], since = from[i];
      return [d[i], { code: C[0], ch: C[1] as 'H' | 'S', role: i % 2 ? 'rank' : 'chair', status: ST[T.st[i] as 'h' | 'v' | 'u'], gi: p[i] < 0 ? -1 : gi[p[i]], party: q[i], since, sincePrec: since === '' ? '' : since.length === 4 ? 'y' : 'd', grade: T.g[i], gradeSince: T.gs[i], n: k[i], src: srcIds(s[i]), srcSince: srcIds(ss[i]), flag: list(f[i]) }]; }); }, day);
}
/** Egy bizottság pártaránya a kezdőnapon. */
export interface HistCommitteeRatio {
  code: string; ch: 'H' | 'S';
  /** `doc` a napra dokumentált (vagy az előző Kongresszusból átvett, `carried_over`); `est` más időpontú lapváltozat névsorából számolt becslés; `u` nem dokumentált. */
  kind: 'doc' | 'est' | 'u';
  /** A többségi oldal pártja; 2021-ben a Szenátusban az előző Kongresszusé (R). 2001-ben a Szenátusban az elnököt adó oldal. */
  majParty: string;
  /** A két oldal helyei az üres helyekkel együtt; −1 = nem dokumentált. */
  maj: number; min: number;
  /** Ebből üres hely; −1 = nem dokumentált (becslésnél is). */
  majVacant: number; minVacant: number;
  /** A helyek számának minősége: `t`, becslésnél `d`, különben `u`. */
  grade: string;
  /** `equal`: a két oldal egyenlő volt, de a helyek száma nem dokumentált (Szenátus, 2001; szenátusi határozat). */
  src: string[]; flag: string[];
}
/** A bizottságok pártaránya a kezdőnapon, bizottságonként egy sor. A források egyike sem közöl arányt: minden szám egy névsor megszámlálása. Más napra üres lista. */
export function histCommitteeRatios(day: number): readonly HistCommitteeRatio[] {
  return byDay('ratio', () => { const T = P.ratio, d = col(T.d), c = col(T.c), v = col(T.v), s = txt(T.s), f = dic(T.f), KI = { d: 'doc', e: 'est', u: 'u' } as const;
    return Array.from({ length: T.n }, (_, i): [number, HistCommitteeRatio] => { const C = P.code[c[i]], j = i * 4;
      return [d[i], { code: C[0], ch: C[1] as 'H' | 'S', kind: KI[T.k[i] as 'd' | 'e' | 'u'], majParty: T.q[i], maj: v[j], min: v[j + 1], majVacant: v[j + 2], minVacant: v[j + 3], grade: T.g[i], src: srcIds(s[i]), flag: list(f[i]) }]; }); }, day);
}
/** Egy bizottsági tag a kezdőnapi névsorban. */
export interface HistCommitteeMember {
  code: string; ch: 'H' | 'S';
  /** 0 többség, 1 kisebbség. */
  side: 0 | 1;
  /** A felsorolás sorszáma az oldalon belül (1 = első). */
  rank: number;
  gi: number;
  /** A forrás alelnökként, illetve a kisebbség alelnökeként jelöli; a hiánya nem jelenti, hogy nem az. */
  vice: boolean;
  /** A névsor hiányos vagy pontatlan: másnak is lehetett helye a bizottságban, és korábbi tag is szerepelhet benne. */
  partial: boolean;
  grade: string;
}
/** Az öt kezdőnap sorszáma; −1 = más nap (az ellenőrző napnak nincsenek bizottsági sorai). */
const startIdx = (day: number): number => { const i = P.days.findIndex((x) => x[0] === day); return i < 5 ? i : -1; };
/**
 * A dokumentált névsorok tagjai bizottságonként, oldalanként, a felsorolás sorrendjében (2009, 2017 és 2025; 2021-re csak a képviselőházi szabálybizottság; 2001-re nincs).
 * Mely bizottságokra van névsor: `histCommitteeRosters`. Naponként fejtődik vissza. Más napra üres lista.
 */
export function histCommitteeMembers(day: number): readonly HistCommitteeMember[] {
  const di = startIdx(day); if (di < 0) return [];
  return once('mem' + di, () => {
    const T = P.mem, d = col(T.d), c = col(T.c), n = col(T.n), p = col(T.p), gi = persons(), V = new Set(col(T.vice)), out: HistCommitteeMember[] = [];
    for (let i = 0, at = 0; i < d.length; at += n[i++]) if (d[i] === di) { const C = P.code[c[i]], ch = C[1] as 'H' | 'S', side = +T.side[i] as 0 | 1, partial = T.part[i] === '1'; for (let j = 0; j < n[i]; j++) out.push({ code: C[0], ch, side, rank: j + 1, gi: gi[p[at + j]], vice: V.has(at + j), partial, grade: 't' }); }
    return out;
  });
}
/** Egy bizottság névsorának dokumentáltsága a kezdőnapon. */
export interface HistCommitteeRoster {
  code: string; ch: 'H' | 'S';
  /** Oldalanként (többség, kisebbség): `full` teljes, `part` hiányos vagy pontatlan, `u` nincs tárolt névsor. */
  maj: 'full' | 'part' | 'u'; min: 'full' | 'part' | 'u';
  /** A tárolt tagok száma. */
  majN: number; minN: number;
  /** A névsor napja; `null`, ha nincs névsor, vagy a kezdőnapi határozat szerinti névsor későbbi lapról való (`after_resolution`). */
  asOf: number | null;
  src: string[]; flag: string[];
}
/** A bizottságok névsorainak állapota a kezdőnapon, bizottságonként egy sor (a `histCommitteeRatios` sorrendjében). Más napra üres lista. */
export function histCommitteeRosters(day: number): readonly HistCommitteeRoster[] {
  const di = startIdx(day); if (di < 0) return [];
  return once('ros' + di, () => {
    const T = P.mem, out = histCommitteeRatios(day).map((r): HistCommitteeRoster => ({ code: r.code, ch: r.ch, maj: 'u', min: 'u', majN: 0, minN: 0, asOf: null, src: [], flag: [] })), by = new Map(out.map((r) => [r.code, r])), d = col(T.d), c = col(T.c), n = col(T.n), at = txt(T.at), s = txt(T.s);
    for (let i = 0; i < d.length; i++) if (d[i] === di) { const r = by.get(P.code[c[i]][0])!, st = T.part[i] === '1' ? 'part' : 'full'; if (T.side[i] === '0') { r.maj = st; r.majN = n[i]; } else { r.min = st; r.minN = n[i]; } r.asOf = at[i] ? parseDay(at[i]) : null; r.src = srcIds(s[i]); r.flag = T.aft[i] === '1' ? ['after_resolution'] : []; }
    for (const r of out) { if (r.min !== 'u' && r.maj === 'u') r.flag.push('former_congress_roster'); if (r.min === 'u' && r.maj === 'u') r.flag.push('no_roster'); }
    return out;
  });
}
