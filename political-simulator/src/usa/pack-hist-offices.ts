/**
 * hist-offices.json olvasója: a tagállamok választott végrehajtó tisztségviselői és a 982 legnagyobb település polgármesterei az öt történelmi kezdőnapon
 * (2001, 2009, 2017, 2021 és 2025 január 21.), valamint azok a dokumentált betöltők, akik nem személyei a többi csomagfájlnak (építő: tools/data/us/build-hist-offices.mjs,
 * leírás: tools/data/us/README-hist-offices.md).
 * Minden sor azt mutatja, ami a kezdőnapon dokumentált tény volt; a megbízatás vége, a később hivatalba lépők és a megbízott vezetők nincsenek benne. Az ismeretlen cella ismeretlen marad (`u`).
 * A sorok a személyt az állandó kulcsával (`realKey`) nevezik meg: a közös személysorszámot (`gi`) az olvasófelület (`data.ts`) teszi hozzá, mert azt a három személytár együtt határozza meg.
 * A betöltéskor semmi nem fejtődik vissza; minden függvény első hívásakor épül fel a táblája. A visszaadott tömbök közösek, nem módosíthatók.
 */
import raw from '../../data/usa/hist-offices.json' with { type: 'json' };
import type { IntCol, StrCol } from './pack.ts';
import { col, nameForms, txt } from './pack.ts';
import type { HistMeta, HistSource } from './pack-history.ts';

interface Dict { k: string[]; v: IntCol }
interface Table { p: IntCol; q: string; s: IntCol; sp: string; g: string; gs: string; n: string; f: Dict; src: IntCol }
interface Pack {
  meta: HistMeta; day: number[]; par: string[]; lx: string[]; rev: IntCol;
  ppl: { n: StrCol; q: IntCol; h: string; st: IntCol; al: [number, ...string[]][]; old: StrCol };
  may: { d: (Table & { t: Dict })[]; ch: string; cr: IntCol };
  off: { rk: string[]; d: (Table & { st: string; af: string; rv: string; lab: [number, string][] })[] };
  pend: [number, number, number, string, string, number, string, string, string][];
}
const P = raw as unknown as Pack, KINDS = ['LG', 'AG', 'SS', 'TR', 'AU', 'SP'] as const, ATTR = ['', 'D', 'R', 'I'];
const memo = new Map<string, unknown>();
const once = <T>(k: string, f: () => T): T => { if (!memo.has(k)) memo.set(k, f()); return memo.get(k) as T; };
const NONE: readonly never[] = [];

/** A `flag` mezők zárt kódlistája magyarul. */
export const HIST_OFFICES_FLAG_HU: Record<string, string> = {
  single_source: 'egyetlen forrás nevezi meg', since_conflict: 'a források más kezdőnapot is közölnek', since_day_differs: 'a források napra eltérő kezdetet közölnek', since_undocumented: 'a hivatalba lépés napja nincs dokumentálva', since_unverified: 'a kezdet nem igazolt',
  since_derived: 'a kezdet a megbízatás hosszából vagy a település rendjéből következik', since_is_election_day: 'a megadott kezdet a választás napja', start_day_unknown: 'a hivatalba lépésnek csak az éve vagy a hónapja ismert, és az a kezdőnapéval azonos',
  conflict: 'a források más betöltőt is megneveznek', party_conflict: 'a források más pártot is közölnek', party_dated: 'a pártot az életrajz évszámos pártadata adja a napra', party_checked: 'a párt tételes ellenőrzéssel eldöntve', party_label: 'a párt eredeti címkéjének nincs saját kódja', nonpartisan_office: 'pártmegjelölés nélkül betöltött tisztség',
  infobox_snapshot: 'a település szócikkének két korabeli változata nevezi meg', person_by_article: 'a személyt a szócikke azonosítja', corrected: 'tételes ellenőrzéssel eldöntött cella',
  year_precision: 'a források csak évet közölnek', year_table: 'évenkénti pártállás-táblázatból', end_undocumented: 'a megbízatás vége a forrásban nincs napra keltezve', overlapping_dates: 'a forrás hivatali idői átfedik egymást',
  open_claim_only: 'csak lezáratlan Wikidata-állítás van', ambiguous_dates: 'a hivatali idők csak évre pontosak, a napot nem döntik el', unverified: 'a talált név nem igazolt', article_not_confirmed: 'a kezdőnap betöltőjét a szócikk nem igazolja',
  acting_not_stored: 'a tisztséget megbízott látta el (a csomag nem nevezi meg)',
  rule_value_not_dated: 'a betöltés módja a szabálytábla értéke; a kezdőnapra nincs külön ellenőrizve', status_from_source: 'a betöltés módját a tisztség szócikke közli a napra', wikidata_undated: 'a Wikidata dátum nélkül nevezi meg', chosen_by_legislature: 'a törvényhozás választja',
  no_rule_cell: 'a tisztségről nincs dokumentált szabály', ex_officio: 'a szenátus elnöke viseli a címet', vacant_with_acting: 'betöltetlen; a feladatot megbízott látta el (a csomag nem nevezi meg)', merged_into_tr: 'a kincstárnokéval összevont tisztség', elective_office_ended: 'a választott tisztség a kezdőnapra megszűnt',
  subject_to_confirmation: 'kinevezve, a törvényhozás megerősítésére vár', announced_intention: 'bejelentett szándék a megüresedés esetére',
};

/** A fejléc (források, státuszok, megjegyzések). */
export function histOfficesMeta(): HistMeta { return P.meta; }
/** Egy oszlop (pl. `may.p`) forrásazonosítói: a fejléc `src` táblájának leghosszabb illeszkedő előtagja. */
export function histOfficesSourcesOf(column: string): string[] { let best = ''; for (const k of Object.keys(P.meta.src)) if ((column === k || column.startsWith(k + '.')) && k.length > best.length) best = k; return best ? P.meta.src[best] : []; }
/** Egy sorban álló forrásazonosító leírása: a fejléc sorai és a Wikipédia-lapváltozatok (`wp-<változat>`); `null` = ismeretlen azonosító. */
export function histOfficesSource(id: string): HistSource | null {
  return once('src', () => { const m = new Map(P.meta.sources.map((s) => [s.id, s])), W = m.get('wikipedia')!; for (const r of [...col(P.rev), ...col(P.may.cr), ...P.pend.map((x) => +x[7].slice(3))]) if (r) m.set('wp-' + r, { ...W, id: 'wp-' + r, title: `${W.title}: ${r}`, url: W.url + r }); return m; }).get(id) ?? null;
}

// ---------------------------------------------------------------- személyek

/** Egy betöltő, aki a szövetségi és a tagállami személytárban nem szerepel. Csak név, azonosító és az első ismert hivatalának tagállama; születési év és nem nincs a fájlban. */
export interface HistOfficePerson {
  /** Sorszám ebben a táblában. */
  row: number;
  /** Állandó kulcs (`realKey`): Wikidata-azonosító, ennek hiányában `x` + nyolc hexadecimális jegy, a többi személytár kulcsképzése szerint. */
  key: string;
  name: string; wikidata: string; st: number;
}
/** Az új személyek; a közös személysorszámban a meglévők után, ebben a sorrendben következnek. */
export function histOfficePeople(): readonly HistOfficePerson[] {
  return once('ppl', () => { const K = keyAt(), q = col(P.ppl.q), st = col(P.ppl.st); return txt(P.ppl.n).map((name, row) => ({ row, key: K(row), name, wikidata: q[row] ? K(row) : '', st: st[row] })); });
}
/** Minden névalak, amelyet kitalált szereplő nem kaphat: az új személyek neve, rövidített alakja, és a két tábla betöltőinek a forrásokban álló más írásmódja (a meglévő személyeké is). */
export function histOfficeNames(): readonly string[] { return once('names', () => [...new Set([...txt(P.ppl.n), ...P.ppl.al.flatMap((a) => a.slice(1) as string[])].flatMap(nameForms))]); }
/** Személykulcs a hivatkozási sorszám szerint: előbb az új személyek (Wikidata-azonosító vagy hash-kulcs), utánuk a meglévők. */
const keyAt = (): ((i: number) => string) => once('key', () => { const q = col(P.ppl.q), old = txt(P.ppl.old), n = q.length, h = new Uint16Array(n); let k = 0; for (let i = 0; i < n; i++) { h[i] = k; if (!q[i]) k++; } return (i: number): string => (i >= n ? old[i - n] : q[i] ? 'Q' + q[i] : 'x' + P.ppl.h.slice(8 * h[i], 8 * h[i] + 8)); });

// ---------------------------------------------------------------- közös cellák

export type HistSincePrec = 'd' | 'm' | 'y' | '';
interface Cell {
  /** A betöltő állandó személykulcsa; `''` = nincs megnevezett betöltő. */
  key: string;
  /** Pártkód a kezdőnapon; `''` = nincs dokumentálva. A pártonkívüli tisztség `NP`; a kód nélküli párt `O`. */
  party: string;
  /** A megszakítás nélküli szolgálat kezdete a dokumentált pontossággal (`ÉÉÉÉ`, `ÉÉÉÉ-HH` vagy `ÉÉÉÉ-HH-NN`); üres = nincs dokumentálva. Betöltetlen tisztségnél a megüresedés napja. */
  since: string; sincePrec: HistSincePrec;
  /** A cella és a kezdet minősége (`t` harmadlagos, `d` levezetett, `c` a szabálytáblából, `u` nem dokumentált vagy nem igazolt); a kezdeté üres, ha nincs kezdet. */
  grade: string; gradeSince: string;
  /** Az egyező források fajtáinak száma. */
  n: number;
  /** Jelzők (`HIST_OFFICES_FLAG_HU`) és forrásazonosítók (`histOfficesSource`). */
  flag: readonly string[]; src: readonly string[];
}
/** Napsorszám ISO-alakja a megadott pontossággal (a `core/calendar.ts` `iso` függvényével azonos eredmény, sok sorhoz gyorsabban). */
function isoOf(d: number, p: HistSincePrec): string {
  const z = d + 719468, era = Math.floor(z / 146097), e = z - era * 146097, y = Math.floor((e - Math.floor(e / 1460) + Math.floor(e / 36524) - Math.floor(e / 146096)) / 365), k = e - (365 * y + Math.floor(y / 4) - Math.floor(y / 100)), a = Math.floor((5 * k + 2) / 153), m = a < 10 ? a + 3 : a - 9;
  const Y = String(y + era * 400 + (m < 3 ? 1 : 0)); if (p === 'y') return Y; const M = Y + (m < 10 ? '-0' : '-') + m; if (p === 'm') return M; const D = k - Math.floor((153 * a + 2) / 5) + 1; return M + (D < 10 ? '-0' : '-') + D;
}
/** Egy nap táblájának cellái. */
function cells(T: Table): Cell[] {
  const K = keyAt(), p = col(T.p), s = col(T.s), f = T.f.k.map((x) => (x ? x.split(';') : [])), fi = col(T.f.v), src = col(T.src), rev = col(P.rev), L = P.lx, out: Cell[] = []; let si = 0, q = 0;
  for (let i = 0; i < T.g.length; i++) {
    const sincePrec = (T.sp[i] === '-' ? '' : T.sp[i]) as HistSincePrec, j = sincePrec ? si++ : -1, ids: string[] = []; let x = 0;
    for (let n = src[q++]; n > 0; n--) { x += src[q++]; ids.push(x < L.length ? L[x] : 'wp-' + rev[x - L.length]); }
    out.push({ key: p[i] < 0 ? '' : K(p[i]), party: P.par[parseInt(T.q[i], 36)], since: j < 0 ? '' : isoOf(s[j], sincePrec), sincePrec, grade: T.g[i], gradeSince: j < 0 ? '' : T.gs[j], n: +T.n[i], flag: f[fi[i]], src: ids });
  }
  return out;
}
const dayIx = (day: number): number => P.day.indexOf(day);

// ---------------------------------------------------------------- tisztségviselők

export type HistOfficeKind = (typeof KINDS)[number];
/** Egy választott tagállami végrehajtó tisztség a kezdőnapon. */
export interface HistOfficerCell extends Cell {
  st: number;
  /** `LG` kormányzóhelyettes, `AG` főügyész, `SS` államtitkár, `TR` kincstárnok, `AU` számvevő vagy pénzügyi ellenőr (a `rule` dönti el), `SP` oktatási vezető. */
  kind: HistOfficeKind;
  /** `held` betöltött; `vacant` választott, de betöltetlen; `appointed` nem választott (kinevezik, a törvényhozás választja vagy hivatalból viselik; személyt a tábla nem nevez meg); `none` nincs ilyen tisztség; `u` nincs dokumentált adat. */
  status: 'held' | 'vacant' | 'appointed' | 'none' | 'u';
  /** Pártonkívüli tisztség betöltőjének dokumentált pártkötődése; másutt üres. */
  attributed: string;
  /** A párt eredeti címkéje, ha nincs saját kódja (`party` = `O`); másutt üres. */
  lab: string;
  /** A tisztség szabálykulcsa (`exec.aud`, `exec.comp`, `gov.lg.elect` …); üres, ha nincs szabálycella. */
  rule: string;
}
/** A kezdőnap tisztségviselői: 56 egység × 6 tisztség, tagállam, azon belül `LG AG SS TR AU SP` sorrendben. Más napra üres lista. */
export function histOfficerCells(day: number): readonly HistOfficerCell[] {
  const d = dayIx(day); if (d < 0) return NONE;
  return once('off' + d, () => { const T = P.off.d[d], lab = new Map(T.lab), S = { h: 'held', v: 'vacant', a: 'appointed', x: 'none', u: 'u' } as const;
    return cells(T).map((c, i): HistOfficerCell => ({ st: Math.floor(i / 6), kind: KINDS[i % 6], status: S[T.st[i] as 'h'], ...c, attributed: ATTR[+T.af[i]], lab: lab.get(i) ?? '', rule: P.off.rk[+T.rv[i]] })); });
}
/** Egy tény, amely a kezdőnapon már el volt döntve vagy be volt jelentve, de még nem hatályosult. A hivatalba lépés napja a kezdőnapon nem volt ismert, ezért nincs tárolva. */
export interface HistOfficerPending { st: number; kind: HistOfficeKind; key: string; party: string; decided: number; grade: string; src: readonly string[]; flag: readonly string[] }
/** A kezdőnapon függő kinevezések (2021: Kalifornia államtitkára; 2025: Florida főügyésze). Más napra üres lista. */
export function histOfficerPendingCells(day: number): readonly HistOfficerPending[] { const d = dayIx(day); return d < 0 ? NONE : once('pend' + d, () => P.pend.filter((r) => r[0] === d).map(([, st, k, key, party, decided, grade, s, f]) => ({ st, kind: KINDS[k], key, party, decided, grade, src: [s], flag: [f] }))); }

// ---------------------------------------------------------------- polgármesterek

/** Egy település polgármestere (elöljárója) a kezdőnapon. */
export interface HistMayorCell extends Cell {
  /** A település sora: `mayorRows()` és `cityHeads()` sorrendje. */
  row: number;
  /** `held` dokumentált betöltő; `u` nincs dokumentált betöltő (megbízott vezető esetén is, `acting_not_stored` jelzővel). */
  status: 'held' | 'u';
  /** A tisztség magyar megnevezése; üres, ha nincs dokumentálva. A `party` a betöltő forrásbeli pártkötődése, nem szavazólapos jelölés. */
  title: string;
}
/** A kezdőnap polgármesterei a 982 település sorrendjében. Más napra üres lista. */
export function histMayorCells(day: number): readonly HistMayorCell[] {
  const d = dayIx(day); if (d < 0) return NONE;
  return once('may' + d, () => { const T = P.may.d[d], t = col(T.t.v); return cells(T).map((c, row): HistMayorCell => ({ row, status: c.key ? 'held' : 'u', ...c, title: T.t.k[t[row]] })); });
}
/** Hogyan választják **ma** a település polgármesterét, ahol dokumentált (180 hely): `voters` a választók, `council` a testület, `council_yearly` a testület évente (rotáció). Nem a kezdőnap ténye. */
export function mayorChosenBy(row: number): 'voters' | 'council' | 'council_yearly' | '' { return ({ d: 'voters', c: 'council', y: 'council_yearly' } as const)[P.may.ch[row] as 'd'] ?? ''; }
/** Az előző adat forrásazonosítója; üres = nincs adat. */
export function mayorChosenBySource(row: number): string { const r = col(P.may.cr)[row]; return r ? 'wp-' + r : ''; }

/** Lefedettség egy kezdőnapon; más napra csupa nulla. `top150u`: a 150 legnagyobb település ismeretlen cellái. */
export function histOfficesCoverage(day: number): { officers: { held: number; vacant: number; appointed: number; none: number; u: number }; mayors: { held: number; u: number; top150u: number } } {
  const officers = { held: 0, vacant: 0, appointed: 0, none: 0, u: 0 }, mayors = { held: 0, u: 0, top150u: 0 };
  for (const c of histOfficerCells(day)) officers[c.status]++; for (const c of histMayorCells(day)) { mayors[c.status]++; if (c.status === 'u' && c.row < 150) mayors.top150u++; } return { officers, mayors };
}
