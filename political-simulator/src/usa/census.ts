/**
 * Népesség, népszámlálás, mandátumelosztás és körzetbeosztás.
 *  - Évente: az egységek, megyék és települések népességének becslése (természetes változás, belföldi vándorlás a tagállami gazdaságból, bevándorlás).
 *  - Tízévente (a 0-ra végződő évek április 1-je): népszámlálás; a képviselőházi helyek újraosztása az egyenlő arányok módszerével (minden tagállamnak legalább egy hely);
 *    az elektorszámok ebből következnek; a tagállamok új kongresszusi beosztást fogadnak el a saját szabályuk szerint (törvényhozás, bizottság, bíróság), amely a következő
 *    Kongresszustól hatályos. Az egységes pártirányítású törvényhozás a saját javára rajzol (a mérték a szabályoktól és a bírói kontrolltól függ); per indulhat ellene.
 *  - A kongresszusi beosztás a térképi lapok fölötti hozzárendelés (legfeljebb két körzet laponként); a tagállami kamarákhoz nem készül szimulált térkép: az újrarajzolás
 *    a körzetek alapértékét tolja el (`UsChamber.ln`, jelölt modellbecslés).
 * Követelmények: népességi eltérés ≤ 0,5%, összefüggő körzetek, az egyenlő arányok módszere visszaadja a 2020-as dokumentált elosztást; egy tagállam beosztása ≤ 30 ms, egy népszámlálás ≤ 0,6 s.
 *
 * Egyszerűsítések (modellfeltevések, a felület is így nevezi meg őket): a körzeteket a rajzolás napján érvényes népességbecslésre egyensúlyozza ki; egy lapot legfeljebb két körzet oszt meg; a vízzel
 * elválasztott területrészeket a legközelebbi lap köti össze; a kisebbségi választókra vonatkozó szövetségi előírásokat a lapok adataiból nem lehet ellenőrizni, ezért a rajzoló nem veszi figyelembe;
 * minden bizottság pártsemleges; a törvényhozási körzetek eltolása az elfogadás napjától számít.
 *
 * Írt mezők: `us.geo` (minden mező), `us.st[]` (`pop`, `ev`, `hs`, `evN`, `hsN`), `us.cty.pg`, `us.loc.city[].pg`, `us.loc.t2.pg`, `us.st[].leg[].ln`.
 * Események: `init`, `year`, `due:census`, `due:apport`, `due:redist`, `due:plan`, `ruling` (körzethatár-ügy), `rule` (a Ház létszáma, újrarajzolási szabály), `month` (évtized közbeni
 * kezdeményezés: páratlan év márciusa, az új törvényhozások megalakulása után).
 * Saját kiegészítő állapot: `us.x.census` – a mandátumelosztás alapjául szolgáló népszámlálás éve, a bevándorlás-politika kezdőnapi állása, a szövetségi bíróság elé vitt térképügyek.
 */
import type { PartyId, World } from '../world/types.ts';
import { CAPS, type UsPlan, type UsRedist, type UsState } from './types.ts';
import { dayOf, ymd } from '../core/calendar.ts';
import { dexp, dlog } from '../core/dmath.ts';
import { nextDue, schedule, unschedule } from './calendar.ts';
import { checker } from './check.ts';
import { NONPART, chOf, decQ, encQ, getQ } from './cols.ts';
import * as D from './data.ts';
import { note, on } from './hooks.ts';
import { count, int, num, pct, usLog } from './log.ts';
import { USPS, stOf } from './office.ts';
import { dist, live, mainAxis, party, stateSty } from './parties.ts';
import { countyGrowth, faceMap, overlap, packSplits, planAt, planErrors, splitRange, splitsOf } from './plan.ts';
import { congressStart, fedNum, nextRegular, stRule } from './rules.ts';
import { petition } from './scotus.ts';
import { rebuildHouse } from './seats.ts';
import { stateCourt } from './states.ts';
import { clamp, clamp01, enc2, expit, keys, logit, r4, rngFor, usOf, usRng, yearOf } from './util.ts';
import { baseShares } from './voters.ts';

declare module './types.ts' { interface UsExt { census?: {
  /** az utolsó mandátumelosztás alapjául szolgáló népszámlálás éve; a bevándorlási terület szövetségi állása az első éves lépéskor (a későbbi eltérés hat a nemzetközi vándorlásra) */
  ap: number; im?: number;
  /** a Legfelsőbb Bíróság elé vitt térképügyek: ügyazonosító → tagállam */
  su: Record<string, number>;
} } }

/** Az egyenlő arányok (Huntington–Hill) módszere: `seats` hely elosztása a népességek között, egységenként legalább `min` hellyel. Tiszta függvény. */
export function apportion(pops: readonly number[], seats: number, min = 1): number[] {
  const n = pops.map(() => min); let left = seats - min * pops.length;
  if (left < 0 || !Number.isInteger(seats) || !Number.isInteger(min) || min < 0) throw new Error(`a mandátumok nem oszthatók el: ${seats} hely, ${pops.length} egység, legalább ${min}`);
  if (left > 0 && !pops.some((p) => p > 0)) throw new Error('mandátumelosztás népesség nélkül');
  // a következő hely annak jár, ahol népesség² / (s·(s+1)) a legnagyobb; egyenlőségnél a kisebb sorszám (hely nélküli egység előbb kap)
  const q = (i: number): number => (!(pops[i] > 0) ? -1 : n[i] === 0 ? Infinity : (pops[i] * pops[i]) / (n[i] * (n[i] + 1)));
  const pr = pops.map((_, i) => q(i));
  for (; left > 0; left--) { let b = 0; for (let i = 1; i < pr.length; i++) if (pr[i] > pr[b]) b = i; n[b]++; pr[b] = q(b); }
  return n;
}
/** A következő népszámlálás éve; az egység népessége a megadott napon (becslés a legutóbbi népszámlálásból és az éves változásból). */
export function nextCensus(us: UsState): number { return us.geo.cen + 10; }
/** Az egység népessége: a kezdőnapon a legutóbbi dokumentált becslés, később a modell évente léptetett értéke (fő). */
export function popOf(us: UsState, st: number): number { return us.st[st].pop; }

// ================================================================ körzetrajzolás a térképi lapok fölött
/** Egy tagállam lapjainak szomszédsági gráfja helyi sorszámokkal. A vízzel elválasztott részeket a legközelebbi lappal kapcsolja össze egy 0 km hosszú él (a körzet a vízen át is összefüggő, mint a dokumentált beosztásokban). */
interface Graph { n: number; f0: number; off: Int32Array; nb: Int32Array; km: Float64Array; cty: Int32Array; nc: number; sum: number;
  /** az élek súlya a kiegyenlítésben (`km` + 0,01), laponként az összegük, és a nagyobb sorszámú szomszédokhoz vezető élek külön listája (az eredeti sorrendben) */
  ks: Float64Array; all: Float64Array; uo: Int32Array; un: Int32Array; uk: Float64Array;
  /** a szomszédok laponként kétszer egymás után (az `i` lapé `2·off[i]`-től): a tetszőleges helyen kezdett körbejárás így egyetlen folytonos szakasz; az élek ellenkező irányú párja és kiinduló lapja */
  nn: Int32Array; rev: Int32Array; src: Int32Array }
const GRAPH: (Graph | undefined)[] = [];
function graphOf(st: number): Graph {
  const hit = GRAPH[st]; if (hit) return hit;
  const f = D.facesOf('st', st), n = f.length, f0 = n ? f[0] : 0, G = D.faceGraph(), F = D.faceCols(), adj: [number, number][][] = Array.from({ length: n }, () => []); let sum = 0;
  for (let i = 0; i < n; i++) { if (f[i] !== f0 + i) throw new Error('a tagállam lapjai nem folytonos sorban állnak: ' + D.stInfo(st).usps); for (let k = G.off[f[i]]; k < G.off[f[i] + 1]; k++) { const j = G.nb[k] - f0; if (j >= 0 && j < n) { adj[i].push([j, G.km[k]]); sum += G.km[k] / 2; } } }
  // részek felderítése és összekapcsolása a legközelebbi címkepontok között, a legnagyobb résztől kifelé
  const comp = new Int32Array(n).fill(-1), parts: number[][] = [];
  for (let i = 0; i < n; i++) if (comp[i] < 0) { const q = [i]; comp[i] = parts.length; for (let k = 0; k < q.length; k++) for (const [j] of adj[q[k]]) if (comp[j] < 0) { comp[j] = parts.length; q.push(j); } parts.push(q); }
  if (parts.length > 1) {
    const P = Array.from(f, (x) => D.labelPoint(x)), order = parts.map((_, i) => i).sort((a, b) => parts[b].length - parts[a].length || a - b), main = parts[order[0]].slice(), rest = order.slice(1);
    while (rest.length) {
      let bd = Infinity, br = 0, bi = parts[rest[0]][0], bj = main[0];
      rest.forEach((r, k) => { for (const i of parts[r]) for (const j of main) { const dx = P[i][0] - P[j][0], dy = P[i][1] - P[j][1], d = dx * dx + dy * dy; if (d < bd) { bd = d; br = k; bi = i; bj = j; } } });
      adj[bi].push([bj, 0]); adj[bj].push([bi, 0]); main.push(...parts[rest[br]]); rest.splice(br, 1);
    }
  }
  const off = new Int32Array(n + 1), nb: number[] = [], km: number[] = []; for (let i = 0; i < n; i++) { for (const [j, k] of adj[i]) { nb.push(j); km.push(k); } off[i + 1] = nb.length; }
  const cid = new Map<number, number>(), cty = new Int32Array(n); for (let i = 0; i < n; i++) { const c = F.cty[f[i]]; let k = cid.get(c); if (k === undefined) cid.set(c, (k = cid.size)); cty[i] = k; }
  const ks = Float64Array.from(km, (x) => x + 0.01), all = new Float64Array(n), uo = new Int32Array(n + 1), un: number[] = [], uk: number[] = [];
  for (let i = 0; i < n; i++) { for (let e = off[i]; e < off[i + 1]; e++) { all[i] += ks[e]; if (nb[e] > i) { un.push(nb[e]); uk.push(km[e]); } } uo[i + 1] = un.length; }
  const nn = new Int32Array(2 * nb.length), rev = new Int32Array(nb.length).fill(-1), src = new Int32Array(nb.length);
  for (let i = 0; i < n; i++) { const o = off[i], c = off[i + 1] - o; for (let k = 0; k < c; k++) { src[o + k] = i; nn[2 * o + k] = nn[2 * o + c + k] = nb[o + k]; } }
  for (let i = 0; i < n; i++) for (let e = off[i]; e < off[i + 1]; e++) if (rev[e] < 0) { const j = nb[e]; let k = off[j]; while (k < off[j + 1] && (nb[k] !== i || rev[k] >= 0)) k++; if (k === off[j + 1] || k === e) throw new Error('a lapok szomszédsága nem kölcsönös: ' + D.stInfo(st).usps); rev[e] = k; rev[k] = e; }
  return (GRAPH[st] = { n, f0, off, nb: Int32Array.from(nb), km: Float64Array.from(km), cty, nc: cid.size, sum: sum || 1, ks, all, uo, un: Int32Array.from(un), uk: Float64Array.from(uk), nn, rev, src });
}

/** A rajzolás céljának súlyai (modellfeltevések; mérce nincs az adatcsomagban; a hangolás a rajzolt beosztások határhosszát a dokumentált 2024-es beosztáshoz mérte, és azt nézte, hogy a két ellentétes pártos terv országosan mintegy húsz várható hellyel térjen el). Egység: egy várható képviselőházi hely. */
const W_CUT = 0.3, W_CTY = 0.045, W_MOVE = 0.35, W_POP = 0.3, W_SEAT = 5, W_FAIR = 1.1;
/** A körzet várható eredményének bizonytalansága (logisztikus szórásparaméter logitban: az országos hangulat és a helyi eltérések együtt; modellfeltevés, mérce: az országos képviselőházi elmozdulás és a versenyek egyedi szórása a dokumentált sorokban együtt mintegy 0,3 logit). */
const SEAT_S = 0.17;
/** A rajzolás közben megengedett átmeneti népességi eltérés; a végső kiegyenlítés laponkénti megosztással ezt a megengedett határ alá viszi. */
const LOOSE = 0.045;
/** A megengedett legnagyobb népességi eltérés a kész beosztásban (a követelmény 0,5%). */
export const POP_TOL = 0.005;
/** A helyi keresés kezdő „hőmérséklete” (a célfüggvény egységében), és hány lépésenként vágja újra két szomszédos körzet közös területét (a keresés technikai beállításai). */
const TEMP = 0.3, RECUT = 8;
/** Várható helyek aránya a kétpárti log-esélyből. */
const winP = (l: number): number => 1 / (1 + dexp(-l / SEAT_S));
/** A szavazatarányhoz tartozó méltányos helyarány a hatékonysági rés mércéje szerint: a helyek előnye a szavazatok előnyének kétszerese. */
const fairShare = (v: number): number => clamp01(0.5 + 2 * (v - 0.5));

interface Task {
  g: Graph; n: number;
  /** a kiinduló beosztás (0-tól számozott körzetek, −1 = nincs) és körzeteinek száma */
  ref: Int16Array; m: number;
  /** laponként a népesség, a kétpárti szavazat és ebből a `top[0]` szavazata */
  pop: Float64Array; vw: Float64Array; vd: Float64Array;
  /** pártos cél: a várható helyek súlya a `top[0]` javára (−1…1); semleges rajzolásnál 0, ekkor a méltányos helyarányhoz közelít */
  bias: number;
  /** 1: a pontos kiegyenlítés sikertelensége esetén a részben kiegyenlített beosztás is elfogadható (végső tartalék) */
  whole?: 1;
}
interface Drawn { a: Int16Array; b: Int16Array; fr: Uint8Array }

/** A rajzoló véletlenfolyama: a core/rng.ts `next` lépése egész tömbön (ugyanaz a sorozat; a négy szó előjeles 32 bites egész). */
function rnd(s: Int32Array): number {
  const b = s[1], c = s[2], d = s[3], t = (((s[0] + b) | 0) + d) | 0;
  s[3] = (d + 1) | 0; s[0] = b ^ (b >>> 9); s[1] = (c + (c << 3)) | 0; s[2] = (((c << 21) | (c >>> 11)) + t) | 0; return (t >>> 0) / 4294967296;
}
/**
 * Egy rajzolás munkatere. A rajzoló lépései külön, kis függvények ezen a tárgyon: egy népszámláláskor alig néhány tucat térkép készül, ezért a futásidő nagy részét a fordító vinné el, ha egyetlen nagy függvényt kellene
 * (többször) optimalizálnia. A tárgy minden mezője tömb vagy rögzített egész, a változó számok az `x` és az `i` tömbben állnak: így az alakja soha nem változik.
 */
interface Work {
  g: Graph; n: number; N: number; M: number; r: Int32Array;
  /** laponként az első és a második körzet (−1 = nincs) és a megosztás aránya; a kiinduló beosztás; népesség és szavazatok */
  a: Int16Array; b: Int16Array; fr: Uint8Array; ref: Int16Array; pop: Float64Array; vw: Float64Array; vd: Float64Array;
  /** körzetenként a népesség, a kétpárti szavazat, a `top[0]` szavazata és a lapok száma */
  dp: Float64Array; dw: Float64Array; dd: Float64Array; dn: Int32Array;
  /** összefüggőség: keresett és bejárt lapok bélyege (az aktuális érték: `i[TICK]`), sor; a kiegyenlített körzetek eggyel eltolt sorszámmal (a 0. elem – nincs második körzet – mindig 1) */
  need: Int32Array; seen: Int32Array; line: Int32Array; done: Uint8Array;
  /** kiegyenlítés: a leváló lapok, a leváló részek sora, a körzetpárok közös határéleinek száma, a körzetek pontszáma, a csak a jelölthöz tartozó lapok; a jelölt lapok pontszáma, sorszáma és célkörzete */
  tail: Int32Array; flood: Int32Array; near: Int32Array; score: Float64Array; own: Int32Array; cv: Float64Array; cf: Int32Array; ct: Int32Array;
  /** újravágás: a két körzet közös területe (növekvő sorrendben, `i[AREA]` lap), a jelenlegi és a legjobb felosztás; a feszítőfa: a terület jelei, majd a bejárás sorrendjében a lap, a szülő helye, a részfa népessége, az oldala */
  R: Int32Array; half: Int16Array; keep: Int16Array; mk: Uint8Array; tq: Int32Array; up: Int32Array; acc: Float64Array; side: Uint8Array;
  /** az élek bitjei: 1, ha az él kisebb sorszámú körzetből nagyobba vezet (csak a kisimítás alatt érvényes; a `recom` frissíti) */
  eb: Int32Array;
  x: Float64Array; i: Int32Array;
}
/** A `Work.x` helyei: egy körzet átlagos népessége, a feszítőfa legjobb vágásának népességi hibája. A `Work.i` helyei: bélyeg, a terület lapjainak száma, a vágás helye a bejárásban, fordított-e a vágás. */
const AVG = 0, ERR = 1, TICK = 0, AREA = 1, CUT = 2, INV = 3;

function work(t: Task, r: Int32Array): Work {
  const { g, n, pop, vw, vd } = t, N = g.n, M = Math.max(n, t.m) + 1, f8 = (k: number): Float64Array => new Float64Array(k), i4 = (k: number): Int32Array => new Int32Array(k), i2 = (k: number): Int16Array => new Int16Array(k), u1 = (k: number): Uint8Array => new Uint8Array(k);
  let P = 0; for (let i = 0; i < N; i++) P += pop[i]; const x = f8(2); x[AVG] = P / n;
  return { g, n, N, M, r, a: Int16Array.from(t.ref), b: i2(N).fill(-1), fr: u1(N), ref: Int16Array.from(t.ref), pop, vw, vd, dp: f8(M), dw: f8(M), dd: f8(M), dn: i4(M), need: i4(N), seen: i4(N), line: i4(N), done: u1(M + 1),
    tail: i4(N), flood: i4(N), near: i4(M * M), score: f8(M), own: i4(N), cv: f8(N), cf: i4(N), ct: i4(N), R: i4(N), half: i2(N), keep: i2(N), mk: u1(N), tq: i4(N + 1), up: i4(N + 1), acc: f8(N), side: u1(N), eb: i4((g.nb.length + 31) >> 5), x, i: i4(4) };
}
/** A lap a körzet nélküliek közé kerül, illetve átkerül a `d` körzetbe. */
function leave(W: Work, f: number): void { const o = W.a[f]; W.dp[o] -= W.pop[f]; W.dw[o] -= W.vw[f]; W.dd[o] -= W.vd[f]; W.dn[o]--; W.a[f] = -1; }
function move(W: Work, f: number, d: number): void { if (W.a[f] >= 0) leave(W, f); W.a[f] = d; W.dp[d] += W.pop[f]; W.dw[d] += W.vw[f]; W.dd[d] += W.vd[f]; W.dn[d]++; }

// ---------------------------------------------------------------- összefüggőség
/** A körzet a lap nélkül is összefüggő (és nem üres) marad-e: a lap körzetbeli szomszédai elérik-e egymást. A bejárás a közeli lapokkal kezdi, és az utolsó keresett lapnál megáll. */
function free(W: Work, f: number, d: number): boolean {
  const { a, b, need, seen, line } = W, { off, nb } = W.g, tick = ++W.i[TICK]; let first = -1, left = 0;
  for (let e = off[f], e1 = off[f + 1]; e < e1; e++) { const j = nb[e]; if ((a[j] === d || b[j] === d) && need[j] !== tick) { need[j] = tick; if (first < 0) first = j; left++; } }
  if (left < 2) return left === 1; seen[f] = tick; seen[first] = tick; line[0] = first; left--;
  for (let h = 0, top = 1; h < top; h++) { const x = line[h]; for (let e = off[x], e1 = off[x + 1]; e < e1; e++) { const j = nb[e]; if (seen[j] === tick || (a[j] !== d && b[j] !== d)) continue; seen[j] = tick; if (need[j] === tick && --left === 0) return true; line[top++] = j; } }
  return false;
}
/**
 * A még ki nem egyenlített körzetek uniója (`done` szerint) összefüggő és nem üres-e a `cut` első `c` lapja nélkül. Feltétel: a kivett lapokkal együtt az unió összefüggő volt, ezért minden megmaradó rész
 * határos valamelyik kivett lappal, és elég a kivett lapok szomszédainak egymásból való elérhetőségét nézni.
 */
function restWhole(W: Work, cut: Int32Array, c: number): boolean {
  const { a, b, need, seen, line, done } = W, { off, nb } = W.g, tick = ++W.i[TICK]; let first = -1, left = 0; for (let i = 0; i < c; i++) seen[cut[i]] = tick;
  for (let i = 0; i < c; i++) { const f = cut[i]; for (let e = off[f], e1 = off[f + 1]; e < e1; e++) { const j = nb[e]; if (seen[j] !== tick && need[j] !== tick && (done[a[j] + 1] & done[b[j] + 1]) === 0) { need[j] = tick; left++; if (first < 0) first = j; } } }
  if (left < 2) return left === 1; seen[first] = tick; line[0] = first; left--;
  for (let h = 0, top = 1; h < top; h++) { const x = line[h]; for (let e = off[x], e1 = off[x + 1]; e < e1; e++) { const j = nb[e]; if (seen[j] === tick || (done[a[j] + 1] & done[b[j] + 1]) !== 0) continue; seen[j] = tick; if (need[j] === tick && --left === 0) return true; line[top++] = j; } }
  return false;
}

// ---------------------------------------------------------------- a kiinduló beosztás rendbetétele
/** Összefüggő körzetek: a körzetek kisebb, különálló részei körzet nélkül maradnak. */
function tidy(W: Work): void {
  const { a, N, pop, line } = W, { off, nb } = W.g, lab = new Int32Array(N).fill(-1), size: number[] = [], best = new Int32Array(W.M).fill(-1);
  for (let i = 0; i < N; i++) { const d = a[i]; if (d >= 0) { a[i] = -1; move(W, i, d); } }
  for (let i = 0; i < N; i++) if (a[i] >= 0 && lab[i] < 0) { let top = 0, s = 0; const c = size.length; line[top++] = i; lab[i] = c; while (top) { const x = line[--top]; s += pop[x] + 1; for (let e = off[x]; e < off[x + 1]; e++) { const j = nb[e]; if (lab[j] < 0 && a[j] === a[x]) { lab[j] = c; line[top++] = j; } } } size.push(s); }
  for (let i = 0; i < N; i++) if (a[i] >= 0 && (best[a[i]] < 0 || size[lab[i]] > size[best[a[i]]])) best[a[i]] = lab[i];
  for (let i = 0; i < N; i++) if (a[i] >= 0 && lab[i] !== best[a[i]]) leave(W, i);
}
/** A körzet nélküli lapok a legkevésbé népes szomszédos körzethez kerülnek (`own`: a még körzet nélküli lapok, növekvő sorrendben). */
function attach(W: Work): void {
  const { a, dp, own, N } = W, { off, nb, km } = W.g, T = W.x[AVG]; let u = 0; for (let i = 0; i < N; i++) if (a[i] < 0) own[u++] = i;
  while (u) {
    let bk = -1, bd = -1, bs = Infinity; for (let k = 0; k < u; k++) { const i = own[k]; for (let e = off[i]; e < off[i + 1]; e++) { const d = a[nb[e]]; if (d >= 0) { const s = dp[d] - 0.2 * T * Math.min(1, km[e] / 40); if (s < bs) { bs = s; bk = k; bd = d; } } } }
    if (bk < 0) break; move(W, own[bk], bd); own.copyWithin(bk, bk + 1, u--);
  }
}
/** A `d` sorszám megszűnik: a helyére az `l` (utolsó) körzet kerül. */
function drop(W: Work, d: number, l: number): void { const { a, ref, N } = W; for (let i = 0; i < N; i++) { if (ref[i] === d) ref[i] = -1; else if (ref[i] === l) ref[i] = d; if (d !== l && a[i] === l) move(W, i, d); } }

// ---------------------------------------------------------------- két összefüggő rész egy véletlen feszítőfa egyetlen élének elvágásával
/**
 * Az `R` terület (a `d` és `e` körzet együtt) kettévágása: véletlen feszítőfa (szélességi bejárás véletlen kezdőponttal és szomszédsorrenddel), majd az az él, amelynek elvágása után az egyik rész népessége az összeg felétől
 * a legkevésbé tér el; `false`: nem vágható. A belső ciklus elágazás nélküli: a szomszéd mindig a sor végére íródik, de a sor csak új lapnál lesz hosszabb.
 */
function tree(W: Work, d: number, e: number): boolean {
  const { R, mk, tq, up, acc, pop, r: s, i: I } = W, { off, nn } = W.g, nR = I[AREA], tot = W.dp[d] + W.dp[e], goal = 0.5 * tot; for (let i = 0; i < nR; i++) mk[R[i]] = 1;
  let n = 0; const root = R[(rnd(s) * nR) | 0]; let s0 = s[0], s1 = s[1], s2 = s[2], s3 = s[3]; tq[n++] = root; mk[root] = 0; up[0] = -1;
  for (let h = 0; h < n; h++) {
    const x = tq[h], o = off[x], c = off[x + 1] - o, z = (((s0 + s1) | 0) + s3) | 0; s3 = (s3 + 1) | 0; s0 = s1 ^ (s1 >>> 9); s1 = (s2 + (s2 << 3)) | 0; s2 = (((s2 << 21) | (s2 >>> 11)) + z) | 0;
    acc[h] = pop[x]; for (let i = 2 * o + ((((z >>> 0) / 4294967296) * c) | 0), i1 = i + c; i < i1; i++) { const y = nn[i], v = mk[y]; mk[y] = 0; up[n] = h; tq[n] = y; n += v; }
  }
  s[0] = s0; s[1] = s1; s[2] = s2; s[3] = s3; if (n < nR) { for (let i = 0; i < nR; i++) mk[R[i]] = 0; return false; } if (n < 2) return false; let at = -1, bd = Infinity, inv = 0;
  for (let h = n - 1; h > 0; h--) { const c = acc[h], v = Math.abs(c - goal), u = Math.abs(tot - c - goal); if (v < bd) { bd = v; at = h; inv = 0; } if (u < bd) { bd = u; at = h; inv = 1; } acc[up[h]] += c; }
  I[CUT] = at; I[INV] = inv; W.x[ERR] = bd; return true;
}
/** A legutóbbi vágás szerinti felosztás a `half` tömbbe. */
function halves(W: Work, d: number, e: number): void {
  const { tq, up, side, half } = W, n = W.i[AREA], at = W.i[CUT], p = W.i[INV] ? e : d, o = W.i[INV] ? d : e; side[0] = 0; half[tq[0]] = o;
  for (let h = 1; h < n; h++) { const v = h === at ? 1 : side[up[h]]; side[h] = v; half[tq[h]] = v ? p : o; }
}
/** A `half` felosztás határhossza a területen belül. */
function inner(W: Work, d: number, e: number): number {
  const { R, a, half } = W, { uo, un, uk } = W.g; let c = 0; for (let h = 0, n = W.i[AREA]; h < n; h++) { const x = R[h], v = half[x]; for (let i = uo[x], i1 = uo[x + 1]; i < i1; i++) { const y = un[i]; if (half[y] !== v && (a[y] === d || a[y] === e)) c += uk[i]; } } return c;
}
/** Két körzet területének újravágása `tries` fa közül a legjobbal (kis népességi eltérés és rövid határ). */
function recom(W: Work, d: number, e: number, tries: number): boolean {
  const { a, R, half, keep, N, eb } = W, { off, nb, rev } = W.g, T = W.x[AVG]; let nR = 0, bs = Infinity; for (let i = 0; i < N; i++) if (a[i] === d || a[i] === e) R[nR++] = i; W.i[AREA] = nR;
  for (let k = 0; k < tries; k++) {
    if (!tree(W, d, e)) return false; const s0 = Math.max(0, W.x[ERR] / T - 0.01); if (s0 >= bs) continue; // a határhossz tagja nem negatív: ez a fa már nem lehet jobb
    halves(W, d, e); const sc = s0 + (0.02 * W.n * inner(W, d, e)) / W.g.sum; if (sc < bs) { bs = sc; for (let h = 0; h < nR; h++) keep[R[h]] = half[R[h]]; }
  }
  for (let h = 0; h < nR; h++) { const x = R[h]; if (a[x] === keep[x]) continue; move(W, x, keep[x]); for (let i = off[x]; i < off[x + 1]; i++) { const p = a[x], q = a[nb[i]]; mark(eb, i, p < q); mark(eb, rev[i], q < p); } } return true;
}
const mark = (eb: Int32Array, e: number, v: boolean): void => { if (v) eb[e >> 5] |= 1 << (e & 31); else eb[e >> 5] &= ~(1 << (e & 31)); };
/** A nagy népességi eltérések kisimítása: a legkülönbözőbb népességű szomszédos párok újravágása. */
function smooth(W: Work): void {
  const { a, dp, eb, n, N } = W, { off, nb } = W.g, T = W.x[AVG]; for (let i = 0; i < N; i++) for (let e = off[i]; e < off[i + 1]; e++) mark(eb, e, a[i] < a[nb[e]]);
  for (let it = 0; it < 6 * n && n > 1; it++) {
    let x = 0; for (let d = 0; d < n; d++) x = Math.max(x, Math.abs(dp[d] / T - 1)); if (x <= LOOSE) break; const e = widest(W); if (e < 0 || !recom(W, a[W.g.src[e]], a[nb[e]], 5)) break;
  }
}
/** A legkülönbözőbb népességű szomszédos körzetpár egy határéle (kis véletlen taggal); −1, ha nincs. Az élek a sorszámuk sorrendjében következnek. */
function widest(W: Work): number {
  const { a, dp, eb, r } = W, { src, nb } = W.g, T = W.x[AVG]; let bs = -1, at = -1;
  for (let k = 0; k < eb.length; k++) for (let z = eb[k]; z; z &= z - 1) { const e = k * 32 + 31 - Math.clz32(z & -z), v = Math.abs(dp[a[src[e]]] - dp[a[nb[e]]]) / T + 0.05 * rnd(r); if (v > bs) { bs = v; at = e; } } return at;
}

// ---------------------------------------------------------------- kiegyenlítés: a körzetek egyenként érik el az átlagot, a maradék mindig összefüggő
/** A `f` lap elvétele a `d` körzettől: a vele együtt leváló kisebb részek listája (`tail` első elemei, az első maga a lap); 0, ha a leváló népesség `max` fölötti vagy a leváló részben megosztott lap van. */
function chunk(W: Work, f: number, d: number, max: number): number {
  const { a, b, pop, seen, tail, flood } = W, { off, nb } = W.g; if (!(pop[f] <= max)) return 0; if (free(W, f, d)) { tail[0] = f; return 1; } if (W.dn[d] < 2) return 0;
  const tick = ++W.i[TICK]; seen[f] = tick; let main = -1, mp = -1, k = 1, sum = pop[f], z = 0; const from: number[] = [], pp: number[] = [];
  for (let e = off[f]; e < off[f + 1]; e++) {
    const s0 = nb[e]; if (seen[s0] === tick || (a[s0] !== d && b[s0] !== d)) continue; let h = z, p = 0; from.push(z); flood[z++] = s0; seen[s0] = tick;
    for (; h < z; h++) { const x = flood[h]; p += b[x] >= 0 ? Infinity : pop[x]; for (let i = off[x], i1 = off[x + 1]; i < i1; i++) { const y = nb[i]; if (seen[y] !== tick && (a[y] === d || b[y] === d)) { seen[y] = tick; flood[z++] = y; } } }
    pp.push(p); if (p > mp) { mp = p; main = pp.length - 1; }
  }
  if (pp.length < 2) return 0; tail[0] = f; from.push(z); for (let i = 0; i < pp.length; i++) if (i !== main) { sum += pp[i]; for (let h = from[i]; h < from[i + 1]; h++) tail[k++] = flood[h]; } return sum <= max ? k : 0;
}
/** A határélek számának összeállítása (a megosztott lapok második körzete is számít, két második körzet egymással nem), és karbantartása egy lap áthelyezésekor. */
function borders(W: Work): void {
  const { a, b, near, M, N } = W, { uo, un } = W.g; near.fill(0);
  for (let i = 0; i < N; i++) { const p = a[i], q = b[i]; for (let e = uo[i]; e < uo[i + 1]; e++) { const j = un[e], x = a[j], y = b[j]; near[p * M + x]++; near[x * M + p]++; if (q >= 0) { near[q * M + x]++; near[x * M + q]++; } if (y >= 0) { near[y * M + p]++; near[p * M + y]++; } } }
}
function shift(W: Work, f: number, d: number): void {
  const { a, b, near, M } = W, { off, nb } = W.g, o = a[f];
  for (let e = off[f], e1 = off[f + 1]; e < e1; e++) { const j = nb[e], x = a[j], y = b[j]; near[o * M + x]--; near[x * M + o]--; near[d * M + x]++; near[x * M + d]++; if (y >= 0) { near[o * M + y]--; near[y * M + o]--; near[d * M + y]++; near[y * M + d]++; } } move(W, f, d);
}
/** A lap megosztása: `w` népesség (a lap `p` lakosából, 1/63 lépésekben) az `sd` körzethez kerül; 0 lépésnél a lap marad. */
function split(W: Work, f: number, sd: number, w: number): void {
  const { a, b, near, dp, M } = W, { off, nb } = W.g, p = W.pop[f], u = Math.min(62, Math.round((w / p) * 63)), o = a[f]; if (u < 1) return; b[f] = sd; W.fr[f] = u; const x = (p * u) / 63; dp[o] -= x; dp[sd] += x;
  for (let e = off[f]; e < off[f + 1]; e++) { const y = a[nb[e]]; near[sd * M + y]++; near[y * M + sd]++; }
}
/** Pontos vagy (`exact` nélkül) durva kiegyenlítés; `false`, ha valamelyik körzetnél elakadt. `any`: a sikertelenül feltöltött körzet is lezárható. */
function settle(W: Work, exact: boolean, any: boolean): boolean {
  const { a, b, n, N, done, dp, own, score } = W; done.fill(0); done[0] = 1; let left = 0; for (let i = 0; i < N; i++) left += W.pop[i]; borders(W);
  for (let k = n; k > 1; k--) {
    const goal = left / k; rate(W, goal); let l = -1;
    for (let z = k; z > 0; z--) { // a jelöltek pontszám, azonos pontszámnál sorszám szerint növekvő sorrendben; a kipróbált jelölt pontszáma végtelen lesz
      let d = -1, bs = Infinity; for (let i = 0; i < n; i++) if (done[i + 1] === 0 && score[i] < bs) { bs = score[i]; d = i; } if (d < 0) break; score[d] = Infinity;
      done[d + 1] = 1; let c = 0; for (let i = 0; i < N; i++) if ((a[i] === d || b[i] === d) && (done[a[i] + 1] & done[b[i] + 1]) === 1) own[c++] = i; // (0: a körzetnek csak megosztott lapja maradt)
      if ((c === 0 || restWhole(W, own, c)) && (fill(W, d, goal, exact) || any)) { l = d; break; } done[d + 1] = 0;
    }
    if (l < 0) return false; left -= dp[l];
  }
  return true;
}
/** A még ki nem egyenlített körzetek pontszáma: a kevés szomszédú és az átlaghoz közeli körzet kerül előre. */
function rate(W: Work, goal: number): void {
  const { done, near, dp, score, n, M, r } = W; for (let d = 0; d < n; d++) if (done[d + 1] === 0) { let c = 0; for (let e = 0; e < n; e++) if (e !== d && done[e + 1] === 0 && near[d * M + e] > 0) c++; score[d] = c + 1.2 * Math.abs(dp[d] / goal - 1) + 0.6 * rnd(r); }
}
/**
 * Egy körzet népességének beállítása a `goal` értékre a még ki nem egyenlített szomszédok lapjaival (`done` a körzetet már lezártnak mutatja); az utolsó, töredék részt egy lap megosztása adja. Az `offer` és a `gather`
 * a jelölt lapokat a `cv`, `cf`, `ct` tömbbe írja (számuk a visszatérési érték); ha van olyan lap, amelynek egy része pontosan elég, a legkisebb ilyet a `ct`, `cf` utolsó eleme adja, és a visszatérési érték −1.
 */
function fill(W: Work, l: number, goal: number, exact: boolean): boolean {
  const { a, dp, cv, cf, ct, tail, N } = W, T = W.x[AVG];
  for (let it = 0; it < 400; it++) {
    const rem = goal - dp[l], w = Math.abs(rem); if (w <= (exact ? 0.0003 : 0.01) * T) return true; const max = exact ? w : 1.9 * w; let nC = rem < 0 ? offer(W, l, max, exact) : gather(W, l, max, exact);
    if (nC < 0) { split(W, cf[N - 1], ct[N - 1], w); return true; } // a hiányzó népesség egyetlen lap megosztásával pontosan átadható (a megosztás aránya 1/63 lépésekben tárolt)
    let ok = false; while (nC > 0) { // a legjobb jelölt, azonos pontszámnál a kisebb sorszámú lap
      let i = 0; for (let j = 1; j < nC; j++) if (cv[j] > cv[i] || (cv[j] === cv[i] && cf[j] < cf[i])) i = j; const f = cf[i], to = ct[i]; nC--; cv[i] = cv[nC]; cf[i] = cf[nC]; ct[i] = ct[nC];
      const c = chunk(W, f, a[f], max); if (c === 0 || (rem >= 0 && !restWhole(W, tail, c))) continue; for (let j = 0; j < c; j++) shift(W, tail[j], to); ok = true; break;
    }
    if (!ok) return false;
  }
  return false;
}
/** A lap határának a `d` körzettel közös része. */
function contact(W: Work, f: number, d: number): number { const { a, b } = W, { off, nb, ks, all } = W.g; let s = 0; for (let e = off[f], e1 = off[f + 1]; e < e1; e++) { const j = nb[e]; if (a[j] === d || b[j] === d) s += ks[e]; } return s / all[f]; }
/** Átadható lapok: a saját lapok a legkevésbé népes szomszéd felé. */
function offer(W: Work, l: number, max: number, exact: boolean): number {
  const { a, b, pop, dp, done, cv, cf, ct, N, r } = W, { off, nb, ks } = W.g, T = W.x[AVG]; let nC = 0, sf = -1, sd = -1, sp = Infinity;
  for (let f = 0; f < N; f++) {
    if (a[f] !== l || b[f] >= 0) continue; const x = pop[f]; if (x >= max && !(exact && x < sp)) continue; let to = -1, bk = -1;
    for (let e = off[f], e1 = off[f + 1]; e < e1; e++) { const j = nb[e], s = ks[e], y = a[j], y2 = b[j]; if (done[y + 1] === 0) { const z = s + 30 * Math.max(-1, 1 - dp[y] / T); if (to < 0 || z > bk) { bk = z; to = y; } } if (done[y2 + 1] === 0) { const z = s + 30 * Math.max(-1, 1 - dp[y2] / T); if (to < 0 || z > bk) { bk = z; to = y2; } } }
    if (to < 0) continue; if (x >= max) { sp = x; sf = f; sd = to; continue; } cv[nC] = contact(W, f, to) + 0.8 * (1 - dp[to] / T) + 0.1 * rnd(r); cf[nC] = f; ct[nC++] = to;
  }
  if (sf < 0) return nC; cf[N - 1] = sf; ct[N - 1] = sd; return -1;
}
/** Átvehető lapok: a szomszédos, még ki nem egyenlített körzetek határos lapjai. */
function gather(W: Work, l: number, max: number, exact: boolean): number {
  const { a, b, pop, dp, done, seen, cv, cf, ct, N, r } = W, { off, nb } = W.g, T = W.x[AVG], tick = ++W.i[TICK]; let nC = 0, sf = -1, sp = Infinity;
  for (let i = 0; i < N; i++) if (a[i] === l || b[i] === l) for (let e = off[i], e1 = off[i + 1]; e < e1; e++) {
    const f = nb[e], q = a[f]; if (seen[f] === tick || q === l || b[f] >= 0) continue; seen[f] = tick; if (done[q + 1] !== 0) continue;
    const x = pop[f]; if (x >= max) { if (exact && x < sp) { sp = x; sf = f; } continue; } cv[nC] = contact(W, f, l) + 0.8 * (dp[q] / T - 1) + 0.1 * rnd(r); cf[nC] = f; ct[nC++] = l;
  }
  if (sf < 0) return nC; cf[N - 1] = sf; ct[N - 1] = l; return -1;
}

// ---------------------------------------------------------------- helyi keresés
/** A helyi keresés állapota: megyénként a körzetek lapszáma, körzetenként a várható hely és a lapok bitjei (`wn` szó: két körzet közös területe ebből növekvő sorrendben olvasható ki); `x`: a számok az alábbi helyeken. */
interface Seek { cc: Int16Array; sv: Float64Array; bit: Int32Array; wn: number; lean: boolean; x: Float64Array }
/** A `Seek.x` helyei: a várható helyek összege, a méltányos helyszám, a pártos cél, a határhossz súlya, a „hőmérséklet”, és a két körzet várható helye az utoljára vizsgált lépés után. */
const SUM = 0, FAIR = 1, BIAS = 2, KC = 3, HEAT = 4, S0 = 5, S1 = 6;
const KP = 1 / (LOOSE * LOOSE), wide = (p: number, q: number): boolean => Math.abs(q) > LOOSE && Math.abs(q) > Math.abs(p);
/** Egy körzet várható helye, ha a szavazatai `dv`-vel, illetve `wv`-vel változnak. */
function val(W: Work, d: number, dv: number, wv: number): number { const w = W.dw[d] + wv; return w > 0 ? winP(logit((W.dd[d] + dv) / w)) : 0.5; }
/** A pártos vagy méltányossági cél változása, ha a `d` körzet `dv`, `wv` szavazatot kap, és az `e` ugyanennyit veszít; a két új várható hely az `x` tömbbe kerül. */
function aim(W: Work, K: Seek, d: number, e: number, dv: number, wv: number): number {
  const { sv, x } = K, s0 = (x[S0] = val(W, d, dv, wv)), s1 = (x[S1] = val(W, e, -dv, -wv)), ds = s0 + s1 - sv[d] - sv[e]; return x[BIAS] !== 0 ? -W_SEAT * x[BIAS] * ds : W_FAIR * (Math.abs(x[SUM] + ds - x[FAIR]) - Math.abs(x[SUM] - x[FAIR]));
}
/** Elfogadja-e a keresés az `E` változást. */
const takes = (W: Work, K: Seek, E: number): boolean => !(E > 0 && rnd(W.r) >= dexp(-E / K.x[HEAT]));
function book(K: Seek, d: number, e: number): void { if (!K.lean) return; const { sv, x } = K, s0 = x[S0], s1 = x[S1]; x[SUM] += s0 + s1 - sv[d] - sv[e]; sv[d] = s0; sv[e] = s1; }
function step(W: Work, K: Seek, f: number, to: number): void { const { cc, bit, wn } = K, c = W.g.cty[f] * W.n, d = W.a[f], w = f >> 5, z = 1 << (f & 31); cc[c + d]--; cc[c + to]++; bit[d * wn + w] ^= z; bit[to * wn + w] ^= z; move(W, f, to); }
/** Két szomszédos körzet közös területének teljes újravágása. */
function recut(W: Work, K: Seek, d: number, e: number): void {
  const { R, a, half, dp } = W, { bit, wn } = K, T = W.x[AVG]; let nR = 0; for (let k = 0, x = d * wn, y = e * wn; k < wn; k++) for (let z = bit[x + k] | bit[y + k]; z; z &= z - 1) R[nR++] = k * 32 + 31 - Math.clz32(z & -z);
  W.i[AREA] = nR; if (!tree(W, d, e)) return; const p0 = dp[d] / T - 1, p1 = dp[e] / T - 1, pm = Math.max(Math.abs(p0), Math.abs(p1));
  // a vágás népességi hibája a fából a kerekítési hibáig ismert: ha így is biztosan túl nagy, a pontos összegek nem kellenek
  const c = W.acc[W.i[CUT]], h0 = (W.i[INV] ? dp[d] + dp[e] - c : c) / T - 1, h1 = p0 + p1 - h0, lim = Math.max(LOOSE, pm) + 1e-6; if (Math.abs(h0) > lim || Math.abs(h1) > lim) return;
  halves(W, d, e); if (!weigh(W, K, d, e, p0, p1, pm)) return;
  for (let h = 0; h < nR; h++) { const x = R[h]; if (a[x] !== half[x]) step(W, K, x, half[x]); } book(K, d, e);
}
/** Elfogadja-e a keresés a `half` felosztást (`p0`, `p1`: a két körzet mai népességi eltérése, `pm`: a nagyobbik nagysága). */
function weigh(W: Work, K: Seek, d: number, e: number, p0: number, p1: number, pm: number): boolean {
  const { R, a, half, ref, pop, vd, vw } = W, { uo, un, uk } = W.g, T = W.x[AVG], nR = W.i[AREA]; let p = 0, dv = 0, wv = 0, mv = 0;
  for (let h = 0; h < nR; h++) { const x = R[h], v = half[x], u = a[x]; if (v === d) { p += pop[x]; dv += vd[x]; wv += vw[x]; } if (v !== u) mv += (ref[x] === u ? pop[x] : 0) - (ref[x] === v ? pop[x] : 0); }
  const q0 = p / T - 1, q1 = p0 + p1 - q0; if (wide(pm, q0) || wide(pm, q1)) return false;
  let c1 = 0, c0 = 0; for (let h = 0; h < nR; h++) { const x = R[h], v = half[x], u = a[x]; for (let i = uo[x], i1 = uo[x + 1]; i < i1; i++) { const y = un[i], z = a[y]; if (z !== d && z !== e) continue; if (half[y] !== v) c1 += uk[i]; if (z !== u) c0 += uk[i]; } } // a terület belső határhossza a vágás után és előtt
  let E = K.x[KC] * (c1 - c0) + W_POP * KP * (q0 * q0 + q1 * q1 - p0 * p0 - p1 * p1) + (W_MOVE * mv) / T; if (K.lean) E += aim(W, K, d, e, dv - W.dd[d], wv - W.dw[d]); return takes(W, K, E);
}
/** Egy határlap átkerülése a `d` körzetből a szomszédos `to` körzetbe. */
function single(W: Work, K: Seek, f: number, d: number, to: number): void {
  const { a, dp, ref } = W, { off, nb, km } = W.g, T = W.x[AVG]; if (W.dn[d] < 2) return; const p0 = dp[d] / T - 1, p1 = dp[to] / T - 1, x = W.pop[f] / T, q0 = p0 - x, q1 = p1 + x; if (wide(p0, q0) || wide(p1, q1)) return;
  let dc = 0; for (let e = off[f], e1 = off[f + 1]; e < e1; e++) { const y = a[nb[e]]; if (y === d) dc += km[e]; else if (y === to) dc -= km[e]; }
  let E = K.x[KC] * dc + W_POP * KP * (q0 * q0 + q1 * q1 - p0 * p0 - p1 * p1); const c = W.g.cty[f] * W.n;
  E += W_CTY * ((K.cc[c + to] === 0 ? 1 : 0) - (K.cc[c + d] === 1 ? 1 : 0)); if (ref[f] === d) E += W_MOVE * x; else if (ref[f] === to) E -= W_MOVE * x;
  if (K.lean) E += aim(W, K, d, to, -W.vd[f], -W.vw[f]); if (takes(W, K, E) && free(W, f, d)) { step(W, K, f, to); book(K, d, to); }
}
/** Helyi keresés a célfüggvényen: egy-egy határlap átkerülése, időnként két szomszédos körzet újravágása. */
function search(W: Work, bias: number): void {
  const { a, n, N, vd, vw, r, g } = W, { off, nb, km, cty } = g, wn = (N + 31) >> 5, x = new Float64Array(7), cc = new Int16Array(g.nc * n), sv = new Float64Array(n), bit = new Int32Array(n * wn);
  for (let i = 0; i < N; i++) { cc[cty[i] * n + a[i]]++; bit[a[i] * wn + (i >> 5)] |= 1 << (i & 31); }
  let V = 0, S = 0, cut = 0, w = 0; for (let i = 0; i < N; i++) { V += vd[i]; w += vw[i]; } for (let d = 0; d < n; d++) S += sv[d] = val(W, d, 0, 0); for (let i = 0; i < N; i++) for (let e = off[i]; e < off[i + 1]; e++) if (a[i] < a[nb[e]]) cut += km[e];
  const lean = w > 0, K: Seek = { cc, sv, bit, wn, lean, x }; x[SUM] = S; x[FAIR] = lean ? fairShare(V / w) * n : 0; x[BIAS] = bias; x[KC] = (W_CUT * n) / Math.max(1, Math.min(cut, 0.35 * g.sum));
  const steps = Math.min(9000, Math.max(1500, 14 * N));
  for (let it = 0; it < steps; it++) {
    const f = (rnd(r) * N) | 0, o = off[f], c = off[f + 1] - o; if (c === 0) continue; const d = a[f], to = a[nb[o + ((rnd(r) * c) | 0)]]; if (to === d) continue;
    x[HEAT] = TEMP * (1 - it / steps) + 0.004; if (it % RECUT === 0) recut(W, K, d, to); else single(W, K, f, d, to);
  }
}

/** Beosztás rajzolása: a kiinduló beosztás legkisebb szükséges átalakítása, helyi keresés a célfüggvényen, majd pontos népességi kiegyenlítés. `null`, ha a kiegyenlítés nem sikerült. `r`: a rajzoló véletlenfolyama. */
function solve(t: Task, r: Int32Array): Drawn | null {
  const W = work(t, r), { n, N, a, b, fr, dp, dw, dd, dn } = W, T = W.x[AVG], any = !!t.whole; let m = t.m;
  // ---- 1. a kiinduló beosztás rendbetétele: összefüggő körzetek, minden lap körzetben; üres sorszám (kiürült körzet) helyére az utolsó kerül
  tidy(W); if (m < 1) { m = 1; for (let i = 0; i < N; i++) move(W, i, 0); }
  for (let d = m - 1; d >= 0; d--) if (dn[d] === 0 && m > 1) drop(W, d, --m);
  attach(W);
  // ---- 2. a helyek számának változása
  while (m > n) { // a legkisebb népességű körzet megszűnik; pártos rajzoló a másik oldal körzetét választja, ha a népesség közel azonos
    let d = 0, bs = Infinity; for (let i = 0; i < m; i++) { const s = dp[i] / T + 0.25 * t.bias * winP(logit(dd[i] / Math.max(1e-9, dw[i]))); if (s < bs) { bs = s; d = i; } }
    for (let i = 0; i < N; i++) if (a[i] === d) leave(W, i); attach(W); drop(W, d, --m);
  }
  while (m < n) { // a legnépesebb körzet kettéválik
    let d = -1; for (let i = 0; i < m; i++) if (dn[i] > 1 && (d < 0 || dp[i] > dp[d])) d = i; if (d < 0 || !recom(W, d, m++, 6)) return null;
  }
  settle(W, false, true); smooth(W);
  // ---- 3. helyi keresés
  if (n > 1) search(W, t.bias);
  // ---- 4. pontos kiegyenlítés, legfeljebb néhány kísérlettel eltérő sorrendben
  const a0 = a.slice(), dp0 = dp.slice(), dw0 = dw.slice(), dd0 = dd.slice(), dn0 = dn.slice();
  for (let k = 0; k < TRIES; k++) {
    if (k) { a.set(a0); b.fill(-1); fr.fill(0); dp.set(dp0); dw.set(dw0); dd.set(dd0); dn.set(dn0); }
    if (!settle(W, true, any)) continue; let ok = true; if (any) return { a, b, fr }; for (let d = 0; d < n; d++) if (Math.abs(dp[d] / T - 1) > 0.9 * POP_TOL) ok = false;
    if (ok) { for (let i = 0; i < N; i++) if (fr[i] > 31) { const x = a[i]; a[i] = b[i]; b[i] = x; fr[i] = 63 - fr[i]; } return { a, b, fr }; }
  }
  return null;
}
/** A pontos kiegyenlítés kísérleteinek száma egy rajzolásban. */
const TRIES = 6;

// ================================================================ a beosztás a világ állapotából
interface Struct { E0: unknown; E1: unknown; e0: unknown; V: unknown; sg: number; lv: number; de: string; dx: string; pg: string; o: Partial<Record<'st' | 'cty' | 'su' | 'sl', Float64Array>>; skew?: { plan: UsPlan; v: number[] } }
const STRUCT = new WeakMap<UsState, Struct>();
/** A szerkezeti alapérték számolt gyorsítótára: a kulcs a választói modell minden szerkezeti bemenete (ugyanazok, amelyek a voters.ts számítását érvényesítik), ezért csak a sebességet érinti. */
function struct(us: UsState): Struct {
  const x = us.x!.voters!, T = us.env.top, c = STRUCT.get(us), E0 = x.E[T[0]], E1 = x.E[T[1]]; if (c && c.E0 === E0 && c.E1 === E1 && c.e0 === x.e0 && c.V === us.env.V && c.sg === x.sg && c.lv === x.lv && c.de === us.cty.de && c.dx === us.cty.dx && c.pg === us.cty.pg) return c;
  const n: Struct = { E0, E1, e0: x.e0, V: us.env.V, sg: x.sg, lv: x.lv, de: us.cty.de, dx: us.cty.dx, pg: us.cty.pg, o: {} }; STRUCT.set(us, n); return n;
}
const shares = (w: World, lv: 'st' | 'cty' | 'su' | 'sl'): Float64Array => { const c = struct(usOf(w)); return (c.o[lv] ??= baseShares(w, lv)); };
interface Vals { pop: Float64Array; vw: Float64Array; vd: Float64Array }
/** Laponként a népesség (a modell mai becslése, ugyanaz a képlet, mint a plan.ts-é) és a két nagy tömb szavazata a szerkezeti alapérték szerint, országos környezet nélkül (modellbecslés). */
function faceVals(w: World, st: number): Vals {
  const us = usOf(w), g = graphOf(st), F = D.faceCols(), C = D.countyCols(), G = countyGrowth(us), pop = new Float64Array(g.n), vw = new Float64Array(g.n), vd = new Float64Array(g.n);
  const x = us.x?.voters, base = x ? shares(w, 'cty') : null, m24 = D.leanFace24(), mC = D.leanCountyLogit(), w2 = D.leanFaceVotes(), sg = x?.sg ?? 1; let c = -1, k = 1, L = NaN, gr = 1;
  for (let i = 0; i < g.n; i++) {
    const f = g.f0 + i; if (F.cty[f] !== c) { c = F.cty[f]; gr = G[c]; const a = C.pop20[c], b = C.pop25[c]; k = gr * (a > 0 && b > 0 ? b / a : 1); L = base ? logit(base[c]) : NaN; }
    pop[i] = F.pop20[f] * k; if (!(L === L) || !(w2[f] > 0)) continue; const d = m24[f] - mC[c]; vw[i] = w2[f] * gr; vd[i] = vw[i] * expit(L + (d === d ? sg * d : 0));
  }
  return { pop, vw, vd };
}
/** A párt oldala a két országos tömb között: 1 a `top[0]`, −1 a `top[1]` oldala, 0: nincs párt. Harmadik pártnál a programja szerint közelebbi tömb. */
function sideOf(us: UsState, pa: PartyId | ''): -1 | 0 | 1 {
  const [A, B] = us.env.top; if (pa === '') return 0; if (pa === A) return 1; if (pa === B) return -1;
  const p = us.par.find((q) => q.id === pa); return !p ? 0 : dist(p.pos, party(us, A).pos) <= dist(p.pos, party(us, B).pos) ? 1 : -1;
}
/** A legfrissebb elfogadott beosztás, amelyből a rajzoló kiindul. */
const latest = (us: UsState): UsPlan => us.geo.nx?.cd ?? us.geo.cd;
const NONE2 = '~~';
/**
 * Kongresszusi beosztás rajzolása egy tagállamra `n` körzettel. `bias`: −1…1, mennyire rajzol a `pa` párt javára (0 = semleges, összefüggő és tömör körzetek);
 * az eredmény a tagállam lapjainak hozzárendelése az `UsPlan` oszlopainak megfelelő alakban. Determinisztikus a `key` szerint.
 */
export function drawPlan(w: World, st: number, n: number, o: { pa: PartyId | ''; bias: number; key: string }): { of: string; o2: string; fr: string } { return drawWith(w, st, n, o, null); }
function drawWith(w: World, st: number, n: number, o: { pa: PartyId | ''; bias: number; key: string }, vals: Vals | null): { of: string; o2: string; fr: string } {
  const us = usOf(w), g = graphOf(st), one = (d: number): string => enc2([d]); if (!Number.isInteger(n) || n < 1) throw new Error(`hibás körzetszám: ${n}`);
  if (n === 1 || !g.n) return { of: one(1).repeat(g.n), o2: NONE2.repeat(g.n), fr: 'A'.repeat(g.n) };
  const old = latest(us), F = faceMap(us, old, st), m = F.d1.length ? old.n[st] ?? 0 : 0, ref = new Int16Array(g.n).fill(-1), v = vals ?? faceVals(w, st), bias = clamp(o.bias, -1, 1) * sideOf(us, o.pa);
  if (m > 0) for (let i = 0; i < g.n; i++) ref[i] = (F.f2[i] > 0.5 ? F.d2[i] : F.d1[i]) - 1;
  const r = Int32Array.from(rngFor(us, 'terv', `${USPS[st]}/${n}/${o.key}`).s), base = { g, n, ...v, bias };
  // a legkisebb változtatásból indul; ha a kiegyenlítés így nem megy, üres lapról rajzol
  let x = solve({ ...base, ref, m }, r); for (let k = 0; !x && k < 6; k++) x = solve({ ...base, ref: new Int16Array(g.n).fill(-1), m: 0 }, r);
  // rendkívül nagy létszámú Háznál a legnépesebb lapok két körzetnél többet érnének: ilyenkor a részben kiegyenlített, egyes körzetekben nagyobb eltérésű beosztás marad (a modell térbeli felbontásának korlátja)
  if (!x) x = solve({ ...base, ref, m, whole: 1 }, r); if (!x) throw new Error(`a(z) ${USPS[st]} beosztása ${n} körzettel nem egyenlíthető ki`);
  const code = Array.from({ length: n + 1 }, (_, d) => one(d)); let of = '', o2 = ''; const fr = new Float64Array(g.n); for (let i = 0; i < g.n; i++) { of += code[x.a[i] + 1]; if (x.b[i] >= 0 && x.fr[i] > 0) { o2 += code[x.b[i] + 1]; fr[i] = x.fr[i] / 63; } else o2 += NONE2; }
  return { of, o2, fr: encQ('plan.fr', fr) };
}
/** Egy tagállam beosztásának hibái: a plan.ts ellenőrzése (`tol`: a megengedett népességi eltérés) és a körzetek összefüggősége (a vízzel elválasztott részek a legközelebbi lapon át kapcsolódnak). */
export function planIssues(us: UsState, plan: UsPlan, st: number, tol = POP_TOL): string[] {
  const out = planErrors(us, plan, st, tol), n = plan.n[st] ?? 0; if (n < 2 || plan.base === 2) return out;
  const g = graphOf(st), m = faceMap(us, plan, st), seen = new Uint8Array(g.n), isIn = (i: number, d: number): boolean => m.d1[i] === d || m.d2[i] === d;
  for (let d = 1; d <= n; d++) {
    seen.fill(0); let first = -1, all = 0, got = 1; for (let i = 0; i < g.n; i++) if (isIn(i, d)) { all++; if (first < 0) first = i; } if (first < 0) continue;
    const q = [first]; seen[first] = 1; for (let k = 0; k < q.length; k++) for (let e = g.off[q[k]]; e < g.off[q[k] + 1]; e++) { const j = g.nb[e]; if (!seen[j] && isIn(j, d)) { seen[j] = 1; got++; q.push(j); } }
    if (got !== all) out.push(`${USPS[st]}: a(z) ${d}. körzet nem összefüggő (${got}/${all} lap)`);
  }
  return out;
}
/** A körzetek kétpárti log-esélye a beosztás szerint (a `top[0]` javára; `NaN`, ahol nincs alapérték) és a tagállam szavazataránya. */
function districtLeans(w: World, plan: UsPlan, st: number, vals?: Vals): { l: number[]; v: number } {
  const us = usOf(w), n = plan.n[st] ?? 0, m = faceMap(us, plan, st), { vw, vd } = vals ?? faceVals(w, st), W = new Float64Array(n), V = new Float64Array(n); let a = 0, b = 0;
  for (let i = 0; i < m.d1.length; i++) { a += vd[i]; b += vw[i]; const x = m.d1[i] - 1, y = m.d2[i] - 1, q = y >= 0 ? m.f2[i] : 0; if (x >= 0 && x < n) { W[x] += vw[i] * (1 - q); V[x] += vd[i] * (1 - q); } if (y >= 0 && y < n) { W[y] += vw[i] * q; V[y] += vd[i] * q; } }
  return { l: Array.from(W, (x, i) => (x > 0 ? logit(V[i] / x) : NaN)), v: b > 0 ? a / b : NaN };
}
const skewOf = (l: ArrayLike<number>, v: number): number => { let s = 0, n = 0; for (let i = 0; i < l.length; i++) { const x = l[i]; if (x === x) { s += winP(x); n++; } } return n > 1 && v === v ? s / n - fairShare(v) : 0; };
/** A beosztás torzítása egy tagállamban: a helyek várható megoszlása és a szavazatarány közti eltérés a `top[0]` javára (hatékonysági rés jellegű mérőszám). */
export function skew(w: World, plan: UsPlan, st: number): number {
  const us = usOf(w), n = plan.n[st] ?? 0; if (n < 2 || !us.x?.voters || !D.facesOf('st', st).length) return 0;
  if (plan !== planAt(us, w.day) || plan.base === 2) { if (plan.base === 2) return 0; const x = districtLeans(w, plan, st); return skewOf(x.l, x.v); }
  // a mai jelöltállításnál érvényes beosztás minden tagállama egyszerre, a választói modell körzeti rétegéből
  const c = struct(us); if (!c.skew || c.skew.plan !== plan) { const L = baseShares(w, 'cd'), S = shares(w, 'st'), v: number[] = []; let k = 0; plan.n.forEach((m, s) => { const l: number[] = []; for (let i = 0; i < m; i++, k++) l.push(L[k] === L[k] ? logit(L[k]) : NaN); v.push(skewOf(l, S[s])); }); c.skew = { plan, v }; }
  return c.skew.v[st];
}
const skewWith = (w: World, plan: UsPlan, st: number, v: Vals): number => { const x = districtLeans(w, plan, st, v); return skewOf(x.l, x.v); };
/** A várható helyek száma a `top[0]` javára egy tagállamban, országos környezet nélkül (modellbecslés; méréshez és a naplóhoz). */
export function expectedSeats(w: World, plan: UsPlan, st: number): number { let s = 0; for (const x of districtLeans(w, plan, st).l) s += x === x ? winP(x) : 0.5; return s; }

// ================================================================ az újrarajzolás menete
/** Rajzoláshoz legalább ennyi nap kell a jelöltállítás kezdete előtt; ezalatt az új térkép csak az azt követő választásra szólhat (modellfeltevés; mérce: a 2025–2026-ban elfogadott dokumentált térképek közül több a választás évének elején, a jelöltállítás előtt készült el). */
const LEAD = 45;
/** Egy új beosztás elfogadásának napja: a mandátumelosztás után ennyi nappal kezdődhet, ennyi napon át szóródik (modellfeltevés: a részletes népszámlálási adatok átadása és az ülésszakok miatt). */
const DRAW_FROM = 85, DRAW_SPAN = 200;
/** Megosztott kormányzásban ekkora eséllyel jön létre egyezség a térképről a bíróság előtt: a pártkötődés súlyával csökken (modellfeltevés, az adatcsomag nem közöl hozzá mércét). */
const DEAL0 = 0.75, DEAL_PID = 0.6;
/** Mennyire rajzol a saját javára az egységes pártirányítású törvényhozás: alap, a párt jogállami elkötelezettségének, illetve a bíróság ellenállásának visszatartó hatása (modellfeltevés; mérce: a dokumentált 2024-es és 2026-os térképek `skew` értékének szórása a törvényhozás által rajzolt tagállamokban). */
const BIAS0 = 1.15, BIAS_COMMIT = 0.6, BIAS_COURT = 0.3;
/** Per a térkép ellen: a kedvezményezett párt többlete (helyarány), amely fölött a per esélye nőni kezd, a növekedés üteme és a felső határ (modellfeltevés). */
const SUIT_FROM = 0.06, SUIT_K = 3.2, SUIT_MAX = 0.8;
/** A tagállami bíróságon elutasított ügy ekkora eséllyel kerül a Legfelsőbb Bíróság elé (modellfeltevés). */
const SUIT_FED = 0.35;
/** A pereljárás és a bírósági rajzolás ideje napokban (modellfeltevés). */
const SUIT_DAYS = 100, COURT_DAYS = 45;
/** Évtized közbeni újrarajzolás évenkénti (páratlan év) esélye a legerősebb ösztönzésnél, a pártnak nyerhető helyek száma, amelynél az ösztönzés teljes, és az a többlet (helyarány), ameddig a párt a térképpel eljuthat
 * (modellfeltevés; mérce: az adatcsomagban 2025–2026-ra dokumentált 9 új térkép kiugró érték, a hangolás célja ciklusonként átlagosan legfeljebb egy-két kezdeményezés; mért: két 34 éves futásban 5 és 8). */
const MID_H = 0.3, MID_SEATS = 2, MID_ROOM = 0.16;

/** A képviselőházi választás, amelyre az új beosztás még elkészülhet: az éve, a jelöltállítás kezdete (január 1.) és a legkorábbi nap, amikor a beosztás már elfogadható (amíg az előző elfogadott beosztás nem lépett hatályba, újat nem lehet mellé tenni). */
function target(w: World, lead: number): { y: number; from: number; open: number } {
  const us = usOf(w), s = us.st.findIndex((u) => u.k === 'state'), nx = us.geo.nx; let d = nextRegular(w, `H:${USPS[s]}-1`, w.day), y = yearOf(d);
  while (dayOf(y, 1, 1) - w.day < lead || (nx && y < nx.cd.y)) { d = nextRegular(w, `H:${USPS[s]}-1`, d); y = yearOf(d); }
  return { y, from: dayOf(y, 1, 1), open: nx && nx.cd.y !== y ? nextDue(us, 'plan') || w.day : w.day };
}
/** Az elfogadott, a megadott választástól érvényes beosztás; ha még nincs, a hatályosból készül (lapokra kifejtve), és a hatálybalépése a naptárba kerül. */
function pending(w: World, y: number): UsPlan {
  const us = usOf(w), g = us.geo; if (g.nx) { if (g.nx.cd.y === y) return g.nx.cd; throw new Error(`a(z) ${g.nx.cd.y}. évi beosztás még nem lépett hatályba`); }
  const old = g.cd, cols = old.base === 0 ? { of: old.of!, sp: old.sp ?? packSplits(splitsOf(old)) } : unfold(us, old), cd: UsPlan = { y, base: 0, ...cols, n: old.n.slice(), by: { ...old.by } };
  g.nx = { cd, from: dayOf(y, 1, 1) }; schedule(w, congressStart(w, y + 1), 'plan', String(y + 1)); us.vv++; return cd;
}
/** A beosztás oszlopai lapokra kifejtve (dokumentált vagy határok nélküli beosztásból; az utóbbinál a körzetek a tagállam lapjain a rajzolásig egyetlen körzetként állnak). */
function unfold(us: UsState, p: UsPlan): { of: string; sp: string } {
  const nf = D.faceCount(), of = new Float64Array(nf).fill(1); for (let s = 0; s < D.NST; s++) { const f = D.facesOf('st', s), m = faceMap(us, p, s); for (let i = 0; i < m.d1.length; i++) of[f[i]] = Math.max(1, m.d1[i]); }
  return { of: enc2(of), sp: '' };
}
/** Egy tagállam új beosztásának beírása az elfogadott beosztásba. */
function adopt(w: World, st: number, n: number, x: { of: string; o2: string; fr: string }, by: [string, PartyId | '', number], y: number): void {
  const us = usOf(w), p = pending(w, y), g = graphOf(st), a = g.f0, b = g.f0 + g.n, size = p.n.slice(); size[st] = n;
  const old = p.sp ?? packSplits(splitsOf(p)), [i0, i1] = splitRange(old, a, b), own = splitsOf({ o2: x.o2, fr: x.fr }).map(([f, d, q]): [number, number, number] => [f + a, d, q]), sp = old.slice(0, i0) + packSplits(own) + old.slice(i1);
  // új tárgy: a beosztáshoz kötött számolt gyorsítótárak nem keveredhetnek
  const cd: UsPlan = { ...p, of: p.of!.slice(0, 2 * a) + x.of + p.of!.slice(2 * b), sp, n: size, by: { ...p.by, [st]: by } }; delete cd.o2; delete cd.fr; us.geo.nx = { cd, from: us.geo.nx!.from }; us.vv++;
}

/** A térképet elfogadó erő: az a párt, amely mindkét kamarát és a kormányzói tisztséget is viszi, vagy a kormányzó ellenében is felülbírálhatja a vétót; '' = megosztott. Pártonkívüli törvényhozásnál (Nebraska) a kormányzó pártja. */
export function mapControl(w: World, st: number): { p: PartyId | ''; ov: boolean } {
  const us = usOf(w), u = us.st[st], G = u.off.G, g = G && G.h ? G.p : '', C = u.leg; if (!C.length) return { p: '', ov: false };
  const ctl = C.map((c) => (c.ctl.length === 1 ? c.ctl[0] : '')); if (ctl.every((x) => x === NONPART)) return { p: sideOf(us, g) ? g : '', ov: false };
  const p = ctl[0]; if (!p || p === NONPART || ctl.some((x) => x !== p) || !live(us).some((q) => q.id === p)) return { p: '', ov: false }; if (g === p) return { p, ov: false };
  const need = D.ruleFraction(stRule(w, st, 'veto.override')), ch = chOf(us, p); return C.every((c) => (c.m[ch] ?? 0) / c.n >= (need > 0 ? need : 1)) ? { p, ov: true } : { p: '', ov: false };
}
/** Mennyire rajzol a párt a saját javára (0…1): a párt tagállami szervezetének demokratikus és jogállami elkötelezettsége, a pártkötődés súlya és a tagállami bíróság összetétele szerint. */
function selfServing(us: UsState, st: number, pa: PartyId): { b: number; commit: number; court: number } {
  const s = stateSty(us, st, pa), commit = (s[0] + s[3]) / 2, ct = us.st[st].ct, own = sideOf(us, pa) > 0 ? ct : 1 - ct;
  return { b: r4(clamp(BIAS0 - BIAS_COMMIT * commit - BIAS_COURT * (1 - own) + 0.3 * (us.env.pid - 0.5), 0.15, 1)), commit, court: own };
}
/** Tiltja-e a szabály az évtized közbeni újrarajzolást. */
const midBarred = (w: World, st: number, k: 'cd' | 'su' | 'sl'): boolean => (k === 'cd' ? ['tb', 'jc'] : ['tb', 'tl', 'jl']).includes(String(stRule(w, st, 'red.mid')));
const ruleOf = (w: World, st: number, k: 'cd' | 'su' | 'sl'): 'L' | 'C' => (String(stRule(w, st, k === 'cd' ? 'red.cong' : 'red.leg')) === 'c' ? 'C' : 'L');
const seatsOf = (us: UsState, st: number): number => us.st[st].hsN ?? us.st[st].hs;
/** Rajzolás felvétele a napirendre. */
function openRd(w: World, x: Omit<UsRedist, 'd0'>): void { const us = usOf(w); us.geo.rd.push({ st: x.st, k: x.k, d0: w.day, due: x.due, a: x.a, pa: x.pa, why: x.why.slice(0, 3), ...(x.suit ? { suit: 1 as const } : {}) }); schedule(w, x.due, 'redist', `${USPS[x.st]}:${x.k}`); }
function closeRd(us: UsState, st: number, k: string): UsRedist | undefined { const i = us.geo.rd.findIndex((r) => r.st === st && r.k === k); return i < 0 ? undefined : us.geo.rd.splice(i, 1)[0]; }
/** Kongresszusi rajzolás határideje a kívánt naphoz legközelebb, a következő jelöltállítás előtt. */
const dueCd = (w: World, want: number): number => { const t = target(w, LEAD); return clamp(want, t.open + 1, Math.max(t.open + 1, t.from - 5)); };

/** Évtized közbeni újrarajzolás kezdeményezése egy tagállamban (ahol a szabály engedi); `false`, ha nem lehetséges. */
export function redraw(w: World, st: number, k: 'cd' | 'su' | 'sl', why: string[]): boolean {
  const us = usOf(w), u = us.st[st]; if (!u || u.k !== 'state' || us.geo.rd.some((r) => r.st === st && r.k === k)) return false;
  if (k === 'cd' ? seatsOf(us, st) < 2 || latest(us).base === 2 : !u.leg.some((c) => c.k === (k === 'su' ? 'U' : 'L'))) return false;
  if (midBarred(w, st, k) || ruleOf(w, st, k) !== 'L') return false; // a bizottságok évtizedenként egyszer ülnek össze
  const days = 60 + rngFor(us, 'rajz', `${USPS[st]}:${k}`, w.day).int(0, 90); openRd(w, { st, k, due: k === 'cd' ? dueCd(w, w.day + days) : w.day + days, a: 'L', pa: mapControl(w, st).p, why }); return true;
}

const HU_BY: Record<string, string> = { L: 'a törvényhozás', C: 'bizottság', J: 'a bíróság' };
/** Kongresszusi beosztás elfogadása a mai állapot szerint: a rajzoló meghatározása, a terv elkészítése, napló, esetleges per. */
function drawCd(w: World, rd: UsRedist): void {
  const us = usOf(w), st = rd.st, id = USPS[st], n = seatsOf(us, st), t = target(w, 1); if (n < 2) return;
  if (t.open > w.day) { openRd(w, { ...rd, due: t.open }); return; } // a már elfogadott beosztás hatálybalépéséig várni kell
  let a = rd.a, pa: PartyId | '' = '', bias = 0; const why: string[] = [...rd.why.slice(0, 1)];
  if (a !== 'J') a = ruleOf(w, st, 'cd');
  if (a === 'L') {
    const c = mapControl(w, st); pa = c.p;
    if (pa) { const s = selfServing(us, st, pa); bias = s.b; why.push(c.ov ? 'a törvényhozás többsége a kormányzó vétóját is felülbírálhatja' : 'a két kamarát és a kormányzói tisztséget ugyanaz a párt viszi', `a saját javára rajzolás mértéke ${num(bias, 2)} (jogállami elkötelezettség ${num(s.commit, 2)}, hozzá közel álló bírák aránya ${pct(s.court, 0)})`); }
    else {
      const deal = clamp01(DEAL0 - DEAL_PID * us.env.pid);
      if (rngFor(us, 'alku', id, w.day).f() >= deal) { const end = dayOf(t.y, 1, 1) - 4; why.push(`megosztott kormányzás, egyezség esélye ${pct(deal, 0)}`); if (w.day + 7 < end) { openRd(w, { st, k: 'cd', due: Math.min(w.day + COURT_DAYS, end), a: 'J', pa: '', why: why.slice(-1) }); usLog(w, { k: 'redist', lv: 'S', u: id, t: `${D.stInfo(st).hu}: nem született egyezség a kongresszusi körzetekről, a bíróság rajzol`, why, wt: 0.3 }); return; } a = 'J'; }
      else why.push(`megosztott kormányzásban létrejött egyezség (esélye ${pct(deal, 0)})`);
    }
  } else why.push(a === 'C' ? 'a szabály szerint bizottság rajzol' : 'a bíróság semleges térképet készít');
  const old = latest(us), n0 = old.n[st] ?? 0, vals = faceVals(w, st), s0 = old.base === 2 ? 0 : skewWith(w, old, st, vals), x = drawWith(w, st, n, { pa, bias, key: `${t.y}/${a}/${w.day}` }, vals);
  adopt(w, st, n, x, [a, pa, yearOf(w.day)], t.y); const now = us.geo.nx!.cd, s1 = skewWith(w, now, st, vals), sg = sideOf(us, pa) || 1, top = us.env.top, name = party(us, sg > 0 ? top[0] : top[1]).s, share = (x: number): string => pct(Math.abs(x)) + (x * sg >= 0 ? '' : ' (hátrány)');
  if (n !== n0) why.push(`a helyek száma ${n0} helyett ${n}`);
  usLog(w, { k: 'redist', lv: 'S', u: id, t: `${D.stInfo(st).hu}: új kongresszusi körzetbeosztás készült, ${n} körzettel (${HU_BY[a]})`, why, fx: [`a térkép várható többlete (${name}): ${share(s1)}, előtte ${share(s0)}`, `először a ${t.y}. évi választáson`], p: pa ? [pa] : [], wt: a === 'L' && pa ? 0.45 : 0.3 });
  count(w, 'redist.' + a);
  if (a === 'L' && pa) { // per a térkép ellen
    const adv = s1 * sideOf(us, pa), h = clamp((adv - SUIT_FROM) * SUIT_K, 0, SUIT_MAX); if (h > 0 && rngFor(us, 'terkepper', id, w.day).f() < h) { openRd(w, { st, k: 'cd', due: w.day + SUIT_DAYS, a: 'J', pa, why: [`a térkép várható többlete ${pct(adv)} a rajzoló párt javára, a per esélye ${pct(h, 0)}`], suit: 1 }); count(w, 'redist.suit'); }
  }
}
/** A bírósági kérelem iránya a szakpolitikai skálán: a térképpel hátrányba kerülő tömb pártja felé (−1 baloldali, +1 jobboldali). */
function suitDir(us: UsState, pa: PartyId): -1 | 1 { const s = sideOf(us, pa), [A, B] = us.env.top; return mainAxis(party(us, s > 0 ? B : A).pos) >= mainAxis(party(us, s > 0 ? A : B).pos) ? 1 : -1; }
/** Per eldöntése a tagállami bíróságon: helyt adáskor a bíróság rajzol, elutasításkor az ügy a Legfelsőbb Bíróság elé kerülhet. */
function trySuit(w: World, rd: UsRedist): void {
  const us = usOf(w), st = rd.st, id = USPS[st], pa = rd.pa; if (!pa || !us.par.some((p) => p.id === pa && p.end === undefined)) return; const dir = suitDir(us, pa), ct = us.st[st].ct, own = sideOf(us, pa) > 0 ? ct : 1 - ct, why = [...rd.why.slice(0, 1), `a tagállami legfelsőbb bíróságon a rajzoló párthoz közel álló bírák becsült aránya ${pct(own, 0)}`];
  if (stateCourt(w, st, dir, `map:${id}:${w.day}`)) {
    openRd(w, { st, k: 'cd', due: dueCd(w, w.day + COURT_DAYS), a: 'J', pa: '', why: ['a tagállami bíróság megsemmisítette a törvényhozás térképét'] }); count(w, 'redist.struck');
    usLog(w, { k: 'redist', lv: 'S', u: id, t: `${D.stInfo(st).hu}: a tagállami legfelsőbb bíróság megsemmisítette a kongresszusi körzetbeosztást`, why, fx: ['új térképet a bíróság készít'], wt: 0.5 }); return;
  }
  let fed = false; if (rngFor(us, 'terkepfed', id, w.day).f() < SUIT_FED) { const c = petition(w, { k: 'map', t: `${D.stInfo(st).hu} kongresszusi körzetbeosztása`, from: id, dom: 10, dir, ref: 'map:' + id, why: why.slice(0, 2) }); if (c) { ext(us).su[c.id] = st; fed = true; } }
  usLog(w, { k: 'redist', lv: 'S', u: id, t: `${D.stInfo(st).hu}: a tagállami legfelsőbb bíróság helybenhagyta a kongresszusi körzetbeosztást`, why, fx: fed ? ['az ügy a Legfelsőbb Bíróság elé került'] : [], wt: 0.35 });
}

// ---------------------------------------------------------------- tagállami törvényhozási körzetek
/** A törvényhozási körzetek eltolásának legnagyobb mértéke (logit; modellfeltevés, a `ch.ln` oszlop tartományán belül): teljesen pártos rajzolásnál, illetve ennyivel mozdulhat a semleges rajzoló a méltányos helyarány felé. */
const LN_PART = 0.42, LN_FAIR = 0.3;
/** Az eltolás a körzetek alapértékéhez egységnyi mértéknél (a tényleges eltolás ennek és a mértéknek a szorzata): a rajzoló a biztos körzetekből a szorosakba visz át szavazatokat; az eltolások összege nulla, így a tagállam egésze nem változik. */
function lnBase(l: readonly number[]): Float64Array { const n = l.length, g = new Float64Array(n); let m = 0; for (let i = 0; i < n; i++) { const p = winP(l[i] / 1.6); m += g[i] = 4 * p * (1 - p); } m /= Math.max(1, n); for (let i = 0; i < n; i++) g[i] -= m; return g; }
/** A tagállami törvényhozás körzeteinek újrarajzolása: szimulált térkép nincs, a rajzoló hatása körzetenkénti eltolás (`UsChamber.ln`, jelölt modellbecslés). */
function drawLn(w: World, rd: UsRedist): void {
  const us = usOf(w), st = rd.st, id = USPS[st], lv = rd.k === 'su' ? 'su' : 'sl', ch = us.st[st].leg.find((c) => c.k === (lv === 'su' ? 'U' : 'L')); if (!ch) return;
  const [a, b] = D.unitRange(lv === 'su' ? 'sldu' : 'sldl', st), l = Array.from(shares(w, lv).subarray(a, b), (x) => (x === x ? logit(x) : 0)), v = shares(w, 'st')[st]; if (!l.length || !(v === v)) return;
  const A = ruleOf(w, st, rd.k), c = A === 'L' ? mapControl(w, st) : { p: '' as PartyId | '', ov: false }, pa = c.p, s0 = skewOf(l, v); let t = 0; const why = rd.why.slice(0, 1), B = lnBase(l);
  if (pa) { const s = selfServing(us, st, pa); t = sideOf(us, pa) * s.b * LN_PART; why.push(`egységes pártirányítás, a saját javára rajzolás mértéke ${num(s.b, 2)}`); }
  else { let e = Math.abs(s0); const z = new Float64Array(l.length); for (let k = -6; k <= 6; k++) { const q = (k * LN_FAIR) / 6; for (let i = 0; i < z.length; i++) z[i] = l[i] + q * B[i]; const s = Math.abs(skewOf(z, v)); if (s < e - 1e-6) { e = s; t = q; } } why.push(A === 'C' ? 'a szabály szerint bizottság rajzol' : 'megosztott kormányzásban semleges térkép készült'); }
  const d = B.map((x) => t * x), before = ch.ln ? skewOf(l.map((x, i) => x + tiltAt(ch.ln!, i)), v) : s0; ch.ln = encQ('ch.ln', d); us.vv++; const s1 = skewOf(l.map((x, i) => x + tiltAt(ch.ln!, i)), v), n = l.length;
  usLog(w, { k: 'redist', lv: 'S', u: id, t: `${D.stInfo(st).hu}: új ${lv === 'su' ? 'felsőházi' : 'alsóházi'} körzethatárok (${HU_BY[A]} rajzolta; modellbecslés)`, why, fx: [`a térkép várható többlete a(z) ${party(us, us.env.top[0]).s} javára ${num(s1 * n)} hely, előtte ${num(before * n)}`], p: pa ? [pa] : [], wt: 0.15 });
}
const tiltAt = (ln: string, i: number): number => { const v = i < ln.length ? getQ('ch.ln', ln, i) : 0; return v === v ? v : 0; };

on('due:redist', 'census', (w, key) => {
  const us = usOf(w), [s, k] = key.split(':'), st = stOf(s), rd = closeRd(us, st, k); if (!rd) return; if (us.st[st].k !== 'state') return;
  if (k !== 'cd') drawLn(w, rd); else if (rd.suit) trySuit(w, rd); else drawCd(w, rd);
});
on('ruling', 'census', (w, key) => {
  const us = usOf(w), su = us.x?.census?.su, st = su?.[key]; if (!su || st === undefined) return; const d = us.fed.sc.dec.find((x) => x.id === key); delete su[key]; if (!d || d.out !== 1 || seatsOf(us, st) < 2) return;
  if (us.geo.rd.some((r) => r.st === st && r.k === 'cd')) { closeRd(us, st, 'cd'); unschedule(w, 'redist', `${USPS[st]}:cd`); }
  openRd(w, { st, k: 'cd', due: dueCd(w, w.day + COURT_DAYS), a: 'J', pa: '', why: ['a Legfelsőbb Bíróság megsemmisítette a kongresszusi körzetbeosztást'] }); count(w, 'redist.struck');
});
/** Évtized közbeni kezdeményezés: egységes pártirányítású tagállamban, ha a mai térkép a párt lehetőségeitől elmarad; az ösztönzést a szoros képviselőházi többség és a másik oldal friss újrarajzolásai növelik. */
on('month', 'census', (w) => {
  const t = ymd(w.day), us = usOf(w); if (t.m !== 3 || t.y % 2 === 0 || us.on !== 1 || !us.x?.voters) return;
  const g = us.geo, T = target(w, LEAD); if (T.y > t.y + 1 || t.y - g.cen < 2 || (us.x.census?.ap ?? g.cen) !== g.cen) return;
  const plan = latest(us), L = live(us), H = us.fed.hou, seats = L.map((p) => H.filter((s) => s.p === p.id).length).sort((x, y) => y - x), gap = Math.abs((seats[0] ?? 0) - (seats[1] ?? 0)) / Math.max(1, H.length), tight = clamp01(1.2 - 10 * gap);
  const rec = (sg: number): number => { let n = 0; for (const s of keys(plan.by)) { const b = plan.by[Number(s)]; if (b[0] === 'L' && b[1] && b[2] >= t.y - 3 && b[2] > g.cen + 1 && sideOf(us, b[1]) === -sg) n++; } return n; };
  for (let st = 0; st < us.st.length; st++) {
    const n = plan.n[st] ?? 0; if (us.st[st].k !== 'state' || n < 2 || ruleOf(w, st, 'cd') !== 'L' || midBarred(w, st, 'cd') || g.rd.some((r) => r.st === st && r.k === 'cd')) continue;
    const by = plan.by[st]; if (by && by[2] >= t.y - 2) continue; const c = mapControl(w, st), pa = c.p, sg = sideOf(us, pa); if (!pa || !sg) continue;
    const have = skew(w, plan, st) * sg, room = clamp(MID_ROOM - have, 0, MID_ROOM) * n * (by && by[1] === pa && by[0] === 'L' ? 0.4 : 1), k = rec(sg), s = selfServing(us, st, pa), h = MID_H * clamp01(room / MID_SEATS) * s.b * (0.25 + 0.75 * tight) * (1 + 0.5 * Math.min(2, k));
    if (h > 0.004 && rngFor(us, 'kozben', USPS[st], w.day).f() < h) { const why = [`egységes pártirányítás; a mai térkép többlete a pártnak ${pct(have)}, a rajzolással várhatóan ${num(room)} hely nyerhető`, `képviselőházi különbség: ${pct(gap)}; a másik oldal friss újrarajzolásai: ${k}`]; if (redraw(w, st, 'cd', why)) count(w, 'redist.mid'); }
  }
});
on('rule', 'census', (w, key) => {
  const us = usOf(w), g = us.geo; if (!us.x?.census || !g.cen) return;
  if (key === '-1:house.size') { if (nextDue(us, 'apport')) return; schedule(w, Math.max(w.day + 1, target(w, 200).open + 1), 'apport', 'size'); return; }
  const m = /^(\d+):red\.(cong|leg)$/.exec(key); if (m) for (const r of g.rd) if (r.st === Number(m[1]) && r.a !== 'J' && (r.k === 'cd') === (m[2] === 'cong')) r.a = ruleOf(w, r.st, r.k);
});

// ================================================================ népszámlálás és mandátumelosztás
/** Az elosztáshoz számított népesség aránya a lakónépességhez (a külföldön szolgálók hozzáadása): a 2020-as népszámlálás dokumentált aránya tagállamonként, a modell állandónak veszi. */
function overseas(st: number): number { const a = (D.apportionmentPop(2020) ?? [])[st] ?? 0, b = D.stInfo(st).pop20; return a > 0 && b > 0 ? a / b : 1; }
on('due:census', 'census', (w, key) => {
  const us = usOf(w), g = us.geo, y = Number(key), old = g.cp, y0 = g.cen, cp = us.st.map((u, i) => Math.round(u.pop * overseas(i))), sum = (a: readonly number[]): number => a.reduce((s, x, i) => s + (us.st[i].k === 'terr' ? 0 : x), 0), G = cp.map((x, i) => [x / old[i] - 1, i] as const).filter(([, i]) => us.st[i].k === 'state').sort((a, b) => b[0] - a[0]);
  g.cen = y; g.cp = cp; const hu = (k: number): string => `${D.stInfo(G[k][1]).hu} ${G[k][0] >= 0 ? '+' : '−'}${pct(Math.abs(G[k][0]))}`;
  usLog(w, { k: 'census', lv: 'F', u: 'us', t: `Népszámlálás: ${int(sum(cp))} fő él az 50 tagállamban és a fővárosban`.replace('50 tagállamban', `${us.st.filter((u) => u.k === 'state').length} tagállamban`), why: [`${y0} óta ${pct(sum(cp) / sum(old) - 1)} változás a születések, a halálozások és a vándorlás egyenlegéből`, `leggyorsabban nőtt: ${hu(0)}, ${hu(1)}`, `legkevésbé nőtt: ${hu(G.length - 1)}, ${hu(G.length - 2)}`], fx: ['a képviselőházi helyeket az új népességek szerint kell elosztani'] });
  // a törvény szerint az elnök az új Kongresszus első ülésszakának első hetében közli az elosztást
  let c = congressStart(w, y + 1); if (c <= w.day) c = w.day; schedule(w, c + 7, 'apport', String(y)); note(w, 'census', String(y));
});
/** A tagállamok helyszáma az utolsó népszámlálás népességei és a Ház létszáma szerint (az egység sorszáma szerint; nem tagállam: 0). */
export function shareSeats(w: World): number[] { const us = usOf(w), S = us.st.map((_, i) => i).filter((i) => us.st[i].k === 'state'), got = apportion(S.map((i) => us.geo.cp[i]), fedNum(w, 'house.size')), out = us.st.map(() => 0); S.forEach((i, k) => { out[i] = got[k]; }); return out; }
on('due:apport', 'census', (w, key) => {
  const us = usOf(w), g = us.geo, t = target(w, key === 'size' ? 200 : LEAD), x = ext(us); if (t.open > w.day) { schedule(w, t.open + 1, 'apport', key); return; }
  const got = shareSeats(w), full = x.ap !== g.cen || latest(us).base === 2, was = us.st.map((u) => u.hs), d = got.map((n, i) => n - was[i]), S = us.st.map((_, i) => i).filter((i) => us.st[i].k === 'state'), cp = g.cp, tot = S.reduce((s, i) => s + cp[i], 0), size = got.reduce((a, b) => a + b, 0), up = S.filter((i) => d[i] > 0).sort((a, b) => d[b] - d[a] || a - b), dn = S.filter((i) => d[i] < 0).sort((a, b) => d[a] - d[b] || a - b);
  x.ap = g.cen; const p0 = pending(w, t.y), lst = (a: number[]): string => a.map((i) => `${D.stInfo(i).hu} ${d[i] > 0 ? '+' : '−'}${Math.abs(d[i])}`).join(', ');
  for (const i of S) { us.st[i].hsN = got[i]; us.st[i].evN = got[i] + 2; }
  usLog(w, { k: 'census', lv: 'F', u: 'us', t: `A képviselőházi helyek újraelosztása: ${up.length + dn.length} tagállam helyeinek száma változik`, why: [`a ${g.cen}. évi népszámlálás népességei az egyenlő arányok módszerével, ${size} helyre`, `egy helyre átlagosan ${int(tot / size)} lakos jut`], fx: [up.length ? 'több hely: ' + lst(up) : 'egyik tagállam sem kap több helyet', dn.length ? 'kevesebb hely: ' + lst(dn) : 'egyik tagállam sem veszít helyet', `az elektorok száma is változik, először a ${t.y}. évi választáson`] });
  for (const i of S) {
    const n0 = p0.n[i] ?? 0, n = got[i], why = [d[i] ? `a helyek száma ${was[i]} helyett ${n}` : 'a népszámlálás utáni kötelező újrarajzolás'], r = rngFor(us, 'rajznap', USPS[i], w.day);
    if (n === 1) { if (n0 !== 1) adopt(w, i, 1, drawPlan(w, i, 1, { pa: '', bias: 0, key: String(t.y) }), ['L', '', yearOf(w.day)], t.y); }
    else if (full || n !== n0) { const old = closeRd(us, i, 'cd'); if (old) unschedule(w, 'redist', USPS[i] + ':cd'); openRd(w, { st: i, k: 'cd', due: Math.min(w.day + DRAW_FROM + r.int(0, DRAW_SPAN), t.from - 40), a: ruleOf(w, i, 'cd'), pa: mapControl(w, i).p, why }); }
    if (!full) continue;
    for (const c of us.st[i].leg) { // a törvényhozási körzetek a soron következő rendes választás előtt készülnek el
      const k = c.k === 'U' ? 'su' : 'sl', y = yearOf(w.day), odd = yearOf(nextRegular(w, `${k === 'su' ? 'SU' : 'SL'}:${USPS[i]}-0`, w.day)) === y, due = odd ? w.day + 40 + r.int(0, 50) : w.day + DRAW_FROM + r.int(0, DRAW_SPAN); if (us.geo.rd.some((q) => q.st === i && q.k === k)) continue; openRd(w, { st: i, k, due, a: ruleOf(w, i, k), pa: mapControl(w, i).p, why: ['a népszámlálás utáni kötelező újrarajzolás'] });
    }
  }
});
/**
 * Új tagállam felvétele a népszámlálási és elosztási adatokba (evolution.ts hívja a felvételkor): a következő mandátumelosztásig egyetlen, a Ház létszáma fölötti ideiglenes hely (mint 1959-ben Alaszkáé és Hawaiié),
 * és ennek megfelelő elektorszám. A szenátusi helyeket a seats.ts `admitSeats` függvénye adja, a jogállást (`k`, `adm`) az evolution.ts írja.
 */
export function admitUnit(w: World, st: number): void {
  const us = usOf(w), u = us.st[st], g = us.geo; if (!u) throw new Error('nem létező egység: ' + st); if (g.cd.n[st] > 0) return;
  const put = (p: UsPlan): UsPlan => { const n = p.n.slice(); n[st] = 1; return { ...p, n }; };
  g.cd = put(g.cd); if (g.nx) g.nx = { cd: put(g.nx.cd), from: g.nx.from }; u.hs = 1; u.ev = 3; if (us.st.some((x) => x.hsN !== undefined)) { u.hsN = 1; u.evN = 3; } rebuildHouse(w, g.cd.n); us.vv++;
}

// ================================================================ népesség
/** A dokumentált 2026-os nemzetközi vándorlás ennyi év alatt közelít a hivatalos előreszámítás szintjéhez (modellfeltevés). */
const INTL_YEARS = 5;
/** A bevándorlási terület szövetségi állásának egységnyi elmozdulása ekkora részével változtatja a nemzetközi vándorlást (modellfeltevés; mérce (közismert, az adatcsomag csak a fő változatot tartalmazza): az előreszámítás magas és alacsony bevándorlású változata a fő változathoz képest nagyjából ±40–50%). */
const INTL_POL = 0.9;
/** A megyék és települések dokumentált 2020–2025-ös eltérő növekedésének felezési ideje évben (modellfeltevés: a rövid, járvány alatti időszak eltérései nem maradnak fenn teljes egészükben), és az éves egyedi szórás tagállamra, megyére, településre (arány). */
const LOCAL_HALF = 14, NOISE_ST = 0.0008, NOISE_CTY = 0.0015, NOISE_PL = 0.002;
/** A becslési időszak hossza években (2020. április 1. – 2025. július 1.). */
const SPAN = 5.25;
interface PopBase { nat: Float64Array; intl: Float64Array; dom: Float64Array; usNat: number; usIntl: number; usPop: number; cdev: Float64Array; ps: Int32Array; pdev: Float64Array; psh: Float64Array; w: Float64Array; cst: ArrayLike<number> }
let PB: PopBase | null = null;
/** A dokumentált népmozgalmi ráták (2024–2026 átlaga), a megyék és a települések eltérése a tagállamuktól, illetve a megyéjüktől. Csak az adatcsomagból. */
function popBase(): PopBase {
  if (PB) return PB; const ns = D.NST, nat = new Float64Array(ns).fill(NaN), intl = new Float64Array(ns).fill(NaN), dom = new Float64Array(ns).fill(NaN), Y = D.stateComponentYears().slice(-3), E = D.stateEstimate(2026); let a = 0, b = 0, P = 0;
  for (let s = 0; s < ns; s++) { let x = 0, i = 0, d = 0; for (const y of Y) { x += D.stateComponent('births', y)[s] - D.stateComponent('deaths', y)[s]; i += D.stateComponent('intl', y)[s]; d += D.stateComponent('dom', y)[s]; } const n = E[s] * Y.length; nat[s] = x / n; intl[s] = i / n; dom[s] = d / n; if (dom[s] === dom[s]) { a += x; b += i; P += n; } }
  const C = D.countyCols(), nc = C.st.length, gn = D.countyNatural(), gm = D.countyMigration(), gt = D.countyGrowth(), w = new Float64Array(nc), rate = new Float64Array(nc), sr = new Float64Array(ns), sw = new Float64Array(ns), cdev = new Float64Array(nc);
  for (let c = 0; c < nc; c++) { w[c] = C.pop25[c] > 0 ? C.pop25[c] : C.pop20[c]; const x = gn[c] + gm[c], q = x === x ? x : gt[c]; rate[c] = q === q ? q / 1000 / SPAN : 0; sr[C.st[c]] += w[c] * rate[c]; sw[C.st[c]] += w[c]; }
  for (let c = 0; c < nc; c++) cdev[c] = clamp(rate[c] - sr[C.st[c]] / (sw[C.st[c]] || 1), -0.03, 0.04);
  const np = D.placeCount(), ps = Int32Array.from(D.placeCol('cty')), p20 = D.placeCol('p20'), p25 = D.placeCol('p25'), pdev = new Float64Array(np), psh = new Float64Array(np);
  for (let i = 0; i < np; i++) { const c = ps[i]; psh[i] = c >= 0 ? clamp01(p25[i] / Math.max(1, w[c])) : 1; pdev[i] = c >= 0 && p20[i] > 0 && p25[i] > 0 ? clamp(dlog(p25[i] / p20[i]) / SPAN - rate[c], -0.03, 0.04) * (1 - psh[i]) : 0; }
  return (PB = { nat, intl, dom, usNat: a / P, usIntl: b / P, usPop: P / Y.length, cdev, ps, pdev, psh, w, cst: C.st });
}
/** Az országos természetes szaporodás és nemzetközi vándorlás rátája egy évben: a hivatalos előreszámítás fő változata (a végpontján túl az utolsó év értéke). */
function national(y: number): { nat: number; intl: number } { const { y0, n } = D.projYears(), i = clamp(y - y0, 0, n - 1), p = D.projCol('pop')[i]; return { nat: (D.projCol('b')[i] - D.projCol('d')[i]) / p, intl: D.projCol('nim')[i] / p }; }
/** A tagállamok éves növekedési rátája: természetes szaporodás és nemzetközi vándorlás (dokumentált szint, az előreszámítás országos pályáján), belföldi vándorlás a tagállami gazdaságból (`eco.mig`, országosan nulla összeggel). */
function growthRates(us: UsState, y: number, im0: number): number[] {
  const B = popBase(), N = national(y), N0 = national(2026), z = clamp01((y - 2026) / INTL_YEARS), pol = clamp(1 - INTL_POL * ((us.fed.pol[8] ?? im0) - im0), 0.2, 2), intl = (B.usIntl + (N.intl - B.usIntl) * z) * pol, dNat = N.nat - N0.nat;
  const any = us.st.some((u) => u.eco.mig !== 0), dom = us.st.map((u, s) => (any ? u.eco.mig / 1000 : B.dom[s] === B.dom[s] ? B.dom[s] : 0)); let m = 0, P = 0; us.st.forEach((u, s) => { if (B.dom[s] === B.dom[s]) { m += dom[s] * u.pop; P += u.pop; } }); m /= P || 1;
  return us.st.map((_, s) => {
    if (B.dom[s] === B.dom[s]) return B.nat[s] + dNat + (intl * B.intl[s]) / B.usIntl + dom[s] - m;
    // Puerto Rico: a dokumentált természetes fogyás és nemzetközi egyenleg; a belföldi vándorlását a forrás nem közli. A szigetterületeken nincs népmozgalmi adat: a modell állandó népességet tart.
    return B.nat[s] === B.nat[s] ? B.nat[s] + (dNat < 0 ? dNat : 0) + B.intl[s] : 0;
  });
}
/** Az évente lépő népesség: tagállamok, majd a megyék a tagállam összegéhez igazítva, végül a települések a megyéjükkel. Oszloponként egy kibontás és egy visszaírás; a lassú elmozdulás valószínűségi kerekítéssel íródik vissza. */
on('year', 'census', (w, _key, day) => {
  const us = usOf(w), y = yearOf(day), x = ext(us), B = popBase(), r = usRng(w, 'us:census'), u01 = (): number => r.f();
  if (x.im === undefined) x.im = r4(us.fed.pol[8] ?? 0.5);
  const G = growthRates(us, y - 1, x.im), k = dexp((-0.6931 * Math.max(0, y - yearOf(us.d0))) / LOCAL_HALF), ns = us.st.length;
  us.st.forEach((u, s) => { u.pop = Math.max(1000, Math.round(u.pop * (1 + G[s] + (G[s] ? r.n(0, NOISE_ST) : 0)))); });
  const z = getQ('cty.pg', 'gA', 0), pg = decQ('cty.pg', us.cty.pg), nc = pg.length, old = pg.slice(), sum = new Float64Array(ns), w0 = new Float64Array(ns), g = new Float64Array(nc);
  for (let c = 0; c < nc; c++) { const s = B.cst[c]; g[c] = pg[c] - z + B.cdev[c] * k + (G[s] ? NOISE_CTY * (r.f() + r.f() - 1) * 2.45 : 0); sum[s] += B.w[c] * dexp(g[c]); w0[s] += B.w[c]; }
  const fit = us.st.map((u, s) => (sum[s] > 0 ? dlog(((u.pop / popAt(s, us.d0)) * w0[s]) / sum[s]) : 0)); for (let c = 0; c < nc; c++) pg[c] = clamp(g[c] + fit[B.cst[c]], -1.19, 1.19) + z;
  us.cty.pg = encQ('cty.pg', pg, u01); const now = decQ('cty.pg', us.cty.pg), n1 = us.loc.city.length;
  const step = (i: number): number => { const c = B.ps[i]; return (c >= 0 ? now[c] - old[c] : 0) + B.pdev[i] * k + NOISE_PL * (1 - B.psh[i]) * (r.f() + r.f() - 1) * 2.45; };
  for (let i = 0; i < n1; i++) { const t = us.loc.city[i]; t.pg = r4(clamp(t.pg + step(i), -1.19, 1.19)); }
  const q0 = D.placeTierCount(1), t2 = decQ('t2.pg', us.loc.t2.pg); for (let i = 0; i < t2.length; i++) t2[i] = clamp(t2[i] + step(q0 + i), -1.19, 1.19); us.loc.t2.pg = encQ('t2.pg', t2, u01);
  // döntés nélkül lekerült térképügyek törlése
  for (const id of keys(x.su)) if (!us.fed.sc.doc.some((c) => c.id === id)) delete x.su[id];
  us.vv++; tend(w);
});
/** A soron következő népszámlálás a naptárba kerül, amint az éve elkezdődött (április 1.). */
function tend(w: World): void { const us = usOf(w), y = nextCensus(us), d = dayOf(y, 4, 1); if (yearOf(w.day) >= y && !nextDue(us, 'census')) schedule(w, Math.max(d, w.day), 'census', String(y)); }
type Ext = NonNullable<NonNullable<UsState['x']>['census']>;
function ext(us: UsState): Ext { const x = us.x?.census; if (!x) throw new Error('a népszámlálási modul állapota hiányzik'); return x; }
on('load', 'census', (w) => { const us = usOf(w); (us.x ??= {}).census ??= { ap: us.geo.cen, su: {} }; });

// ---------------------------------------------------------------- kezdőállapot
/** Körzetek száma egységenként: a dokumentált elosztás; a szavazati jog nélküli egységeké 0. */
const seats2020 = (): number[] => { const s = D.seatsByCensus(2020) ?? []; return Array.from({ length: D.NST }, (_, i) => s[i] ?? 0); };
/** A 2026-os választás új beosztásának első napja, amelytől a jelöltállítás már ezt használja (a jelöltállítás legkorábbi határidői 2025 végén, 2026 elején jártak le; modellfeltevés: 2026. január 1.). */
const NX_FROM = dayOf(2026, 1, 1);
/** Az adatcsomag legutóbbi népességbecslése, amely a kezdőnapon már ismert (július 1-jei állapot); a négy szigetterületé a 2020-as népszámlálás. */
function popAt(st: number, day: number): number {
  const s = D.stInfo(st); let v = s.pop20;
  s.pop.forEach((p, i) => { if (p > 0 && dayOf(2020 + i, 7, 1) <= day) v = p; });
  return v;
}
on('init', 'census', (w) => {
  const us = usOf(w), n = seats2020(), ap = D.apportionmentPop(2020) ?? [], ev = D.electorsByCensus(2020) ?? [], at120 = congressStart(w, 2027), made: UsPlan['by'] = {};
  // a rajzoló pártja nem szerepel az adatcsomagban: az üres párt jelentése „nincs dokumentált adat”
  for (const m of D.midDecadeMaps()) made[m.st] = [m.by, '', yearOf(m.day)];
  const old: UsPlan = { y: 2024, base: 1, n, by: {} }, cur: UsPlan = { y: 2026, base: 1, n: n.slice(), by: made };
  us.geo = { cd: us.d0 >= at120 ? cur : old, cen: 2020, cp: us.st.map((_, i) => (ap[i] > 0 ? ap[i] : D.stInfo(i).pop20)), rd: [] };
  if (us.d0 < at120 && us.d0 >= NX_FROM) { us.geo.nx = { cd: cur, from: NX_FROM }; schedule(w, at120, 'plan', '2027'); }
  us.st.forEach((u, i) => { u.pop = popAt(i, us.d0); u.hs = n[i]; u.ev = ev[i] ?? 0; delete u.hsN; delete u.evN; });
  (us.x ??= {}).census = { ap: 2020, su: {} }; tend(w);
});

/** A két beosztás eltér-e a tagállamban: más a körzetek száma, vagy valamelyik régi körzet nem egészében egyetlen, azonos számú új körzet. */
function changed(us: UsState, a: UsPlan, b: UsPlan, st: number): boolean {
  if (a.n[st] !== b.n[st]) return true;
  if (a.base === 0 && b.base === 0) { const g = graphOf(st), x = g.f0, y = g.f0 + g.n; const own = (p: UsPlan): string => { const s = p.sp ?? packSplits(splitsOf(p)); return s.slice(...splitRange(s, x, y)); }; return a.of!.slice(2 * x, 2 * y) !== b.of!.slice(2 * x, 2 * y) || own(a) !== own(b); }
  for (let d = 1; d <= a.n[st]; d++) { const o = overlap(us, a, b, st, d); if (o.length !== 1 || o[0][0] !== d) return true; }
  return false;
}
/** Az elfogadott beosztás hatályba lépése az új Kongresszus megalakulásának napján: beosztás, helyek és elektorok száma, a képviselőházi helyek sora, értesítés a megváltozott tagállamokról. */
on('due:plan', 'census', (w) => {
  const us = usOf(w), g = us.geo, nx = g.nx; if (!nx) return;
  const old = g.cd, ch = us.st.map((_, i) => i).filter((i) => changed(us, old, nx.cd, i)), size = us.st.filter((_, i) => old.n[i] !== nx.cd.n[i]).length;
  g.cd = nx.cd; delete g.nx;
  for (let i = 0; i < us.st.length; i++) { const u = us.st[i]; u.hs = nx.cd.n[i]; if (u.k === 'state') u.ev = u.hs + 2; delete u.hsN; delete u.evN; }
  rebuildHouse(w, nx.cd.n); us.vv++;
  if (ch.length) {
    const law = (k: string): number => ch.filter((i) => nx.cd.by[i]?.[0] === k).length, doc = nx.cd.base === 1;
    const why = [`új beosztás: ${law('L')} tagállamban a törvényhozás, ${law('C')} tagállamban bizottság, ${law('J')} tagállamban bíróság rajzolta`];
    if (size) why.push(`a mandátumok újraelosztása ${size} tagállam képviselőinek számát változtatta meg`);
    usLog(w, { k: 'redist', lv: 'F', u: 'us', t: `Hatályba lépett az új kongresszusi körzetbeosztás ${ch.length} tagállamban`, why, fx: [`${ch.reduce((s, i) => s + nx.cd.n[i], 0)} képviselőházi hely körzethatárai érintettek`], src: doc ? 'pend' : 'sim' });
  }
  for (const i of ch) note(w, 'plan', String(i));
});
checker('census:geo', (w, us, bad) => {
  const g = us.geo; if (!g.cen) return; // még nem épült fel a kezdőállapot
  if (g.cd.n.length !== us.st.length || g.cp.length !== us.st.length) bad('az egységenkénti listák hossza hibás');
  let ev = 0; us.st.forEach((u, i) => {
    if (u.hs !== g.cd.n[i]) bad(`${u.id}: ${u.hs} képviselőházi hely, a beosztásban ${g.cd.n[i]} körzet`);
    if (u.k === 'state' && (u.hs < 1 || u.ev !== u.hs + 2)) bad(`${u.id}: ${u.hs} hely és ${u.ev} elektor nem illik össze`);
    if (!(u.pop > 0)) bad(`${u.id}: nincs népesség`); ev += u.ev;
  });
  if (!(ev > 0)) bad('nincs elektor');
  const next = nextCensus(us), y = yearOf(w.day); if (w.day > us.d0 && us.at.y === dayOf(y, 1, 1) && y >= next && !nextDue(us, 'census')) bad(`a(z) ${next}. évi népszámlálás nem történt meg, és nincs a naptárban`);
  us.st.forEach((u, st) => { for (const x of u.leg) if (x.ln !== undefined) { const [a, b] = D.unitRange(x.k === 'U' ? 'sldu' : 'sldl', st); if (x.ln.length !== b - a || !/^[A-Za-z0-9_-]*$/.test(x.ln)) bad(`${u.id}/${x.k}: a körzeteltolások oszlopának hossza vagy jele hibás (${x.ln.length} körzet, várt: ${b - a})`); } });
  const OK = /^[A-Za-z0-9_-]*$/, nc = D.unitCount('cty'), n2 = D.placeCount() - D.placeTierCount(1), nf = D.faceCount();
  if (us.cty.pg.length !== 2 * nc || !OK.test(us.cty.pg)) bad('cty.pg: hibás hossz vagy jel'); if (us.loc.t2.pg.length !== 2 * n2 || !OK.test(us.loc.t2.pg)) bad('t2.pg: hibás hossz vagy jel');
  for (const [k, p] of [['hatályos', g.cd], ['elfogadott', g.nx?.cd]] as const) if (p && p.base === 0) {
    for (const [c, n, x] of [['of', 2 * nf, p.of], ...(p.sp === undefined ? [['o2', 2 * nf, p.o2], ['fr', nf, p.fr]] as const : [])] as const) if (x?.length !== n) bad(`a ${k} beosztás ${c} oszlopának hossza ${x?.length ?? 'nincs'} (várt: ${n})`);
    if (p.sp !== undefined) { const L = splitsOf(p); if (p.sp.length % 6 || !OK.test(p.sp) || L.some((e, i) => e[0] >= nf || e[1] < 1 || e[2] < 1 || (i > 0 && L[i - 1][0] >= e[0]))) bad(`a ${k} beosztásban a megosztott lapok listája hibás`); if (p.o2 !== undefined || p.fr !== undefined) bad(`a ${k} beosztás kétféle alakban tárolja a megosztott lapokat`); }
  }
  if (g.nx) { if (g.nx.cd.n.length !== us.st.length) bad('az elfogadott beosztás hossza hibás'); if (!us.el.cal.some((d) => d[1] === 'plan' && d[0] >= w.day)) bad('az elfogadott beosztás hatálybalépése nincs a naptárban'); }
});
/** Az ellenőrzött szimulált beosztások (a változatlan oszlopokat nem kell újra bejárni; csak a sebességet érinti). */
const CHECKED = new WeakMap<UsPlan, string[]>();
checker('census:plans', (w, us, bad) => {
  const g = us.geo; if (!g.cen) return; const y0 = yearOf(us.d0);
  for (const p of g.nx ? [g.cd, g.nx.cd] : [g.cd]) if (p.base === 0) {
    // a szimulációban rajzolt tagállamok: minden lap körzetben, a körzetek teljesek és összefüggők (a népesség az elfogadás óta mozdul, ezért itt csak a durva hiba számít)
    let e = CHECKED.get(p); if (!e) { e = []; for (const s of keys(p.by)) if (p.by[Number(s)][2] >= y0) e.push(...planIssues(us, p, Number(s), 0.6)); CHECKED.set(p, e); } for (const x of e) bad(`${p.y}: ${x}`);
  }
  // elosztás után, a jelöltállítás kezdetétől a beosztás körzeteinek száma az új helyszám
  if (g.nx && w.day >= g.nx.from) us.st.forEach((u, i) => { if (u.hsN !== undefined && g.nx!.cd.n[i] !== u.hsN) bad(`${u.id}: az elfogadott beosztásban ${g.nx!.cd.n[i]} körzet, az elosztás szerint ${u.hsN} hely`); });
});
checker('census:redist', (_w, us, bad) => {
  const seen = new Set<string>(); if (us.geo.rd.length > 3 * us.st.length) bad(`${us.geo.rd.length} folyamatban lévő körzetrajzolás`);
  for (const r of us.geo.rd) { const k = `${us.st[r.st]?.id}:${r.k}`; if (seen.has(k)) bad('kettős körzetrajzolás: ' + k); seen.add(k); if (!us.el.cal.some((d) => d[1] === 'redist' && d[2] === k && d[0] === r.due)) bad('a körzetrajzolás nincs a naptárban: ' + k); }
  for (const d of us.el.cal) if (d[1] === 'redist' && !seen.has(d[2])) bad('gazdátlan körzetrajzolási tétel a naptárban: ' + d[2]);
  const x = us.x?.census; if (us.geo.cen && !x) bad('a modul állapota hiányzik'); if (x && keys(x.su).length > CAPS.docket) bad(`${keys(x.su).length} térképügy`);
});
