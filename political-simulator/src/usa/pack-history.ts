/**
 * history.json olvasója: az öt történelmi kezdőnap (2001, 2009, 2017, 2021 és 2025 január 21.) dokumentált állapota – tagállami törvényhozások,
 * kongresszusi vezetők, kormány, függő tények, betöltetlen helyek – és a tagállamok, megyék népessége 2000 óta (építő: tools/data/us/build-history.mjs,
 * leírás: tools/data/us/README-history.md).
 * A kezdőnaphoz kötött táblák azt mutatják, ami azon a napon dokumentált tény volt: posztok vége, eldöntetlen ügyek kimenetele, későbbi
 * szabályváltozás nincs bennük. A népességi sorozat kivétel: a becslések az adott július 1-jére vonatkoznak, de részben később adták ki őket.
 * A betöltéskor semmi nem fejtődik vissza; minden függvény első hívásakor épül fel a táblája. A visszaadott tömbök közösek, nem módosíthatók.
 */
import raw from '../../data/usa/history.json' with { type: 'json' };
import { iso, parseDay } from '../core/calendar.ts';
import type { IntCol, StrCol } from './pack.ts';
import { col, txt } from './pack.ts';
import { fedRowByKey } from './pack-people-fed.ts';

/** Egy forrás a csomag fejlécében. */
export interface HistSource { id: string; pub: string; title: string; url: string; got: string; lic: string; kind: string }
/** A fejléc: változat, állapotnap, források, oszloponkénti státusz (`doc`, `mixed`, `est`), oszlop → forrás tábla, megjegyzések. */
export interface HistMeta { v: number; asOf: string; sources: HistSource[]; status: Record<string, string>; src: Record<string, string[]>; notes: string[] }

interface Dict { k: string[]; v: IntCol }
interface PendRaw { d: number; k: string; key: string; i?: string; p?: string; dec?: string; eff?: string; v?: number | string; o?: string; a?: string; fc?: number; fe?: number | string; cy?: number; el?: string; bf?: number; g: string; s: string; f?: string }
interface Pack {
  meta: HistMeta;
  start: number[][];
  src: { n: number; lx: string[]; wp: { r: IntCol; t: StrCol }; al: [string, string, number][]; ws: [string, string[]][] };
  leg: { n: number; d: IntCol; st: IntCol; ch: string; seats: IntCol; D: IntCol; R: IntCol; x: StrCol; lab: StrCol; vac: IntCol; ctl: Dict; nt: Dict; as: Dict; g: string; s: StrCol; c: StrCol; f: Dict };
  lead: Record<'key' | 'p' | 'q' | 'from' | 'g' | 'gs' | 's' | 'ss' | 'f', StrCol> & { d: IntCol };
  cab: Record<'post' | 'st' | 'p' | 'from' | 'conf' | 'g' | 'gs' | 's' | 'f', StrCol> & { d: IntCol };
  pend: PendRaw[];
  seat: Record<'key' | 'k' | 'p' | 'from' | 'g' | 's' | 'f', StrCol> & { d: IntCol };
  pop: { sy: number[]; st: IntCol; cy: number[]; cen: IntCol; vy: number[]; vst: IntCol; v18: IntCol; vt: IntCol; c18: IntCol; y: number[]; cty: IntCol[]; ex: [string, number[], number[]][] };
}
const P = raw as unknown as Pack, NST = 56, NAN = Number.NaN;
const memo = new Map<string, unknown>();
const once = <T>(k: string, f: () => T): T => { if (!memo.has(k)) memo.set(k, f()); return memo.get(k) as T; };
const list = (s: string): string[] => (s ? s.split(';') : []);
/** Teljes nap (`YYYY-MM-DD`) napsorszáma; hiányos vagy üres dátumé `null`. */
const full = (s: string | undefined): number | null => (s && s.length === 10 ? parseDay(s) : null);
/** Személykulcs → a szövetségi személytár sora (ez a közös személysorszám); −1 = üres vagy ismeretlen kulcs. */
const gi = (key: string | undefined): number => (key ? fedRowByKey(key) : -1);
/** Egy tábla sorai kezdőnaponként csoportosítva; ismeretlen napra üres lista. */
const byDay = <T>(name: string, rows: () => [number, T][], day: number): readonly T[] => {
  const t = once(name, () => { const m = new Map<number, T[]>(P.start.map((s) => [s[0], []])); for (const [d, r] of rows()) m.get(P.start[d][0])!.push(r); return m; });
  return t.get(day) ?? [];
};

/** A csomag fejléce (források, státuszok, megjegyzések). A lapváltozatok és a webes keresések tételes adatai: `histSource`. */
export function historyMeta(): HistMeta { return P.meta; }
/** Egy oszlop (pl. `leg.seats`, `pop.cty`) forrásazonosítói: a fejléc `src` táblájának leghosszabb illeszkedő előtagja. */
export function historySourcesOf(column: string): string[] {
  let best = ''; for (const k of Object.keys(P.meta.src)) if ((column === k || column.startsWith(k + '.')) && k.length > best.length) best = k;
  return best ? P.meta.src[best] : [];
}
/**
 * Egy sorban álló forrásazonosító teljes leírása: a fejléc sorai, a Wikipédia-lapváltozatok (`wp-<változat>` vagy rövid név, pl. `wp-107`) és a webes
 * keresések jegyzetei (`ws-…`; a megnevezett oldalakat a kutatás nem nyitotta meg, az `url` szóközzel elválasztva több cím is lehet, vagy üres).
 */
export function histSource(id: string): HistSource | undefined {
  return once('src', () => {
    const m = new Map<string, HistSource>(P.meta.sources.map((s) => [s.id, s])), W = m.get('wikipedia')!, N = m.get('websearch')!, r = col(P.src.wp.r), t = txt(P.src.wp.t);
    t.forEach((title, i) => m.set('wp-' + r[i], { ...W, id: 'wp-' + r[i], title, url: W.url + r[i] }));
    for (const [a, title, rev] of P.src.al) m.set(a, { ...W, id: a, title, url: rev ? W.url + rev : 'https://en.wikipedia.org/wiki/' + encodeURIComponent(title.replaceAll(' ', '_')) });
    for (const [a, urls] of P.src.ws) m.set(a, { ...N, id: a, url: urls.join(' ') });
    return m;
  }).get(id);
}

// ---------------------------------------------------------------- kezdőnapok

/** Egy történelmi kezdőnap: az elnöki ciklus első teljes napja. */
export interface HistStart {
  day: number; iso: string;
  /** Az ülésező Kongresszus sorszáma. */
  congress: number;
  /** A képviselői helyek hatályos elosztásának népszámlálása. */
  apportionCensus: number;
  /** A kezdőállapot népességbecslésének éve (július 1.). */
  popYear: number;
  /** Az utolsó elnökválasztás éve. */
  presYear: number;
}
/** Az öt történelmi kezdőnap, növekvő sorrendben. */
export function histStarts(): readonly HistStart[] { return once('starts', () => P.start.map(([day, congress, apportionCensus, popYear, presYear]) => ({ day, iso: iso(day), congress, apportionCensus, popYear, presYear }))); }
/** A megadott nap kezdőnapja; `null`, ha a nap nem az öt kezdőnap egyike (csak pontos egyezés). */
export function histStartAt(day: number): HistStart | null { return histStarts().find((s) => s.day === day) ?? null; }

// ---------------------------------------------------------------- tagállami törvényhozások

/** Egy tagállami törvényhozó kamara egy kezdőnapon, a napra dokumentált számokkal. */
export interface HistChamber {
  st: number;
  /** `U` felsőház (az egyetlen kamara is: NE, DC, GU, VI), `L` alsóház. */
  ch: 'U' | 'L';
  /** A kamara dokumentált létszáma azon a napon (eltérhet a mai szabályértéktől). */
  seats: number;
  /** Helyek pártkódonként, csak a legalább egy hellyel bíró pártok; üres, ha a kamara pártonkívüli (NE, AS): ott a megoszlás nem dokumentált. A felsorolt pártok és a `vacant` összege a `seats`. */
  by: Record<string, number>;
  /** A pártkóddal nem rendelkező eredeti címkék `Címke:n;Címke:n` alakban (a `by` táblában `O` alatt számolva); üres, ha nincs ilyen. */
  lab: string;
  /** Betöltetlen helyek; −1 = nem dokumentált (pártonkívüli kamara). */
  vacant: number;
  /** Ki irányította a kamarát: pártkód, `coalition`, `split`, `other`, vagy üres = nem dokumentált, illetve nincs ilyen. */
  control: string;
  /** Az irányítás megjegyzéskódja (`majority`, `majority_of_filled`, `plurality`, `tie…` (a két nagy párt helyei egyenlők), `control_disputed_on_the_start_day`, `coalition_…`, `power_sharing`, `nonpartisan`, `no_majority`, `not_organised_on_the_start_day` …). */
  note: string;
  /** A számok dokumentált állapota: `YYYY` (az évi ülésszak), `YYYY-MM` vagy `YYYY-MM-DD`; sosem későbbi a kezdőnapnál. */
  asOf: string;
  /** `c` tudományos vagy statisztikai forrás, `t` harmadlagos, `d` dokumentált megüresedéssel vagy párttagság-változással kiigazított összetétel. */
  grade: string;
  /** Forrásazonosítók; `conf`: ugyanezeket a számokat közlő további források; `flag`: dokumentáltsági jelzők (a README-history.md listája). */
  src: string[]; conf: string[]; flag: string[];
}
/**
 * A kezdőnap minden dokumentált kamarája tagállam, azon belül `U`, `L` sorrendben: mind a 99 tagállami kamara, a főváros és a területek közül a dokumentáltak.
 * Hiányzik (nincs sora): 2001 – AS, MP, VI; 2009 – MP felsőháza. Más napra üres lista.
 */
export function histLegComposition(day: number): readonly HistChamber[] {
  return byDay('leg', () => {
    const L = P.leg, d = col(L.d), st = col(L.st), n = col(L.seats), D = col(L.D), R = col(L.R), x = txt(L.x), lab = txt(L.lab), vac = col(L.vac), s = txt(L.s), c = txt(L.c), dic = (t: Dict): string[] => Array.from(col(t.v), (i) => t.k[i]);
    const ctl = dic(L.ctl), nt = dic(L.nt), as = dic(L.as), f = dic(L.f), rev = col(P.src.wp.r), name = (i: string): string => (+i < P.src.n ? P.src.lx[+i] : 'wp-' + rev[+i - P.src.n]), ids = (t: string): string[] => (t ? t.split(',').map(name) : []);
    return Array.from({ length: L.n }, (_, i): [number, HistChamber] => {
      const by: Record<string, number> = {}; if (D[i]) by.D = D[i]; if (R[i]) by.R = R[i]; for (const q of list(x[i])) { const k = q.indexOf(':'); by[q.slice(0, k)] = +q.slice(k + 1); }
      return [d[i], { st: st[i], ch: L.ch[i] as 'U' | 'L', seats: n[i], by, lab: lab[i], vacant: vac[i], control: ctl[i], note: nt[i], asOf: as[i], grade: L.g[i], src: ids(s[i]), conf: ids(c[i]), flag: list(f[i]) }];
    });
  }, day);
}

// ---------------------------------------------------------------- szövetségi posztok

/** Egy kongresszusi vagy pártvezetői poszt betöltője a kezdőnapon. */
export interface HistLeader {
  /** Posztkulcs: a `fedLeadPosts()` kulcsai és a `dscc` (a demokrata szenátusi kampánybizottság elnöke). */
  key: string;
  /** Személysorszám. */
  gi: number;
  party: string;
  /** A poszt betöltésének első napja; `null`, ha a forrás csak évet ad vagy semmit (lásd `sinceIso`). Házelnöknél a megválasztás napja az adott Kongresszusra. */
  since: number | null;
  /** Ugyanez a dokumentált pontossággal (`YYYY` vagy `YYYY-MM-DD`); üres = nincs adat. */
  sinceIso: string;
  /** A betöltő és a kezdet minősége (`o`, `c`, `t`; a kezdetnél `u` = nincs adat). */
  grade: string; gradeSince: string;
  flag: string;
  src: string[];
}
/** A kezdőnap dokumentált vezetői; egy posztnak több egyidejű betöltője is lehet (`multiple_holders`). A poszt kezdőnap utáni vége nincs tárolva. Más napra üres lista. */
export function histLeaders(day: number): readonly HistLeader[] {
  return byDay('lead', () => { const T = P.lead, d = col(T.d), k = txt(T.key), p = txt(T.p), q = txt(T.q), from = txt(T.from), g = txt(T.g), gs = txt(T.gs), s = txt(T.s), ss = txt(T.ss), f = txt(T.f);
    return k.map((key, i): [number, HistLeader] => [d[i], { key, gi: gi(p[i]), party: q[i], since: full(from[i]), sinceIso: from[i], grade: g[i], gradeSince: gs[i], flag: f[i], src: [...new Set([...list(s[i]), ...list(ss[i])])] }]); }, day);
}

/** Egy miniszteri vagy kabinetrangú poszt a kezdőnapon. */
export interface HistCabinetRow {
  /** Posztkód (`fedCabPosts()`), 22 poszt. */
  post: string;
  /** `in` hivatalban, `cont` az előző kormányból maradt, `vac` nincs beiktatott vezetője (betöltetlen vagy megbízott vezeti), `none` a poszt még nem létezett. */
  status: 'in' | 'cont' | 'vac' | 'none';
  /** Személysorszám; −1 = nincs betöltő, vagy (`not_in_pack` jelzővel) a dokumentált betöltő nem személye a csomagnak. Megbízott vezetőt a tábla nem nevez meg. */
  gi: number;
  /** A hivatalba lépés és a szenátusi megerősítés napja; `null` = nincs, vagy nem dokumentált. */
  since: number | null; confirmed: number | null;
  /** Az állapot és a megerősítés, illetve a hivatalba lépés napjának minősége (üres, ha nincs ilyen nap). */
  grade: string; gradeSince: string;
  flag: string;
  src: string[];
}
/** A kormány 22 posztja a kezdőnapon. Más napra üres lista. */
export function histCabinet(day: number): readonly HistCabinetRow[] {
  return byDay('cab', () => { const T = P.cab, d = col(T.d), k = txt(T.post), st = txt(T.st), p = txt(T.p), from = txt(T.from), c = txt(T.conf), g = txt(T.g), gs = txt(T.gs), s = txt(T.s), f = txt(T.f);
    return k.map((post, i): [number, HistCabinetRow] => [d[i], { post, status: st[i] as HistCabinetRow['status'], gi: gi(p[i]), since: full(from[i]), confirmed: full(c[i]), grade: g[i], gradeSince: gs[i], flag: f[i], src: list(s[i]) }]); }, day);
}

/** Egy betöltetlen vagy nem egyértelmű állapotú szövetségi hely a kezdőnapon. */
export interface HistSeatNote {
  /** Helykulcs: `H:<ST>-<körzet>`, `S:<ST>-<osztály>`, `D:<ST>`. */
  key: string;
  /** `vacant` betöltetlen; `doubtful` a napra vonatkozó adat nem egyértelmű, vagy a változás éppen a kezdőnapra esik. */
  kind: string;
  /** `vacant`: a hely utolsó betöltője; `doubtful`: az érintett személy (−1 = nincs). */
  gi: number;
  /** A megüresedés, illetve a változás napja (`null` = nincs adat). */
  since: number | null;
  grade: string; flag: string; src: string[];
}
/** A kezdőnap betöltetlen és kétes szövetségi helyei. Más napra üres lista. */
export function histSeatNotes(day: number): readonly HistSeatNote[] {
  return byDay('seat', () => { const T = P.seat, d = col(T.d), key = txt(T.key), k = txt(T.k), p = txt(T.p), from = txt(T.from), g = txt(T.g), s = txt(T.s), f = txt(T.f);
    return key.map((x, i): [number, HistSeatNote] => [d[i], { key: x, kind: k[i], gi: gi(p[i]), since: full(from[i]), grade: g[i], flag: f[i], src: list(s[i]) }]); }, day);
}

// ---------------------------------------------------------------- függő tények

export type HistPendingKind = 'apportionment' | 'appointed_senator' | 'senate_appointment' | 'house_special' | 'announced_departure' | 'contested_election' | 'state_rule';
/** Egy tény, amely a kezdőnapon már el volt döntve (vagy eldöntetlen vitaként ismert volt), de csak később hatályosul. */
export interface HistPending {
  kind: HistPendingKind;
  /** Helykulcs (`H:FL-1`, `S:OH-3`), `US` (mandátumelosztás) vagy `<ST>:<szabálykulcs>` (tagállami szabály). */
  key: string;
  /** Tagállam; −1 = országos. */
  st: number;
  /** A döntés napja (`null`, ha csak év vagy hónap ismert, vagy nem dokumentált), és a dokumentált pontosságú alak (`''` = nem dokumentált). */
  decided: number | null; decidedIso: string;
  /** A hatályosulás napja ugyanígy. Csak akkor ismert, ha maga a döntés rögzítette; egyébként `''` és `effective_u` jelző. */
  effective: number | null; effectiveIso: string;
  /** Érintett személy: a kinevezett szenátor, a kijelölt szenátor vagy a távozását bejelentő tag; −1 = nincs. */
  gi: number;
  /** `house_special`: a szavazás köre (`primary`, `general`, `first_round`, `runoff`); különben üres. */
  stage: string;
  /** Kinevezett szenátor: a kinevezés hatálya, ha eltér a döntéstől, és az eskü napja; `null` = nincs adat. */
  appointed: number | null; oath: number | null;
  /** `contested_election`: a vitatott választás napja. */
  election: number | null;
  /** `apportionment`: a népszámlálás éve, az első így választott Kongresszus és a választás éve; különben 0. */
  census: number; firstCongress: number; firstElection: number;
  /** `state_rule`: a szabálykulcs, az elfogadott érték (`null` = nem dokumentált), a korábbi érték, ha a forrás megadja, és az első ilyen választás (`YYYY-MM` vagy üres). */
  rule: string; value: number | string | null; before: number | null; firstElectionIso: string;
  grade: string; src: string[];
  /** Jelzők: `decided_u` a döntés napja nem dokumentált (a motor kihagyhatja); `decision_seen_by_start`; `decided_by_report` / `decided_by_month` legkésőbb ekkor; `decided_announced`, `decided_certificate`, `decided_contest_filed`; `effective_u`, `effective_day_derived`, `as_enacted`; `held_only_if_no_majority`; `undecided_on_start`; `published_after_start` (a 2020-as elosztás a kezdőnapon még nem volt közzétéve). */
  flag: string[];
}
/**
 * A kezdőnap függő tényei. Más napra üres lista. Nem minden sora volt ismert a kezdőnapon: a 2021-es naphoz tartozó, 2020-as népszámlálás szerinti
 * mandátumelosztást 2021-04-26-án tették közzé (`published_after_start` jelző, `decided` > `day`).
 */
export function histPending(day: number): readonly HistPending[] {
  return byDay('pend', () => P.pend.map((r): [number, HistPending] => {
    const rule = r.k === 'state_rule' ? r.key.slice(3) : '';
    return [r.d, { kind: r.k as HistPendingKind, key: r.key, st: r.key === 'US' ? -1 : usps().indexOf(rule ? r.key.slice(0, 2) : r.key.slice(2, 4)), decided: full(r.dec), decidedIso: r.dec ?? '', effective: full(r.eff), effectiveIso: r.eff ?? '', gi: gi(r.p), stage: r.i ?? '',
      appointed: full(r.a), oath: full(r.o), election: full(r.el), census: r.cy ?? 0, firstCongress: r.fc ?? 0, firstElection: typeof r.fe === 'number' ? r.fe : 0, rule, value: r.v ?? null, before: r.bf ?? null, firstElectionIso: typeof r.fe === 'string' ? r.fe : '', grade: r.g, src: list(r.s), flag: list(r.f ?? '') }];
  }), day);
}
/** Az 56 egység postai kódja a csomag közös sorrendjében (50 tagállam és a főváros ábécérendben, majd a területek). */
const usps = (): string[] => once('usps', () => 'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY AS GU MP PR VI'.split(' '));

// ---------------------------------------------------------------- népesség

const span = (r: number[]): number[] => Array.from({ length: r[1] - r[0] + 1 }, (_, i) => r[0] + i);
const need = (ok: boolean, year: number): void => { if (!ok) throw new RangeError('nincs népességi adat erre az évre: ' + year); };
/** A népességi táblák évei: tagállami becslés, megyei becslés, szavazókorúak (becslés). Népszámlálási sor (`census`): 2000, 2010, 2020, szavazókorúakra csak 2020. A 2025-ös megyei becslés: `countyPop2025()`. */
export function histPopYears(): { state: number[]; county: number[]; votingAge: number[] } { return { state: span(P.pop.sy), county: [...P.pop.y], votingAge: span(P.pop.vy) }; }
/**
 * Tagállami népesség, fő, 56 érték; `NaN` = nincs dokumentált adat (a négy szigetterületnek csak népszámlálása van). `estimate`: július 1-jei becslés
 * (2000–2009 és 2010–2019: népszámlálások közti sorozat; 2020-tól a 2026-os kiadás), `census`: április 1-jei népszámlálás (2000, 2010, 2020). Hivatalos adat. Ismeretlen évre kivételt dob.
 */
export function histStatePop(year: number, kind: 'estimate' | 'census' = 'estimate'): Float64Array {
  const [a, b] = P.pop.sy, n = kind === 'census' ? P.pop.cy.length : b - a + 1, j = kind === 'census' ? P.pop.cy.indexOf(year) : year - a; need(Number.isInteger(j) && j >= 0 && j < n, year);
  return once(`s${kind}${year}`, () => { const v = col(kind === 'census' ? P.pop.cen : P.pop.st); return Float64Array.from({ length: NST }, (_, i) => (v[i * n + j] < 0 ? NAN : v[i * n + j])); });
}
const flags = (j: number): string[] => once('cf' + j, () => { const f = new Array<string>(P.pop.cty[0].n).fill(''); for (const [k, ys, l] of P.pop.ex) if (ys.includes(j)) for (const i of l) f[i] = k; return f; });
/**
 * Megyei népesség július 1-jén, fő, a megyék közös sorrendjében (3235 érték, a mai megyebeosztásra vetítve); `NaN` = nincs dokumentált adat.
 * Évek: `histPopYears().county`; más évre kivételt dob. 2020 előtt a megyék összege a tagállami becslés; 2020-ban és 2024-ben a megyei adat a 2025-ös,
 * a tagállami a 2026-os kiadás, ezért kissé eltérnek. A szigetterületek egységeinél 2000-ben, 2010-ben és 2020-ban a népszámlálási szám áll.
 */
export function histCountyPop(year: number): Float64Array {
  const j = P.pop.y.indexOf(year); need(j >= 0, year);
  return once('c' + year, () => { const a = new Float64Array(P.pop.cty[0].n); for (let k = 0; k <= j; k++) { const q = col(P.pop.cty[k]); for (let i = 0; i < a.length; i++) a[i] += q[i]; } flags(j).forEach((f, i) => { if (f === 'none') a[i] = NAN; }); return a; });
}
/** A megyei sorok jelzője: `''` a megyére közzétett szám; `recode` ugyanaz a terület régi kóddal vagy névvel; `census` népszámlálási szám; `sum` teljes részek pontos összege; `alloc` becsült megosztás; `none` nincs adat. */
export function histCountyPopFlags(year: number): readonly string[] { const j = P.pop.y.indexOf(year); need(j >= 0, year); return flags(j); }
/** A megyei sorok minősége: `o` hivatalos, `d` számított (`sum`, `alloc`), `u` nincs adat. */
export function histCountyPopGrades(year: number): readonly string[] { return histCountyPopFlags(year).map((f) => (f === 'none' ? 'u' : f === 'sum' || f === 'alloc' ? 'd' : 'o')); }
/**
 * A 18 éven felüliek száma tagállamonként és ugyanannak a fájlnak a teljes népessége (arányhoz csak ez a nevező való, mert 2020-tól más kiadás, mint
 * a `histStatePop`), 56 érték; `NaN` = nincs adat (szigetterületek). Nem választójogosultak: az állampolgárságot a forrás nem méri. `estimate`: 2000–2025, koronkénti
 * adatok összege (minősége `d`); `census`: 2020 (hivatalos). Ismeretlen évre kivételt dob.
 */
export function histVotingAge(year: number, kind: 'estimate' | 'census' = 'estimate'): { pop18: Float64Array; total: Float64Array } {
  const [a, b] = P.pop.vy, n = b - a + 1; need(Number.isInteger(year) && (kind === 'census' ? year === 2020 : year >= a && year <= b), year);
  return once(`v${kind}${year}`, () => {
    const pop18 = new Float64Array(NST).fill(NAN), total = pop18.slice(), base = histStatePop(year, kind), v = col(P.pop.v18), t = col(P.pop.vt), c = col(P.pop.c18), j = year - a;
    col(P.pop.vst).forEach((st, i) => { pop18[st] = kind === 'census' ? c[i] : v[i * n + j]; total[st] = base[st] + (kind === 'census' ? 0 : t[i * n + j]); });
    return { pop18, total };
  });
}
