/**
 * A tömörített oszlopok egyetlen leírása: minden oszlop szélessége, fajtája, tartománya és mértékegysége itt áll, és minden modul az itteni függvényekkel olvassa és írja.
 * Így két modul nem értelmezheti másként ugyanazt az oszlopot. Új oszlopot a COLS táblába kell felvenni.
 *
 * Fajták:
 *  - `q`: kvantált valós érték a [lo, hi] tartományon (1 karakter: 64 lépcső, 2 karakter: 4096 lépcső); `nd`: a `?` jel „nincs adat” jelentéssel megengedett (csak 1 karakteres oszlopban).
 *    Fokozatosan (lépésenként kis mértékben) változó mennyiség mindig 2 karakteres; 1 karakteres csak az, amit egy-egy esemény állít be. A szimuláció mindig a kvantált értéket olvassa vissza,
 *    soha nem tart mellette pontosabb másolatot (a betöltött és a folyamatosan futó világ így marad azonos);
 *  - `party`: pártkód (a párt `ch` karaktere) vagy jel: `_` független, `~` pártonkívüli tisztség, `-` betöltetlen, `?` nincs dokumentált adat, `!` a tisztség az egységben nem létezik;
 *  - `year`: év két karakteren (util.ts: encYear, yearAt). A 0 érték jelentése: a helynek nincs dokumentált betöltője, és még nem volt rá szimulált választás –
 *    ilyenkor a pártkód (ha párt áll ott) a modell becslése az egység alapértékéből, a felület „nincs dokumentált adat” jelöléssel mutatja, és lappangó személy sem tartozik hozzá;
 *  - `origin`: a tisztségviselő eredete (ORIGIN); `cur`: áramlat `id`-je vagy `.`; `flag`: `0` / `1`; `dist`: körzetszám két karakteren.
 * A kétosztatú (`top[0]` javára pozitív) oszlopokat a `bloc: 1` jelöli: a voters.ts `rebaseTop` függvénye ezeket fordítja át, ha a két országos tömb vezető pártja változik.
 */
import type { PartyId } from '../world/types.ts';
import { PCH, type UsCity, type UsSeatCols, type UsState } from './types.ts';
import { A64, dec1, dec2, get1, get2, stoch } from './util.ts';

export interface ColDef { w: 1 | 2; kind: 'q' | 'party' | 'year' | 'origin' | 'cur' | 'flag' | 'dist'; lo?: number; hi?: number; nd?: 1; bloc?: 1; per?: number; hu: string }

export const COLS = {
  'cty.de': { w: 2, kind: 'q', lo: -1.6, hi: 1.6, bloc: 1, hu: 'a megye tartós eltolódása a dokumentált 2024-es alapértékhez képest (logit)' },
  'cty.ds': { w: 2, kind: 'q', lo: -0.24, hi: 0.24, bloc: 1, hu: 'a megyei eltolódás üteme négy évre (logit)' },
  'cty.dx': { w: 2, kind: 'q', lo: -2, hi: 2, per: 2, hu: 'két népességi dimenzió (iskolázottság, összetétel) elmozdulása a kezdőnap óta, szórásegységben; megyénként két érték' },
  'cty.pg': { w: 2, kind: 'q', lo: -1.2, hi: 1.2, hu: 'népesség a kezdőnapi becsléshez képest (log-arány)' },
  'cty.bd': { w: 1, kind: 'q', lo: 0, hi: 1, nd: 1, bloc: 1, hu: 'a megyei testületben a top[0] tömb aránya (modellbecslés)' },
  'cty.ex': { w: 1, kind: 'party', hu: 'megyei vezető' },
  'cty.sh': { w: 1, kind: 'party', hu: 'seriff' },
  'cty.da': { w: 1, kind: 'party', hu: 'ügyész' },
  'cty.y': { w: 2, kind: 'year', hu: 'a megyei tisztség betöltőjének első megválasztása' },
  'cty.o': { w: 1, kind: 'origin', hu: 'a megyei tisztségviselő eredete' },
  'cty.fis': { w: 2, kind: 'q', lo: -1, hi: 1, hu: 'megyei költségvetési helyzet (−1 súlyos hiány … +1 bő tartalék)' },
  'cty.pol': { w: 2, kind: 'q', lo: 0, hi: 1, hu: 'megyei rendeleti irány (0 = baloldali/nyitott … 1 = jobboldali/szigorú)' },
  't2.m': { w: 1, kind: 'party', hu: 'polgármester (közép- és kisvárosok)' },
  't2.y': { w: 2, kind: 'year', hu: 'a polgármester első megválasztása' },
  't2.o': { w: 1, kind: 'origin', hu: 'a polgármester eredete' },
  't2.cb': { w: 1, kind: 'q', lo: 0, hi: 1, nd: 1, bloc: 1, hu: 'a tanácsban a top[0] tömb aránya (modellbecslés)' },
  't2.pg': { w: 2, kind: 'q', lo: -1.2, hi: 1.2, hu: 'népesség a kezdőnapi becsléshez képest (log-arány)' },
  't2.fis': { w: 2, kind: 'q', lo: -1, hi: 1, hu: 'költségvetési helyzet' },
  'sb.fis': { w: 2, kind: 'q', lo: -1, hi: 1, hu: 'iskolakörzeti költségvetési helyzet' },
  'sb.ten': { w: 2, kind: 'q', lo: 0, hi: 1, hu: 'feszültség az iskolakörzetben (tanterv, költségvetés, körzethatárok)' },
  'seat.p': { w: 1, kind: 'party', hu: 'testületi vagy kamarai hely pártkódja' },
  'seat.y': { w: 2, kind: 'year', hu: 'a megszakítás nélküli szolgálat első megválasztásának éve' },
  'seat.o': { w: 1, kind: 'origin', hu: 'a tisztségviselő eredete' },
  'ch.c': { w: 1, kind: 'cur', hu: 'a kamarai tag áramlata' },
  'ch.r': { w: 1, kind: 'flag', hu: 'a kezdőnapi dokumentált képviselő ül a helyen' },
  'ch.ln': { w: 1, kind: 'q', lo: -0.6, hi: 0.6, bloc: 1, hu: 'a tagállami körzet alapértékének eltolása a szimulált újrarajzolások óta (logit, modellbecslés)' },
  'so.p': { w: 1, kind: 'party', hu: 'kisebb, egész tagállamra szóló tisztség' },
  'so.y': { w: 2, kind: 'year', hu: 'a tisztségviselő első megválasztása' },
  'plan.of': { w: 2, kind: 'dist', hu: 'a lap körzete a tagállamon belül' },
  'plan.o2': { w: 2, kind: 'dist', hu: 'megosztott lap második körzete (`~~` = nincs)' },
  'plan.fr': { w: 1, kind: 'q', lo: 0, hi: 1, hu: 'a második körzetbe eső népesség aránya' },
  'plan.ln': { w: 2, kind: 'q', lo: -2.5, hi: 2.5, bloc: 1, hu: 'határok nélküli körzet eltérése a tagállam alapértékétől (logit)' },
  'el.cm': { w: 2, kind: 'q', lo: -1, hi: 1, bloc: 1, hu: 'megyei elnökválasztási különbség (arány)' },
  'el.hm': { w: 2, kind: 'q', lo: -1, hi: 1, bloc: 1, hu: 'képviselőházi különbség helyenként (arány)' },
  'cyc.stm': { w: 2, kind: 'q', lo: -1, hi: 1, bloc: 1, hu: 'tagállami elnökválasztási különbség (arány)' },
} as const satisfies Record<string, ColDef>;
export type ColName = keyof typeof COLS;
type QName = { [K in ColName]: (typeof COLS)[K]['kind'] extends 'q' ? K : never }[ColName];

// ---------------------------------------------------------------- kvantált oszlopok
const span = (c: ColDef): number => (c.w === 1 ? 63 : 4095);
/** Egy kvantált oszlop minden értéke valós számként (a „nincs adat” NaN). */
export function decQ(name: QName, s: string): Float64Array {
  const c: ColDef = COLS[name], lo = c.lo!, k = (c.hi! - lo) / span(c), raw = c.w === 1 ? dec1(s) : dec2(s), out = new Float64Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw[i] < 0 ? NaN : lo + raw[i] * k;
  return out;
}
/**
 * Valós értékek visszaírása egy kvantált oszlopba. `u`: ha megadott (0…1 közötti számokat adó függvény a lépés saját folyamából), valószínűségi kerekítés –
 * a durva (1 karakteres) oszlopok lassú elmozdulása így nem vész el a kerekítésben. A NaN „nincs adat” (csak `nd` oszlopban).
 */
export function encQ(name: QName, a: ArrayLike<number>, u?: () => number): string {
  const c: ColDef = COLS[name], lo = c.lo!, m = span(c), k = m / (c.hi! - lo), n = a.length, one = c.w === 1, o: number[] = new Array<number>(Math.min(CHUNK, n * c.w)).fill(0); let s = '', j = 0;
  for (let i = 0; i < n; i++) {
    const x = a[i];
    if (x !== x) { if (!c.nd) throw new Error(`oszlop ${name}: nincs adat érték nem megengedett`); o[j++] = 63; } // `?` (csak 1 karakteres oszlopban)
    else { const f = (x - lo) * k, q = Math.max(0, Math.min(m, u ? stoch(f, u()) : Math.round(f))); if (one) o[j++] = CODE[q]; else { o[j] = CODE[q >> 6]; o[j + 1] = CODE[q & 63]; j += 2; } }
    if (j === CHUNK) { s += String.fromCharCode.apply(null, o); j = 0; }
  }
  if (j === 0) return s; o.length = j; return s + String.fromCharCode.apply(null, o);
}
/** A 64 jelű ábécé jelkódjai (util.ts: A64), és a jelkódokból egyszerre szöveggé alakított szakasz hossza (páros). */
const CODE = Uint8Array.from(A64, (ch) => ch.charCodeAt(0)), CHUNK = 4096;
/** Egyetlen érték olvasása (ciklusban a decQ gyorsabb). */
export function getQ(name: QName, s: string, i: number): number {
  const c: ColDef = COLS[name], raw = c.w === 1 ? get1(s, i) : get2(s, i);
  return raw < 0 ? NaN : c.lo! + (raw * (c.hi! - c.lo!)) / span(c);
}
/** Azonos értékkel feltöltött oszlop `n` elemmel. */
export const fillQ = (name: QName, n: number, v: number): string => encQ(name, new Float64Array(n).fill(v));

// ---------------------------------------------------------------- a nagyvárosok mutatói
/** A `UsCity.fin` mezői: [eltolás a szövegben, jelek száma, az alsó határ tízezredekben]. Minden érték négy tizedesre kerekített szám (util.ts: r4), ezért az egész tízezredekként tárolt alak veszteség nélküli. */
const FIN = { bal: [12, 3, -5000], debt: [15, 3, 0], ap: [18, 4, 0], cf: [22, 3, 0] } as const;
function finGet(s: string, at: number, w: number, lo: number): number { let v = 0; for (let i = at; i < at + w; i++) v = v * 64 + get1(s, i); return (v + lo) / 1e4; }
function finSet(s: string, at: number, w: number, lo: number, x: number): string {
  let v = Math.round(x * 1e4) - lo, o = ''; if (!(v >= 0 && v < 64 ** w)) throw new Error('nagyvárosi mutató a tárolható tartományon kívül: ' + x); for (let i = 0; i < w; i++) { o = A64[v % 64] + o; v = Math.floor(v / 64); } return s.slice(0, at) + o + s.slice(at + w);
}
/** A `finRead` / `finText` munkatömbjének helyei: 0–3 a négy rendeleti irány, majd az egyenleg, az adósság, a megítélés és a konfliktus. */
export const F_BAL = 4, F_DEBT = 5, F_AP = 6, F_CF = 7;
/** Egy város minden mutatója egyszerre (városonkénti lépésekhez: egy kibontás és egy visszaírás); ugyanazok az értékek, mint a `cityFin` olvasásaié. */
export function finRead(s: string, o: Float64Array): void {
  for (let d = 0; d < 4; d++) o[d] = (get1(s, 3 * d) * 4096 + get1(s, 3 * d + 1) * 64 + get1(s, 3 * d + 2)) / 1e4;
  o[F_BAL] = (get1(s, 12) * 4096 + get1(s, 13) * 64 + get1(s, 14) - 5000) / 1e4; o[F_DEBT] = (get1(s, 15) * 4096 + get1(s, 16) * 64 + get1(s, 17)) / 1e4;
  o[F_AP] = (get1(s, 18) * 262144 + get1(s, 19) * 4096 + get1(s, 20) * 64 + get1(s, 21)) / 1e4; o[F_CF] = (get1(s, 22) * 4096 + get1(s, 23) * 64 + get1(s, 24)) / 1e4;
}
/** A mutatók egész tízezredekben, ellenőrzött tartománnyal (ugyanaz a feltétel, mint a mezőnkénti írásnál). */
const fin4 = (x: number, lo: number, m: number): number => { const v = Math.round(x * 1e4) - lo; if (!(v >= 0 && v < m)) throw new Error('nagyvárosi mutató a tárolható tartományon kívül: ' + x); return v; };
export function finText(o: Float64Array): string {
  const C = CODE, a = fin4(o[0], 0, 262144), b = fin4(o[1], 0, 262144), c = fin4(o[2], 0, 262144), d = fin4(o[3], 0, 262144), e = fin4(o[F_BAL], -5000, 262144), f = fin4(o[F_DEBT], 0, 262144), g = fin4(o[F_AP], 0, 16777216), h = fin4(o[F_CF], 0, 262144);
  return String.fromCharCode(C[a >> 12], C[(a >> 6) & 63], C[a & 63], C[b >> 12], C[(b >> 6) & 63], C[b & 63], C[c >> 12], C[(c >> 6) & 63], C[c & 63], C[d >> 12], C[(d >> 6) & 63], C[d & 63],
    C[e >> 12], C[(e >> 6) & 63], C[e & 63], C[f >> 12], C[(f >> 6) & 63], C[f & 63], C[g >> 18], C[(g >> 12) & 63], C[(g >> 6) & 63], C[g & 63], C[h >> 12], C[(h >> 6) & 63], C[h & 63]);
}
/** Egy nagyváros mutatóinak nézete: minden olvasás az állapotból bont ki, minden írás azonnal oda ír vissza (külön másolat nincs). */
export class CityFin {
  readonly c: { fin: string };
  constructor(c: { fin: string }) { this.c = c; }
  /** A négy rendeleti irány (0…1); egy elem írása: `setPol`. */
  get pol(): number[] { const s = this.c.fin; return [finGet(s, 0, 3, 0), finGet(s, 3, 3, 0), finGet(s, 6, 3, 0), finGet(s, 9, 3, 0)]; }
  set pol(a: readonly number[]) { for (let d = 0; d < 4; d++) this.setPol(d, a[d]); }
  setPol(d: number, v: number): void { this.c.fin = finSet(this.c.fin, 3 * d, 3, 0, v); }
  get bal(): number { return finGet(this.c.fin, ...FIN.bal); } set bal(v: number) { this.c.fin = finSet(this.c.fin, ...FIN.bal, v); }
  get debt(): number { return finGet(this.c.fin, ...FIN.debt); } set debt(v: number) { this.c.fin = finSet(this.c.fin, ...FIN.debt, v); }
  get ap(): number { return finGet(this.c.fin, ...FIN.ap); } set ap(v: number) { this.c.fin = finSet(this.c.fin, ...FIN.ap, v); }
  get cf(): number { return finGet(this.c.fin, ...FIN.cf); } set cf(v: number) { this.c.fin = finSet(this.c.fin, ...FIN.cf, v); }
}
export const cityFin = (c: Pick<UsCity, 'fin'>): CityFin => new CityFin(c);
/** Kezdőérték: semleges rendeleti irányok és megítélés, nulla egyenleg, adósság és konfliktus. */
export const FIN0 = ((): string => { const c = { fin: 'A'.repeat(25) }, f = new CityFin(c); f.pol = [0.5, 0.5, 0.5, 0.5]; f.bal = 0; f.ap = 50; return c.fin; })();

// ---------------------------------------------------------------- pártkódok
export const IND = '_', NONPART = '~', EMPTY = '-', NODATA = '?', ABSENT = '!';
/** Egy pártkód-karakter jelentése. */
export type ChParty = { k: 'party'; id: PartyId } | { k: 'ind' | 'np' | 'vac' | 'unk' | 'none' };
/** A párt kódja az oszlopokban; ismeretlen azonosítóra hibát dob (a független jele IND). */
export function chOf(us: UsState, id: PartyId): string {
  if (id === '') return IND;
  for (const p of us.par) if (p.id === id) return p.ch;
  throw new Error('ismeretlen párt az oszlopkódoláshoz: ' + id);
}
export function partyAt(us: UsState, ch: string): ChParty {
  switch (ch) { case IND: return { k: 'ind' }; case NONPART: return { k: 'np' }; case EMPTY: return { k: 'vac' }; case NODATA: return { k: 'unk' }; case ABSENT: return { k: 'none' }; }
  for (const p of us.par) if (p.ch === ch && p.end === undefined) return { k: 'party', id: p.id };
  for (const p of us.par) if (p.ch === ch) return { k: 'party', id: p.id };
  return { k: 'unk' };
}
/** A kód pártazonosítója, vagy null, ha a kód nem pártot jelöl. */
export const idAt = (us: UsState, ch: string): PartyId | null => { const x = partyAt(us, ch); return x.k === 'party' ? x.id : null; };
export interface ColTally { seats: Record<PartyId, number>; ind: number; np: number; vacant: number; unknown: number; none: number; n: number }
const COUNT = new Int32Array(128);
/** Az oszlop jeleinek darabszáma a jel kódja szerint (minden pártkód és jel ASCII; az idegen jelek a 127-es rekeszbe esnek, amely soha nem pártkód). Közös munkatömb: a következő hívásig érvényes. */
export function countCh(col: string): Int32Array {
  const n = COUNT.fill(0); for (let i = 0; i < col.length; i++) { const c = col.charCodeAt(i); n[c < 127 ? c : 127]++; } return n;
}
/** Egy pártkód-oszlop megszámolása. A betöltetlen, a nem dokumentált és a nem létező hely külön számláló: soha nem olvad a függetlenek közé. */
export function tally(us: UsState, col: string): ColTally {
  const t: ColTally = { seats: {}, ind: 0, np: 0, vacant: 0, unknown: 0, none: 0, n: col.length }, by = countCh(col);
  for (let c = 0; c < 128; c++) {
    const n = by[c]; if (!n) continue; const x = partyAt(us, String.fromCharCode(c));
    if (x.k === 'party') t.seats[x.id] = (t.seats[x.id] ?? 0) + n; else if (x.k === 'ind') t.ind += n; else if (x.k === 'np') t.np += n; else if (x.k === 'vac') t.vacant += n; else if (x.k === 'unk') t.unknown += n; else t.none += n;
  }
  return t;
}
/** Szabad pártkód új párthoz: a PCH első olyan karaktere, amelyet sem élő párt, sem a megadott oszlopok egyike nem használ. */
export function freeCh(us: UsState, usedInCols: string): string {
  for (const ch of PCH) { if (us.par.some((p) => p.ch === ch && p.end === undefined)) continue; if (usedInCols.includes(ch)) continue; return ch; }
  throw new Error('elfogytak a pártkódok');
}

// ---------------------------------------------------------------- eredet, helyoszlopok
/**
 * A tisztségviselő eredete (honnan került a helyre): `-` a közéleten kívülről, `c` városi tanács, `b` megyei testület, `s` iskolaszék, `m` polgármester,
 * `e` megyei tisztség (vezető, seriff, ügyész), `l` tagállami alsóház, `u` tagállami felsőház, `w` egész tagállamra szóló tisztség, `h` képviselőház, `?` nincs adat (dokumentált kezdőnapi tisztségviselő).
 */
export const ORIGIN = { out: '-', council: 'c', board: 'b', school: 's', mayor: 'm', county: 'e', lower: 'l', upper: 'u', statewide: 'w', house: 'h', unknown: '?' } as const;
export const ORIGIN_HU: Record<string, string> = { '-': 'a közéleten kívülről érkezett', c: 'városi tanácstag volt', b: 'megyei testületi tag volt', s: 'iskolaszéki tag volt', m: 'polgármester volt', e: 'megyei tisztséget töltött be', l: 'tagállami alsóházi képviselő volt', u: 'tagállami szenátor volt', w: 'egész tagállamra szóló tisztséget töltött be', h: 'képviselőházi tag volt', '?': 'nincs adat' };
/** Üres helyoszlopok `n` helyre (minden hely betöltetlen, év és eredet nélkül). */
export const emptySeats = (n: number, ch: string = EMPTY): UsSeatCols => ({ p: ch.repeat(n), y: 'AA'.repeat(n), o: '?'.repeat(n) });
