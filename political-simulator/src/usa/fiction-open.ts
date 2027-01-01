/**
 * A kitalált település nyitó állapota egy szereposztásból, és a hely, ahová kerül: a befogadó megye, a helyettes sorok és a városok az adatcsomag olvasóiból (terv: D 7.1–7.3; a tesztek segédfájljából átemelve).
 *
 * Alapelvek:
 *  - Az `opening` a szereposztás, a hely és a mag tiszta függvénye. Sorsolás csak a születésnaphoz, a leírás nélküli vonásokhoz, a saját irányhoz és a saját lakáshoz kell.
 *  - A gazdaság, a költségvetés, az iskola, a biztonság és a sajtó itt semleges induló értéket kap; az első havi lépések innen indulnak.
 *  - Egyetlen lépés sem olvas nevet: a fájl kulcsai csak a sorok összekapcsolására szolgálnak.
 */
import type { PartyId } from '../world/types.ts';
import { dayOf, parseDay, ymd } from '../core/calendar.ts';
import type { UsState } from './types.ts';
import { clamp01, r4, rngFor } from './util.ts';
import { countyCols, ctyIdx, faceCols, facesOf, placeCol, placeCount, placeIsOverlay, placeNames, placeTierCount, placeXY, schoolCol, schoolCount } from './data.ts';
import { ADULT, FCAPS, PARTNER_AGE, adultDay, ageOf, childSigns, kin, setTie, signOf, tieKinds, touchIds, type FicState, type Fid, type Firm, type Hid, type Res, type Rid, type Sector, type TownOffice } from './fiction-types.ts';
import { BAND_WEALTH, OUT_BAND, castOf, openingFirm, sectorOf, type CastFile } from './fiction-data.ts';
import { stepParents } from './fiction-life.ts';

// ================================================================ A) a nyitó állapot (átemelhető a felépítésbe)
/** Családi kapcsolatok nyitó erőssége, ahol a fájl nem ad sort: pár, szülő–gyermek, testvér, nagyszülő–unoka (modellfeltevés). */
export const KIN_TIE = { pair: 0.6, parent: 0.6, sib: 0.4, grand: 0.35 };
/** Nyitó ismertség: mindenki, cégtulajdonos, tisztségviselő, polgármester; nyitó bizalom (modellfeltevés). */
export const KN = { all: 0.05, owner: 0.15, seat: 0.25, mayor: 0.5 }, TRUST = 0.5;
/** Saját irány és stílus szórása a semleges középpont körül (modellfeltevés; élő környezetben a középpont a megye választóinak iránya). */
const POS_SD = 0.12;
/** A település nyitó politikai eltérése a megyéjétől (log-esély): a fájl értéke körüli sorsolás szórása. A település összetétele a megyéhez képest nem ismert, ezért a mag dönti el, merre tér el (modellfeltevés, nincs dokumentált mérce). */
export const OFF_SD = 0.2;
/** A horgonynapnál korábbi kezdés (D 7.4): tisztséget 25, nyugdíjat 62 éves kortól visel a szereposztás tagja; a fiatalabb helyére sorsolt lakó kerül, a nyugdíjas akkor még dolgozik (modellfeltevés). */
const EARLY = { office: 25, retire: 62 };
/** Saját lakás esélye: a negyed aránya a vagyoni sáv szorzójával (modellfeltevés; 0. elem kitöltő). */
const OWN_BAND = [0, 0.3, 0.7, 1, 1.4, 1.6];
/** Tisztségek, és a nyitó megbízások lejárata: hány év múlva január 1-jén (modellfeltevés; a valódi időpontokat a helyettes sorok adják). 0: határozatlan. */
export const OFFICES: readonly TownOffice[] = ['FM', 'FC-0', 'FC-1', 'FC-2', 'FC-3', 'FC-4', 'FC-5', 'FS-0', 'FS-1', 'FS-2', 'FS-3', 'FS-4', 'FJ', 'FP', 'FH'];
const untilOf = (of: TownOffice, an: number): number => (of === 'FP' || of === 'FH' ? 0 : dayOf(ymd(an).y + (of[1] !== 'C' && of[1] !== 'S' ? 2 : Number(of.slice(3)) % 2 ? 4 : 2), 1, 1));
/** A lakosság nyitó megoszlása ötéves korcsoportokban (18 csoport, az utolsó 85 év fölött; modellfeltevés). */
const AGES = [0.058, 0.062, 0.066, 0.066, 0.058, 0.058, 0.06, 0.061, 0.061, 0.066, 0.071, 0.072, 0.066, 0.056, 0.045, 0.031, 0.021, 0.022];
/** Középiskolások aránya a lakosságban (modellfeltevés). */
const PUPILS = 0.052;

/** A hely, ahová a település kerül: megye sora, népessége, helyettes sorok, városnév → településsor, a megye pártpárja. */
export interface At { host: number; pop: number; px: FicState['px']; loc(place: string): number; top: [PartyId, PartyId] }
/** `shift`: az egész helyzet eltolása években; `d0`: a kezdőnap; `mid`: a saját irány középpontja, 4 tengely (a megye választói; hiányzik: semleges, 0,5). */
export interface OpenOpts { shift?: number; d0?: number; mid?: readonly number[] }
/** A felépített állapot és a fájl kulcsainak megfelelői (a névtelen felmenőké is). `empty`: betöltetlen helyek, amelyeket sorsolt lakó tölt majd be. */
export interface Opened { us: UsState; S: FicState; id: Record<string, Rid>; fid: Record<string, Fid>; hid: Record<string, Hid>; empty: TownOffice[] }

/** Üres település a nyitó napon: személy, cég, család nélkül. */
export function frame(id: string, dv: number, an: number, d0: number, shift: number, at: At, pop: number, off: number, school: readonly number[]): FicState {
  const of: FicState['of'] = {}; for (const o of OFFICES) of[o] = { h: '', since: an, until: untilOf(o, an), by: 'start' };
  return {
    v: 1, id, dv, o: { host: at.host, shift }, px: { ...at.px }, an, d0, nr: 1, nb: 1, nh: 1, r: {}, a: [], t: {}, h: {}, b: {},
    g: { tau: 0.012, res: 0.03, debt: 0.3, sp: [0.3, 0.3, 0.15, 0.25], ql: [0.5, 0.5, 0.5, 0.5], ap: 50, ord: [] },
    s: school.map((x) => ({ n: Math.round(pop * PUPILS * x), q: 0.5, lv: 1, ten: 0, open: 1 as const })),
    e: { inc: 1, un: 0.045, ub: 0.05, P: 1, H: r4(1 / (1 - 0.055)), vac: 0.055, av: 1, dp: 0 },
    m: { f: '', reach: 0.35, att: 0.3 }, q: { q: 0.55, load: 0.45 }, z: { sh: r4(pop / at.pop), age: AGES.map((x) => Math.round(x * pop)), grad: 0.35, dl: off, top: [...at.top] },
    of, cd: {}, mv: [], cal: [], el: [], y: [], L: [], base: [], c: {},
  };
}
/** Saját irány (4) és stílus (3) a középpont (hiányában 0,5) körül, 7 jelben. */
export function own7(us: UsState, rid: Rid, mid?: readonly number[]): string { const r = rngFor(us, 'fic:pos', rid); let s = ''; for (let i = 0; i < 7; i++) s += signOf(clamp01(r.n(mid?.[i] ?? 0.5, POS_SD))); return s; }
/** Cég hozzáadása a nyitó képlettel; a sáv a legnagyobb (egyenlőségnél az első) tulajdonosé. */
export function putFirm(S: FicState, n: string, s: Sector, o: Firm['o'], staff: number, band: number, loc: number): Fid {
  const b = 'b' + S.nb++; S.b[b] = { n, s, o, e: staff, ...openingFirm(s, staff, band), m: 0, since: S.an, loc, org: 'c' }; touchIds(S.b); return b;
}
/** A tisztségekből és cégekből következő nyitó ismertség és pályaállomás; a sajtó cége. */
export function standing(S: FicState): void {
  const set = (i: Rid, kn: number, x: string): void => { const r = S.r[i]; if (!r) return; r.kn = Math.max(r.kn, kn); if (r.car.length < 6) r.car.push([S.an, 'K', x]); };
  for (const o of OFFICES) if (S.of[o].h) set(S.of[o].h, o === 'FM' ? KN.mayor : KN.seat, o);
  let top = -1; for (const b of Object.keys(S.b)) { const f = S.b[b]; for (const [i] of f.o) if (i !== 'x') set(i, KN.owner, b); if (f.s === 4 && f.loc < 0 && f.e > top) { top = f.e; S.m.f = b; } }
}
/** A horgonynap (a szereposztás nyitó helyzetének napja) az eltolással. */
export const anchorOf = (C: CastFile, shift: number): number => { const a = ymd(parseDay(C.town.anchor)); return dayOf(a.y + shift, a.m, a.d); };
/** A szereposztás egy tagjának születésnapja: a születési év az eltolással, a nap a lakó azonosítójához kötött sorsolás. */
const bornOf = (us: UsState, y: number, shift: number, rid: Rid): number => dayOf(y + shift, 1, 1) + rngFor(us, 'fic:birth', rid).int(0, 364);
/**
 * A nyitó helyzet egy szereposztásból. Az állapotot az `us.x.fiction` alá is beírja. Sorsolás csak a születésnaphoz, a leírás nélküli vonásokhoz, a saját irányhoz és a saját lakáshoz kell.
 * A horgonynapnál korábbi `d0` esetén (D 7.4) a helyzet a kezdőnapé: a később születők hiányoznak (`arrive` hozza őket a születésük hónapjában), az akkor kiskorúnak nincs munkája, cége, párja, tisztségre csak a 25 éves kor jogosít.
 */
export function opening(us: UsState, C: CastFile, at: At, o: OpenOpts = {}): Opened {
  const shift = o.shift ?? 0, set = anchorOf(C, shift), an = Math.min(set, o.d0 ?? set), early = an < set, S = frame(C.id, C.v, an, o.d0 ?? an, shift, at, C.town.pop, r4(C.town.off + rngFor(us, 'fic:lean', C.id).n(0, OFF_SD)), C.school.map((s) => s[1]));
  const id: Record<string, Rid> = {}, fid: Record<string, Fid> = {}, hid: Record<string, Hid> = {};
  for (const r of C.res) id[r[0]] = 'n' + S.nr++; for (const a of C.anc) id[a[0]] = 'n' + S.nr++;
  for (const f of C.fam) hid[f[0]] = 'h' + S.nh++; C.firm.forEach((f, i) => { fid[f[0]] = 'b' + (i + 1); });
  const up = new Map<string, readonly string[]>(); for (const r of C.res) up.set(r[0], r[11]); for (const a of C.anc) up.set(a[0], a[2] ?? []);
  const band = new Map(C.res.map((r) => [r[0], r[6]])), mate = new Map<string, string>(); for (const [a, b] of C.pair) { mate.set(a, b); mate.set(b, a); }
  for (const [k, n, sx, y, f, g, w, edu, q, place, job, pa] of C.res) {
    const rid = id[k], b = bornOf(us, y, shift, rid); if (b > an) { if (hid[f] === undefined) S.nh++; continue; } const kid = ageOf({ b }, an) < ADULT, gp = [...new Set(pa.flatMap((p) => up.get(p) ?? []))].map((p) => id[p]);
    const r: Res = { n, sx, b, g, o: kid ? '' : own7(us, rid, o.mid), fam: hid[f] ?? 'h' + S.nh++, loc: place === '' ? -1 : at.loc(place), q, st: kid ? 's' : job === 'r' && !(early && ageOf({ b }, an) < EARLY.retire) ? 'r' : 'a', edu: early && kid ? 0 : edu, w: kid ? 0 : BAND_WEALTH[w], kn: kid ? 0 : KN.all, tr: TRUST, car: [], org: 'c' };
    if (pa.length) r.pa = pa.map((p) => id[p]); if (gp.length) r.gp = gp; if (job === 's0' || job === 's1') r.sc = job === 's1' ? 1 : 0;
    if (r.st === 'a' && job !== '') { if (job[0] === 's') throw new Error('nagykorú tanuló a szereposztásban: ' + k); r.j = job === 'r' ? 'x3' : fid[job] ?? job; }
    const m = mate.get(k), key = m !== undefined && Number(id[m].slice(1)) < Number(rid.slice(1)) ? id[m] : rid; if (!kid && r.loc < 0 && rngFor(us, 'fic:own', key).f() < C.town.quarters[q][3] * OWN_BAND[w]) r.own = 1;
    S.r[rid] = r; touchIds(S.r);
  }
  // leírás nélküli szereplő: a gyermekek képletével, a szülők után (a szülőknek ekkor már van jelsoruk)
  for (const r of C.res) if (!r[5] && S.r[id[r[0]]]) S.r[id[r[0]]].g = childSigns(rngFor(us, 'fic:child', id[r[0]]), r[11].map((p) => S.r[id[p]]?.g ?? ''));
  const old = (i: Rid, n: number): boolean => S.r[i] !== undefined && ageOf(S.r[i], an) >= n;
  for (const [a, b, k] of C.pair) { if (early && !(old(id[a], PARTNER_AGE) && old(id[b], PARTNER_AGE))) continue; S.r[id[a]].pr = id[b]; S.r[id[a]].pk = k; S.r[id[b]].pr = id[a]; S.r[id[b]].pk = k; stepParents(S, id[a], id[b]); }
  for (const [k, n, s, ow, e, place] of C.firm) {
    const main = ow.reduce((x, y) => (y[1] > x[1] ? y : x)), b = putFirm(S, n, sectorOf(s), early ? grown(ow.map(([x, p]): [Rid | 'x', number] => [x !== 'x' && old(id[x], ADULT) ? id[x] : 'x', p / 100])) : ow.map(([x, p]): [Rid | 'x', number] => [x === 'x' ? 'x' : id[x], r4(p / 100)]), e, main[0] === 'x' ? OUT_BAND : band.get(main[0])!, place ? at.loc(place) : -1);
    if (b !== fid[k]) throw new Error('cégsorszám: ' + k);
  }
  for (const k of Object.keys(C.office)) if (!early || old(id[C.office[k]], EARLY.office)) S.of[k].h = id[C.office[k]];
  // rangsorolt család: legalább két szereplő, cég vagy tisztség; a többi a szabály szerint kerülhet be később
  for (const [k, n] of C.fam) {
    const own = C.res.filter((r) => r[4] === k).map((r) => id[r[0]]), has = (i: Rid): boolean => own.includes(i);
    if (own.length > 1 || Object.values(S.b).some((f) => f.o.some(([i]) => has(i))) || OFFICES.some((x) => has(S.of[x].h))) S.h[hid[k]] = { n, inf: 0, pt: [0, 0, 0, 0, 0], pk: 0, since: an };
  }
  // kapcsolatok: család az alapértékkel, majd a fájl sorai
  const put = (a: Rid, b: Rid, v: number, kd: string): void => { const x = S.r[a], y = S.r[b], both = ageOf(x, an) >= ADULT && ageOf(y, an) >= ADULT; setTie(S, a, b, v, kd, both ? Math.max(adultDay(x), adultDay(y)) : undefined); };
  const R = Object.keys(S.r); R.forEach((a, i) => { for (const b of R.slice(i + 1)) {
    const x = S.r[a], y = S.r[b], v = x.pr === b ? KIN_TIE.pair : x.pa?.includes(b) || y.pa?.includes(a) ? KIN_TIE.parent : x.pa?.some((p) => y.pa?.includes(p)) ? KIN_TIE.sib : x.gp?.includes(b) || y.gp?.includes(a) ? KIN_TIE.grand : 0;
    const kd = (x.pr === b ? 'p' : '') + (Object.values(S.b).some((f) => f.o.some((s) => s[0] === a) && f.o.some((s) => s[0] === b)) ? 'c' : ''); if (v || kd) put(a, b, v, kd);
  } });
  for (const [a, b, v] of C.tie) { const x = id[a], y = id[b]; if (early && !tieable(S, x, y, v, an)) continue; const kids = ageOf(S.r[x], an) < ADULT && ageOf(S.r[y], an) < ADULT; put(x, y, v / 100, tieKinds(S, x, y) || (kids ? 's' : '')); }
  standing(S); (us.x ??= {}).fiction = S;
  return { us, S, id, fid, hid, empty: OFFICES.filter((x) => !S.of[x].h) };
}

/** Hányadok azonos tulajdonosonként összevonva. */
function grown(o: [Rid | 'x', number][]): Firm['o'] { const m = new Map<Rid | 'x', number>(); for (const [i, q] of o) m.set(i, (m.get(i) ?? 0) + q); return [...m].map(([i, q]): [Rid | 'x', number] => [i, r4(q)]); }
/** Felvehető-e a fájl egy kapcsolati sora a horgonynapnál korábbi napon: két nagykorú, vagy két kiskorú nem negatív kapcsolata. */
function tieable(S: FicState, a: Rid, b: Rid, v: number, day: number): boolean { const x = S.r[a], y = S.r[b]; if (!x || !y) return false; const p = ageOf(x, day) >= ADULT, q = ageOf(y, day) >= ADULT; return p === q ? p || v >= 0 : kin(S, a, b) && v >= 0; }
/**
 * A horgonynapnál korábbi kezdésnél a szereposztásnak az utóbbi hónapban (`from` után, `day` napig) született tagjai: a nyitó családi helyzet részei (D 7.4), hacsak addigra minden szülőjük meghalt vagy kikerült a névsorból.
 * A szülő nélkül felsoroltak a lakosság névtelen részéből érkeznek. Visszaadja az új lakókat; ha a névsor tele van, a tag névtelen marad.
 */
export function arrive(us: UsState, S: FicState, from: number, day: number): Rid[] {
  const C = castOf(S.id); if (S.an >= anchorOf(C, S.o.shift) || from >= anchorOf(C, S.o.shift)) return []; const o: Rid[] = [], id = new Map<string, Rid>(); C.res.forEach((r, i) => id.set(r[0], 'n' + (i + 1))); C.anc.forEach((a, i) => id.set(a[0], 'n' + (C.res.length + i + 1)));
  const up = new Map<string, readonly string[]>([...C.res.map((r): [string, readonly string[]] => [r[0], r[11]]), ...C.anc.map((a): [string, readonly string[]] => [a[0], a[2] ?? []])]), H = new Map(C.fam.map((f, i) => [f[0], 'h' + (i + 1)]));
  for (const r of C.res) {
    const rid = id.get(r[0])!, b = bornOf(us, r[3], S.o.shift, rid); if (!(b > from && b <= day) || S.r[rid]) continue; const pa = r[11].map((p) => id.get(p)!), P = pa.filter((p) => S.r[p]); if ((C.res.some((x) => r[11].includes(x[0])) && !P.length) || Object.keys(S.r).length >= FCAPS.res) continue;
    const at = P.map((p) => S.r[p]).find((p) => p.loc < 0) ?? S.r[P[0]], gp = [...new Set(r[11].flatMap((p) => up.get(p) ?? []))].map((p) => id.get(p)!);
    const x: Res = { n: r[1], sx: r[2], b, g: r[5] || childSigns(rngFor(us, 'fic:child', rid), pa.map((p) => S.r[p]?.g ?? '')), o: '', fam: H.get(r[4]) ?? at?.fam ?? 'h' + S.nh++, loc: at?.loc ?? -1, q: at?.q ?? r[8], st: 's', edu: 0, w: 0, kn: 0, tr: TRUST, car: [], org: 'c' };
    if (pa.length) x.pa = pa; if (gp.length) x.gp = gp; S.r[rid] = x; touchIds(S.r); o.push(rid); for (const p of P) { setTie(S, p, rid, KIN_TIE.parent); const m = S.r[p].pr; if (m !== undefined && !pa.includes(m)) (x.sp ??= []).push(m); }
    for (const i of Object.keys(S.r)) if (i !== rid && S.r[i].pa?.some((p) => pa.includes(p))) setTie(S, i, rid, KIN_TIE.sib);
  }
  return o;
}

// ================================================================ B) megye, helyettes sorok, városok az adatcsomag olvasóiból
/** A helyettes település mérete, a „nagyváros” sora (legalább 100 000 lakos: az első szint), a befogadó megye legkisebb népessége és a település legnagyobb aránya (modellfeltevés). */
const PX_POP = 12000, HOST_MIN = 40000, SHARE_MAX = 0.2;
/** Alkalmas-e a megye: `null` = igen, különben magyar szöveg. */
export const hostBad = (pop: number, town: number): string | null => (pop < HOST_MIN ? `A megye népessége ${HOST_MIN} főnél kisebb.` : town / pop > SHARE_MAX ? `A település a megye ${SHARE_MAX * 100}%-ánál nagyobb lenne.` : null);
const maxBy = (a: Iterable<number>, f: (i: number) => number): number => { let m = -Infinity, at = -1; for (const i of a) { const v = f(i); if (v > m) { m = v; at = i; } } return at; };
/** Egy nagyváros sora a neve szerint (több azonos névnél a legnépesebb). */
export function cityIdx(name: string): number { const n = placeNames(), p = placeCol('p25'), at = maxBy(n.keys(), (i) => (n[i] === name ? p[i] : -Infinity)); if (at < 0) throw new Error('nincs ilyen város a csomagban: ' + name); return at; }
/** A FIPS-kódú megye helye. A `*` lakóhely: a tagállamnak a megyéhez legközelebbi, legalább 100 000 lakosú városa. */
export function hostAt(fips: string, top: [PartyId, PartyId] = ['USA-0', 'USA-1']): At {
  const c = ctyIdx(fips); if (c < 0) throw new Error('ismeretlen megye: ' + fips); const C = countyCols(), P = placeCol('p25'), pc = placeCol('cty'), ps = placeCol('st'), F = faceCols(), big = placeTierCount(1);
  const range = function* (a: number, b: number): Generator<number> { for (let i = a; i < b; i++) yield i; };
  const pl = maxBy(range(big, placeCount()), (i) => (pc[i] === c ? -Math.abs(P[i] - PX_POP) : -Infinity)), sc = schoolCol('cty'), enr = schoolCol('enr'), sd = maxBy(range(0, schoolCount()), (i) => (sc[i] === c ? enr[i] : -Infinity));
  return {
    host: c, pop: C.pop25[c], px: { pl, sd, face: maxBy(facesOf('cty', c), (i) => F.pop20[i]) }, top,
    loc: (n) => { if (n !== '*') return cityIdx(n); const xy = placeXY(); return maxBy(range(0, big), (i) => (ps[i] === C.st[c] && !placeIsOverlay(i) ? -((xy.x[i] - C.x[c]) ** 2 + (xy.y[i] - C.y[c]) ** 2) : -Infinity)); },
  };
}
