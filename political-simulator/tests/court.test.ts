/**
 * A hatalmi kör modellje (src/polity/court.ts): tömbök, a vezetés szorítása, palotaforradalom, utódlás, reformfolyamat és visszafordítása, uralkodó által kinevezett kormány.
 * A mechanizmustesztek egy országot külön léptetnek (a hatalmi kör havi lépése, a többi folyamat nélkül), sok véletlenmaggal; a tartalmi szabályokat teljes világfutás ellenőrzi.
 * Egyik teszt sem ír elő kimenetet: azt ellenőrzik, hogy az esélyek az állapottal a várt irányban változnak, és hogy minden eseménynek van oka és következménye.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import { tick } from '../src/game/tick.ts';
import { rngOf } from '../src/game/context.ts';
import { seedState } from '../src/core/rng.ts';
import { ROW } from '../src/world/data.ts';
import { I, classify, scores } from '../src/polity/dims.ts';
import { crisisOf, govOf, isElected, openUp } from '../src/polity/regime.ts';
import { COURT_KINDS, courtOf, courtStats, militaryCoup, rulerOf, seatOf, stepCourt } from '../src/polity/court.ts';
import { courtView } from '../src/polity/view.ts';
import { knownRealNames } from '../src/people/realnames.ts';
import type { Bloc, Country, Court, Pol, PolityEvent, World } from '../src/world/types.ts';

/** megfigyelő világ az első havi lépés után: a hatalmi körök ekkorra létrejöttek */
const game = (seed: string, days = 35): World => { const w = newGame({ seed, mode: 'observer', country: 'DEU' }); for (let i = 0; i < days; i++) tick(w); return w; };
const run = (w: World, years: number): void => { const end = w.day + Math.round(years * 365.25); while (w.day < end) tick(w); };
const others = (w: World): Country[] => Object.values(w.countries).filter((c) => c.id !== w.focus);
const kinds = (c: Country): string[] => c.pol!.log.map((e) => e.k);
const FORCED = ['palace', 'coup', 'revolt', 'pact', 'opening', 'plot'];

/**
 * Egy ország hatalmi körének elkülönített léptetése `months` hónapon át, adott véletlenmaggal. `prep` állítja be a kiinduló helyzetet, `hold` havonta rögzíti a környezetet
 * (közhangulat, stabilitás, a vizsgált tömb hűsége). A mozgósítás a motor havi ütemében csillapodik. A világ többi része nem lép; a hívás után az ország eredeti állapota visszaáll.
 */
function trial<T>(w: World, id: string, seed: string, months: number, prep: (c: Country, rc: Court) => void, hold: ((c: Country, rc: Court, m: number) => boolean | void) | undefined, read: (c: Country, rc: Court) => T): T {
  const keep = structuredClone(w.countries[id]), day = w.day, rng = structuredClone(w.rng), nn = w.nation.news.length, nu = w.nation.used.length;
  w.rng.court = seedState('próba/' + seed); const c = w.countries[id], P = c.pol!; prep(c, P.rc!);
  for (let m = 0; m < months; m++) { w.day += 30; if (hold?.(c, P.rc!, m) === false) break; P.mob *= 0.93; stepCourt(w, c, govOf(w, c), crisisOf(c)); if (P.tr && w.day > P.tr.until) delete P.tr; }
  const out = read(c, P.rc!); w.countries[id] = keep; w.day = day; w.rng = rng; w.nation.news.length = nn; w.nation.used.length = Math.min(w.nation.used.length, nu); return out;
}
const SEEDS = Array.from({ length: 24 }, (_, i) => 's' + i);
const calm = (c: Country): void => { c.satisfaction = 62; c.stability = 0.8; c.eco.growth = 0.04; c.eco.unemp = 0.05; c.eco.infl = 0.03; c.pol!.mob = 0; };
const loyal = (rc: Court): void => { for (const b of rc.b) { b.loy = 0.85; b.m = 0.12; b.res = 0; } rc.g = 0.7; };

test('kezdőállapot: a nem demokratikus országokban 3–5 hatalmi tömb van, a súlyok összege 1, a tömbök élén kitalált szereplő áll; a demokráciákban a modell nem fut', () => {
  const w = game('udvar-a'); let n = 0; const known = knownRealNames();
  for (const c of others(w)) { const P = c.pol!, rc = P.rc, live = P.regime >= 2 || !!P.junta || !!P.unel || !(c.inst.lower.elected && c.inst.electoral.kind !== 'none' && c.inst.system !== 'oneparty');
    if (!live) { assert.equal(rc, undefined, `${c.id}: demokráciában nincs hatalmi kör`); continue; }
    assert.ok(rc, `${c.id}: hiányzik a hatalmi kör`); n++;
    assert.ok(rc.b.length >= 3 && rc.b.length <= 5, `${c.id}: ${rc.b.length} tömb`); assert.ok(Math.abs(rc.b.reduce((s, b) => s + b.w, 0) - 1) < 0.01, `${c.id}: a súlyok összege`);
    assert.equal(new Set(rc.b.map((b) => b.k)).size, rc.b.length, `${c.id}: ismétlődő tömb`);
    for (const b of rc.b) { const a: Pol | undefined = c.elite!.p[b.head]; assert.ok(a && !a.q && a.t?.length === 7 && a.role === 'B' && a.party === null, `${c.id}/${b.k}: a tömb vezetője nem kitalált szereplő`); assert.ok(!known.has(a.name), `${c.id}: tömbvezető valós néven: ${a.name}`);
      assert.ok(b.w >= 0.04 && b.loy >= 0.03 && b.loy <= 0.97 && b.st >= 0.02 && b.st <= 0.98); }
    for (const v of [rc.g, rc.per, rc.course, rc.soc]) assert.ok(v >= 0.02 && v <= 0.98, `${c.id}: érték a tartományon kívül`); assert.equal(rc.gd.length, 6);
    assert.equal(rc.seat, seatOf(c)); if (rc.r) assert.equal(c.elite!.p[rc.r].name, rulerOf(c), `${c.id}: a hatalom birtokosa`); }
  assert.ok(n >= 80, `országok hatalmi körrel: ${n}`);
  // a szerkezet a rendszer jellegét követi: uralkodóház a kormányzó monarchiában, pártapparátus az állampárti rendszerben, vallási vezetés a teokráciában
  const has = (id: string, k: string): boolean => w.countries[id].pol!.rc!.b.some((b) => b.k === k);
  assert.ok(has('SAU', 'dyn') && has('MAR', 'dyn') && has('CHN', 'party') && has('VNM', 'party') && has('IRN', 'clergy') && has('RUS', 'sec') && has('EGY', 'army'));
  // ki a hatalom birtokosa: ahol külön államfő kormányoz, ott ő; a kormányzó uralkodót az adat nem mindenütt nevezi meg
  assert.equal(seatOf(w.countries.CHN), 'H'); assert.equal(seatOf(w.countries.RUS), 'H'); assert.equal(seatOf(w.countries.MAR), 'H'); assert.equal(seatOf(w.countries.DEU), 'G');
  assert.equal(rulerOf(w.countries.RUS), w.countries.RUS.head); assert.equal(rulerOf(w.countries.SAU), w.countries.SAU.leader);
  // a kezdőnapon még nincs hatalmi kör (az első havi lépés hozza létre), ezért a kezdőnapi szereplők köre változatlan
  const w0 = newGame({ seed: 'udvar-a', mode: 'observer', country: 'DEU' }); assert.ok(others(w0).every((c) => !c.pol!.rc));
});

test('ismételhetőség és változatosság: azonos mag azonos hatalmi kört ad, más mag más súlyokat, hűséget és irányt', () => {
  const a = game('udvar-b'), b = game('udvar-b'), c = game('udvar-c'), snap = (w: World): string => JSON.stringify(others(w).map((x) => [x.id, x.pol!.rc]));
  assert.equal(snap(a), snap(b)); run(a, 2); run(b, 2); assert.equal(snap(a), snap(b), 'két év után is azonos');
  const a0 = game('udvar-b'); let diff = 0, n = 0;
  /* csak azonos jellegű rendszerek vethetők össze: ha az egyik világban az első hónapban katonai hatalomátvétel történt (a jelleg megváltozott), a tömbszerkezet is más */
  for (const x of others(a0)) { const p = x.pol!.rc, q = c.countries[x.id].pol!.rc; if (!p || !q || p.sig !== q.sig || p.seat !== q.seat) continue; n++; assert.deepEqual(p.b.map((y) => y.k), q.b.map((y) => y.k), `${x.id}: a tömbszerkezet a rendszer jellegéből következik, nem a magból`);
    if (p.b.some((y, i) => Math.abs(y.w - q.b[i].w) > 0.01 || Math.abs(y.loy - q.b[i].loy) > 0.02 || Math.abs(y.st - q.b[i].st) > 0.02)) diff++; }
  assert.ok(n >= 76 && diff / n > 0.95, `más magnál eltérő hatalmi kör: ${diff}/${n}`);
});

test('hű tömbök és jó gazdaság mellett a rendszer és a vezetés húsz évig többnyire megmarad', () => {
  const w = game('udvar-d'); let forced = 0, cls = 0, same = 0, n = 0;
  for (const id of ['KAZ', 'EGY', 'VNM']) for (const s of SEEDS) { n++;
    const r = trial(w, id, s, 240, (c, rc) => { calm(c); loyal(rc); rc.per = 0.9; // fiatal, kitalált vezető személyhez kötött hatalommal: az idő múlása önmagában ritkán hoz váltást
      const a = rc.r ? c.elite!.p[rc.r] : undefined; if (a) { delete a.q; if (rc.seat === 'H') delete c.headQ; else delete c.leaderQ; a.t = [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5]; a.born = 1985; rc.since = w.day; } },
    (c, rc) => { calm(c); for (const b of rc.b) b.loy = Math.max(b.loy, 0.8); },
    (c, rc) => ({ k: kinds(c), cl: classify(c.pol!.i, !!c.pol!.unel), who: rulerOf(c), s: rc.s }));
    const c0 = w.countries[id]; if (r.k.some((k) => FORCED.includes(k))) forced++; if (r.cl === classify(c0.pol!.i, !!c0.pol!.unel)) cls++; if (r.who === rulerOf(c0)) same++; }
  assert.ok(forced <= 0.1 * n, `erőszakos vagy kikényszerített fordulat: ${forced}/${n}`); assert.ok(cls >= 0.75 * n, `változatlan besorolás: ${cls}/${n}`); assert.ok(same > 0.5 * n, `ugyanaz a vezető húsz év után: ${same}/${n}`);
});

test('nagy súlyú, hűtlen tömb és gyenge szorítás mellett gyakori a palotaforradalom – a hű tömbök mellett ritka', () => {
  const w = game('udvar-d');
  const count = (weak: boolean): number => { let hit = 0; for (const id of ['KAZ', 'EGY', 'UZB']) for (const s of SEEDS) {
    const k = trial(w, id, s, 120, (c, rc) => { if (weak) { c.satisfaction = 24; c.stability = 0.42; const b = rc.b.find((q) => q.k === 'sec')!; b.w = 0.4; for (const q of rc.b) if (q !== b) q.w *= 0.6 / (1 - b.w); b.loy = 0.2; rc.g = 0.25; } else { calm(c); loyal(rc); } },
      (c, rc, m) => { if (kinds(c).some((x) => x === 'palace' || x === 'coup')) return false; if (weak) { c.satisfaction = 24; c.stability = 0.42; const b = rc.b.find((q) => q.k === 'sec'); if (b) { b.loy = Math.min(b.loy, 0.25); b.m = -0.3; } } else { calm(c); for (const b of rc.b) b.loy = Math.max(b.loy, 0.8); } void m; },
      (c) => kinds(c));
    if (k.includes('palace') || k.includes('coup')) hit++; } return hit; };
  const n = 3 * SEEDS.length, weak = count(true), firm = count(false);
  assert.ok(weak >= 0.6 * n, `hűtlen tömb, gyenge szorítás: hatalomváltás tíz éven belül ${weak}/${n}`); assert.ok(firm <= 0.05 * n, `hű tömbök: ${firm}/${n}`);
  // a palotaforradalom után a tömb vezetője áll a vezetés élén (kitalált szereplő), a rendszer megmarad, az esemény okai számokkal szerepelnek
  const ev = trial(w, 'KAZ', 'egy', 240, (c, rc) => { c.satisfaction = 24; c.stability = 0.42; const b = rc.b.find((q) => q.k === 'sec')!; b.loy = 0.15; b.w = 0.4; rc.g = 0.2; }, (c, rc) => { if (kinds(c).includes('palace')) return false; c.satisfaction = 24; const b = rc.b.find((q) => q.k === 'sec'); if (b) { b.loy = Math.min(b.loy, 0.2); b.m = -0.3; } },
    (c, rc) => ({ e: c.pol!.log.find((x) => x.k === 'palace'), who: rc.r ? c.elite!.p[rc.r] : undefined, name: rulerOf(c), junta: c.pol!.junta }));
  if (ev.e) { assert.match(ev.e.t, /a biztonsági szolgálatok köre vette át az irányítást/); assert.ok(ev.e.why.some((x) => /szorítása gyenge \(\d+\/100\)/.test(x)) && ev.e.why.some((x) => /hűsége \d+\/100, súlya \d+%/.test(x)));
    assert.ok(ev.who && !ev.who.q && ev.who.name === ev.name, 'az új vezető kitalált szereplő'); assert.ok(ev.e.fx.some((x) => x.includes(`${ev.name} (kitalált szereplő)`))); assert.equal(ev.junta, undefined, 'a palotaforradalom nem katonai hatalomátvétel'); }
});

test('személyhez kötött hatalomnál az utódlás sokkal gyakrabban torkollik válságba, mint intézményesített rendszerben; a válság hónapokig tart, és többféleképpen érhet véget', () => {
  const w = game('udvar-d'), ends: Record<string, number> = {}; let months = 0, done = 0;
  const first = (per: number): number => { let crisis = 0, n = 0; for (const id of ['KAZ', 'EGY', 'VNM']) for (const s of SEEDS) {
    const r = trial(w, id, s, 600, (c, rc) => { calm(c); c.satisfaction = 50; rc.per = per; rc.since = w.day - 25 * 365; },
      (c, rc) => { const k = kinds(c); if (k.some((x) => ['succ', 'thaw', 'purge'].includes(x)) || (k.includes('crisis') && !rc.cr)) return false; c.satisfaction = 50; c.stability = 0.7; if (!rc.cr && !k.includes('crisis')) rc.per = per; },
      (c, rc) => ({ k: kinds(c), s: rc.s, log: c.pol!.log }));
    const i = r.k.findIndex((x) => ['succ', 'thaw', 'purge', 'crisis'].includes(x)); if (i < 0) continue; n++;
    if (r.k[i] === 'crisis') { crisis++; const end = r.log.slice(i + 1).find((e) => /utódlási válság/.test(e.why[0] ?? '')); if (end) { done++; months += +(end.why[0].match(/^(\d+) hónapig/)?.[1] ?? 0); } for (const key of ['cr:hard', 'cr:coll', 'cr:ref', 'cr:break']) if (r.s[key]) ends[key] = (ends[key] ?? 0) + 1; } }
    assert.ok(n >= 60, `vezetőváltások: ${n}`); return crisis / n; };
  const pers = first(0.9), inst = first(0.15);
  assert.ok(pers > 0.5 && inst < 0.25 && pers > inst + 0.35, `utódlási válság aránya: személyhez kötött ${pers.toFixed(2)}, intézményesített ${inst.toFixed(2)}`);
  assert.ok(done >= 20 && months / done >= 2 && months / done <= 14, `a válság átlagos hossza: ${(months / Math.max(1, done)).toFixed(1)} hónap (${done} lezárt válság)`);
  assert.ok(Object.keys(ends).length >= 3, `a válság kimenetei: ${JSON.stringify(ends)}`);
});

test('uralkodó által kinevezett kormány: a választás a kamarát változtatja meg, a kormányt nem; ellenzéki áttörés nem naplózódik, az ellenzéki többség nyomást jelent', () => {
  for (const seed of ['udvar-e', 'udvar-f']) { const w = game(seed);
    for (const id of ['JOR', 'MAR']) { const c = w.countries[id], P = c.pol!; assert.equal(P.unel, 1, `${id}: a kormányt nem a parlament adja`);
      // az ellenzék fölénybe kerül, és választás jön
      const gov = c.parties.filter((p) => p.inGov).map((p) => p.id).sort(), leader = c.leader, ruler = rulerOf(c), govNo = c.govNo; let s = 0;
      for (const p of c.parties) { p.support = p.inGov ? 0.05 : 0.5; s += p.support; } for (const p of c.parties) { p.support /= s; if (c.base) c.base[p.id] = p.support; }
      (P.last ??= {}).succ = w.day; // a próba hetei alatt az idő múlása ne hozzon vezetőváltást: itt csak a választás hatását nézzük
      P.mob = 0; // egy éppen futó tiltakozási hullám (külön mechanizmus, külön teszt) ne keveredjen a választás hatásával: a mozgósítás innen csak a választás miatt nőhet
      c.nextElection = w.day + 2; const last = c.lastElection; for (let i = 0; i < 45 && c.lastElection === last; i++) tick(w);
      assert.ok(c.lastElection > last, `${id}: megvolt a választás`); assert.ok(P.unel, `${id}: a választás nem változtat a berendezkedésen`);
      assert.deepEqual(c.parties.filter((p) => p.inGov).map((p) => p.id).sort(), gov, `${id}: a kormányoldal ugyanaz maradt`); // a kormányfő személye csak kinevezéssel változhat (az ellenzéki többség nyomására a vezetés kormányt alakíthat át) – a választás önmagában nem cseréli le
      if (c.leader !== leader) assert.ok(kinds(c).includes('reshuffle'), `${id}: a kormányfő nem a választáson cserélődik`); else assert.equal(c.govNo, govNo); assert.equal(rulerOf(c), ruler);
      assert.ok(!kinds(c).includes('breakthrough') && !kinds(c).includes('disputed'), `${id}: ellenzéki áttörés vagy vitatott választás nem naplózódhat`);
      let opp = 0, tot = 0; for (const p of c.parties) { tot += p.seats; if (!p.inGov) opp += p.seats; } assert.ok(opp / tot > 0.5, `${id}: az ellenzék többségbe került a kamarában (${opp}/${tot})`);
      const e = c.pol!.log.find((x) => x.k === 'chamber'); assert.ok(e && e.why.length >= 2 && e.fx.length >= 2, `${id}: az ellenzéki többség eseménye okokkal`); assert.ok((P.rc!.ch ?? 0) > 0.5); } }
  // hosszabb futásban: amíg a kormányt nem a parlament adja, egyetlen választás sem cserél kormányt, és a kormányfő cseréje mindig kinevezés (kormányátalakítás)
  const w = game('udvar-g'), ids = others(w).filter((c) => c.pol!.unel && c.inst.lower.elected && c.inst.electoral.kind !== 'none').map((c) => c.id); assert.ok(ids.length >= 2);
  const st = new Map(ids.map((id) => [id, { gov: w.countries[id].parties.filter((p) => p.inGov).map((p) => p.id).sort().join(), el: w.countries[id].lastElection, n: 0 }]));
  const end = w.day + Math.round(12 * 365.25); let reshuffles = 0;
  while (w.day < end) { tick(w); for (const id of ids) { const c = w.countries[id], x = st.get(id)!; if (!c.pol!.unel || c.pol!.junta) { st.delete(id); ids.splice(ids.indexOf(id), 1); break; }
    if (c.lastElection !== x.el) { x.el = c.lastElection; x.n++; assert.equal(c.parties.filter((p) => p.inGov).map((p) => p.id).sort().join(), x.gov, `${id}: a választás kormányt cserélt`); }
    assert.ok(!kinds(c).includes('breakthrough'), `${id}: ellenzéki áttörés uralkodói kormányzás alatt`); } }
  for (const c of others(w)) reshuffles += c.pol!.rc?.s.reshuffle ?? 0;
  assert.ok([...st.values()].some((x) => x.n >= 2), 'legalább egy országban több választás is volt a kinevezett kormány alatt'); assert.ok(reshuffles >= 1, `kormányátalakítás mint biztonsági szelep: ${reshuffles}`);
});

test('a kormányátalakítás biztonsági szelep, amely az ismétléssel elkopik', () => {
  const w = game('udvar-d');
  // tartós nyomás (rossz közhangulat, a küszöb alatti mozgósítás) mellett a vezetés előbb-utóbb kormányt alakít át; `pm` a korábbi átalakítások (lassan halványuló) száma
  const relief = (pm: number): { n: number; sat: number; mob: number } => { let n = 0, sat = 0, mob = 0;
    for (const s of SEEDS.slice(0, 16)) { const r = trial(w, 'MAR', 'kopás' + s, 400, (c, rc) => { c.satisfaction = 30; c.pol!.mob = 0.25; rc.pm = pm; loyal(rc); (c.pol!.last ??= {}).succ = w.day + 20000; },
      (c, rc) => { if (kinds(c).includes('reshuffle') && (rc.s.reshuffle ?? 0) > 0) return false; c.pol!.mob = 0.25 / 0.93; c.satisfaction = 30; rc.pm = pm; for (const b of rc.b) b.loy = Math.max(b.loy, 0.8); },
      (c, rc) => ({ e: c.pol!.log.find((x) => x.k === 'reshuffle' && x.why.some((y) => /válságmutató \d+\/100/.test(y))), hit: (rc.s.reshuffle ?? 0) > 0, sat: c.satisfaction - 30, mob: 0.25 / 0.93 - c.pol!.mob }));
      if (r.hit) { n++; sat += r.sat; mob += r.mob; assert.ok(r.e && r.e.fx.length >= 2, 'a nyomás alatti kormányátalakítás okai számokkal'); } }
    return { n, sat: sat / Math.max(1, n), mob: mob / Math.max(1, n) }; };
  const a = relief(0), b = relief(3);
  assert.ok(a.n >= 14, `nyomás alatt a vezetés kormányt alakít át: ${a.n}/16`); assert.ok(b.n >= 8, `sokadszorra is megteheti: ${b.n}/16`);
  assert.ok(a.sat > 2.5 && b.sat < a.sat / 2 && b.mob < a.mob / 2, `az első átalakítás enyhülése ${a.sat.toFixed(1)} pont, a sokadiké ${b.sat.toFixed(1)}`);
});

test('felülről indított reformfolyamat: a mutatók a besorolás változásáig javulhatnak; a keményvonalas tömbök visszafordíthatják', () => {
  // 1. szakasz: reformpárti irányvonal, szilárd vezetés – a teljes motor fut (a kormányoldal és az intézmények havi lépése is).
  // A reformfolyamat elindulása havi esély (kb. 2%), és a reformpárti irányvonal esemény nélkül is lassan tágítja a teret: ritkán a besorolás előbb változik meg, mint hogy a
  // folyamat elindulna. Ezért a próba legfeljebb három világot néz, és az elsőt vizsgálja tovább, amelyikben a folyamat elindult.
  const run = (seed: string) => { const w = game(seed), c = w.countries.EGY, P = c.pol!, rc = P.rc!; assert.ok(P.regime >= 4 && c.inst.lower.elected, 'zárt, de választásokat tartó rendszer');
    const i0 = [...P.i], dem0 = scores(P.i).dem, keep = (): void => { rc.course = 0.82; rc.rs = 0.82; for (const b of rc.b) { b.loy = Math.max(b.loy, 0.75); b.res = 0; } rc.g = Math.max(rc.g, 0.6); c.satisfaction = Math.max(c.satisfaction, 50); c.stability = Math.max(c.stability, 0.7); P.mob = Math.min(P.mob, 0.1);
      rc.since = Math.max(rc.since, w.day - 3 * 365); }; // szilárd vezetés: a hivatali idő rövid marad, így az idő múlásával járó vezetőváltás (külön mechanizmus, külön teszt) nem szakítja meg a vizsgált folyamatot
    let months = 0; while (months < 168 && P.regime >= 4 && !P.tr) { keep(); for (let d = 0; d < 30; d++) tick(w); months++; }
    return { c, P, i0, dem0, months }; };
  let R = run('udvar-h'); for (const seed of ['udvar-a', 'udvar-b']) if (!kinds(R.c).includes('reformc')) R = run(seed);
  const { c, P, i0, dem0, months } = R;
  assert.ok(kinds(c).includes('reformc'), 'a reformpárti irányvonalú, szilárd vezetés reformfolyamatot indít'); const e = P.log.find((x) => x.k === 'reformc')!; assert.ok(e.why.some((x) => /irányvonala reformpárti \(\d+\/100\)/.test(x)) && e.fx.length >= 2);
  assert.ok(P.regime <= 3 || P.tr?.k === 'opening', `a reformfolyamat ${months} hónap alatt besorolásváltásig vagy megnyitásig jutott (rezsim: ${P.regime})`);
  assert.ok(scores(P.i).dem > dem0 + 0.03 && P.i[I.press] > i0[I.press] + 0.04 && P.i[I.rights] > i0[I.rights] + 0.04 && P.i[I.opp] > i0[I.opp] + 0.04, `a demokráciaindex ${dem0.toFixed(2)} → ${scores(P.i).dem.toFixed(2)}`);
  const up = P.hist.find((h) => h[2] < h[1]); if (up) { const ev = P.log.find((x) => x.k === 'up' && x.d === up[0]); assert.ok(ev && ev.why.some((x) => /reformfolyamat|megnyitás|enyhülés/.test(x)), `a besorolásváltás oka a reformfolyamat: ${ev?.why.join('; ')}`); }
  // 2. szakasz (elkülönítve, több maggal): a keményvonalas tömbök hűsége megrendül – a reformot visszafordítják, a mutatók visszaesnek
  let rev = 0, fell = 0; const w2 = game('udvar-d');
  for (const s of SEEDS) { const r = trial(w2, 'EGY', s, 180, (cc, r2) => { calm(cc); cc.satisfaction = 50; r2.course = 0.8; r2.rs = 0.8; r2.g = 0.55; r2.ref = { d: w2.day - 900, i: cc.pol!.i.map((v) => v) }; for (const k of [I.press, I.rights, I.civil, I.opp]) cc.pol!.i[k] += 0.15; },
    (cc, r2) => { if (kinds(cc).some((k) => k === 'reverse' || k === 'palace' || k === 'coup')) return false; cc.satisfaction = 50; cc.stability = 0.7; r2.course = Math.max(r2.course, 0.7); for (const b of r2.b) if (b.st < 0.4) { b.loy = Math.min(b.loy, 0.25); b.m = -0.25; } },
    (cc, r2) => ({ k: kinds(cc), press: cc.pol!.i[I.press], ref: !!r2.ref, e: cc.pol!.log.find((x) => x.k === 'reverse') }));
    if (r.k.includes('reverse') || r.k.includes('palace') || r.k.includes('coup')) rev++; if (r.e) { assert.ok(r.e.why.some((x) => /keményvonalas tömbök hűsége \d+\/100/.test(x)) && r.e.fx.length >= 2); assert.ok(!r.ref); if (r.press < w2.countries.EGY.pol!.i[I.press] + 0.11) fell++; } }
  assert.ok(rev >= 0.7 * SEEDS.length, `hűtlen keményvonalas tömbök mellett a reform megbukik: ${rev}/${SEEDS.length}`); assert.ok(fell >= 1, 'a visszafordítás után a mutatók visszaesnek');
});

test('katonai hatalomátvétel és megnyitás: a vezetés személye a hatalmi körből következik, az államforma-váltásnál az uralkodó távozik', () => {
  const w = game('udvar-i'), r = rngOf(w, 'court');
  // katonai hatalomátvétel: a hadsereg köréből kikerülő kitalált vezető, okokkal; az elnök távozik
  const egy = w.countries.EGY, head = egy.head!, army = egy.pol!.rc!.b.find((b) => b.k === 'army')!, gen = egy.elite!.p[army.head].name; assert.ok(egy.headQ);
  militaryCoup(w, egy, r); assert.ok(egy.pol!.junta && egy.lever.coup === w.day); assert.equal(egy.leader, gen, 'a hadsereg tömbjének vezetője áll a kormány élén'); assert.equal(egy.leaderQ, undefined); assert.equal(egy.head, undefined, 'a megbuktatott elnök távozott');
  const ce = egy.pol!.log[egy.pol!.log.length - 1]; assert.equal(ce.k, 'coup'); assert.ok(ce.why.length >= 2 && ce.why.some((x) => /hadsereg hűsége/.test(x)) && ce.fx.length >= 2); assert.ok(!ce.t.includes(head) && ce.why.every((x) => !x.includes(head)), 'az esemény nem nevezi meg a távozó valós személyt');
  assert.equal(egy.pol!.rc!.seat, 'G'); assert.equal(egy.pol!.rc!.sig, 'junta'); assert.equal(rulerOf(egy), gen); assert.notEqual(egy.pol!.rc!.b.find((b) => b.k === 'army')!.head, egy.pol!.rc!.r, 'a tömb élére új vezető került');
  const x = egy.elite!.log.find((e) => e.k === 'exit'); assert.ok(!x || /távozott hivatalából \(szimulált esemény\)$/.test(x.t));
  // tüntetések által kikényszerített megnyitás kormányzó monarchiában: köztársaság lesz, az uralkodó távozik, ideiglenes (kitalált) vezető áll a kormány élén
  const sau = w.countries.SAU, king = sau.leader; assert.ok(sau.leaderQ); openUp(w, sau, r, 'revolt', ['próba: tartós tömegtüntetések']);
  assert.equal(sau.pol!.form, 'republic'); assert.notEqual(sau.leader, king); assert.equal(sau.leaderQ, undefined); assert.ok(sau.leaderActing); assert.equal(sau.pol!.rc!.s['x:revolt'], 1);
  for (const p of sau.parties) if (p.ideo && !/^(Kormányzó erők|Egyéb erők)/.test(p.name) && p.id !== 'EGYEB' && p.id !== 'NEMZ') assert.ok(p.leader && sau.elite!.p[p.leader]?.role === 'L', `${p.short}: a megnyitáskor alakult pártnak azonnal van elnöke`);
  // megegyezéses átmenet: a régi vezetés az alapító választásig marad; az uralkodó személye nem változik
  const mar = w.countries.MAR, mk = mar.head; openUp(w, mar, r, 'pact', ['próba: patthelyzet']); assert.equal(mar.head, mk); assert.equal(mar.pol!.form, 'monarchy'); assert.equal(mar.pol!.log[mar.pol!.log.length - 1].k, 'pact'); assert.match(mar.pol!.log[mar.pol!.log.length - 1].t, /Megegyezéses átmenet/);
  const kaz = w.countries.KAZ, kh = kaz.head; openUp(w, kaz, r, 'pact', ['próba']); assert.equal(kaz.head, kh, 'tárgyalásos megnyitásnál a vezetés az alapító választásig hivatalban marad'); assert.ok(kaz.parties.some((p) => p.inGov));
});

test('tartalmi szabályok tizenkét év alatt: minden eseménynek van oka és következménye; tömb élén soha nem áll valós személy; valós vezető távozásának nincs megnevezett oka', () => {
  const w = game('udvar-j'), seen = new Map<string, number>(), prev = new Map<string, { name: string; real: boolean }>(), known = knownRealNames();
  const isReal = (c: Country): boolean => (seatOf(c) === 'H' ? !!c.headQ : !!c.leaderQ);
  for (const c of others(w)) prev.set(c.id, { name: rulerOf(c), real: isReal(c) });
  const BAD = /beteg|halál|elhuny|meghal|egészség|életkor|\d+ éves|idős|botrány|bűn|korrup|letartóztat|lemond|megbuktat|elmozdít|merénylet|száműz/i;
  let events = 0, realExits = 0, court = 0; const byKind: Record<string, number> = {}; const end = w.day + Math.round(12 * 365.25); let m = 0;
  while (w.day < end) { tick(w); if (++m % 30) continue;
    for (const c of others(w)) { const P = c.pol!, rc = P.rc, d0 = seen.get(c.id) ?? 0, fresh: PolityEvent[] = P.log.filter((e) => e.d > d0); seen.set(c.id, w.day);
      for (const e of fresh) { events++; byKind[e.k] = (byKind[e.k] ?? 0) + 1; if (COURT_KINDS.has(e.k)) court++;
        assert.ok(e.t.length > 8 && e.why.length >= 1 && e.fx.length >= 1 && e.why.every((x) => x.length > 3) && e.fx.every((x) => x.length > 3), `${c.id} ${e.k}: ok vagy következmény nélküli esemény: ${e.t}`);
        if (['palace', 'crisis', 'cpurge', 'concede', 'crack', 'protest', 'reformc', 'harden', 'personal', 'succ', 'purge', 'thaw', 'reshuffle', 'defect', 'plot', 'reverse'].includes(e.k)) assert.ok(e.why.some((x) => /\d/.test(x)), `${c.id} ${e.k}: az okokban nincs számszerű állapot: ${e.why.join('; ')}`); }
      if (rc) for (const b of rc.b as Bloc[]) { const a = c.elite!.p[b.head]; if (a) { assert.ok(!a.q, `${c.id}/${b.k}: valós személy a tömb élén`); assert.ok(!known.has(a.name), `${c.id}: tömbvezető valós néven`); } }
      const was = prev.get(c.id)!, now = rulerOf(c);
      if (now !== was.name) { if (was.real && was.name) { realExits++; // a távozó valós személyt a rendszerszintű események nem nevezik meg, és a távozás okát semmi sem nevezi meg
          for (const e of fresh) { assert.ok(!e.t.includes(was.name) && e.why.every((x) => !x.includes(was.name)) && e.fx.every((x) => !x.includes(was.name)), `${c.id} ${e.k}: az esemény megnevezi a távozó valós személyt: ${e.t}`);
            if (COURT_KINDS.has(e.k)) for (const x of [e.t, ...e.why, ...e.fx]) assert.ok(!BAD.test(x), `${c.id} ${e.k}: a szöveg a távozás személyes okára utal: ${x}`); }
          for (const e of c.elite!.log) if (e.d > d0 && e.t.includes(was.name)) assert.match(e.t, new RegExp(`${was.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} távozott hivatalából \\(szimulált esemény\\)`), `${c.id}: valós személyről csak semleges bejegyzés készülhet: ${e.t}`); }
        prev.set(c.id, { name: now, real: isReal(c) }); } } }
  assert.ok(events > 150 && court > 60, `események: ${events}, ebből a hatalmi köré: ${court}`); assert.ok(realExits >= 10, `valós vezető távozása: ${realExits}`);
  for (const k of ['protest', 'succ', 'reshuffle']) assert.ok((byKind[k] ?? 0) > 0, `nincs ${k} esemény: ${JSON.stringify(byKind)}`);
  // valós személyhez a modell nem rendel irányt: a hatalombirtokos saját iránya (`rs`) csak kitalált szereplőnél létezik
  for (const c of others(w)) { const rc = c.pol!.rc; if (!rc) continue; const a = rc.r ? c.elite!.p[rc.r] : undefined; if (a?.q || !a) assert.equal(rc.rs, undefined, `${c.id}: valós vagy meg nem nevezett vezetőhöz irány tartozik`); if (a?.q) assert.ok(!a.t && !a.pos && !a.cm); }
  const s = courtStats(w); assert.ok((s['x:succ'] ?? 0) + (s['x:crisis'] ?? 0) > 5, `vezetőváltások: ${JSON.stringify(s)}`);
});

test('a társadalmi változás lassú, és mindkét irányban mozog: a jólét, a városiasodás és a képzettség növeli, a megtorlás emléke csökkenti; a reformpárti tömbök súlya követi', () => {
  const w = game('udvar-d');
  const soc = (prep: (c: Country, rc: Court) => void, months = 240, each?: (rc: Court) => void): { soc: number; tech: number } => trial(w, 'EGY', 'társ', months, (c, rc) => { calm(c); loyal(rc); prep(c, rc); }, (c, rc) => { calm(c); each?.(rc); for (const b of rc.b) b.loy = Math.max(b.loy, 0.8); },
    (c, rc) => ({ soc: rc.soc, tech: rc.b.find((b) => b.k === 'tech')?.w ?? 0 }));
  const s0 = w.countries.EGY.pol!.rc!.soc, base = soc(() => undefined), rich = soc((c) => { c.eco.real *= 3; c.eco.human = Math.min(0.95, c.eco.human + 0.2); c.demo.urban = Math.min(0.95, c.demo.urban + 0.25); });
  const poor = soc((c) => { c.eco.real *= 0.4; c.eco.human = Math.max(0.05, c.eco.human - 0.2); c.demo.urban = Math.max(0.05, c.demo.urban - 0.25); });
  assert.ok(rich.soc > base.soc + 0.08 && poor.soc < base.soc - 0.08, `társadalmi változás húsz év után: alap ${base.soc.toFixed(2)}, gazdagodó ${rich.soc.toFixed(2)}, szegényedő ${poor.soc.toFixed(2)}`);
  assert.ok(rich.tech > poor.tech + 0.02, `a gazdasági elit és a technokraták súlya: ${rich.tech.toFixed(2)} / ${poor.tech.toFixed(2)}`);
  // lassú: egy év alatt alig mozdul
  const year = soc((c) => { c.eco.real *= 3; c.eco.human = Math.min(0.95, c.eco.human + 0.2); }, 12); assert.ok(Math.abs(year.soc - s0) < 0.04, `egy év alatt: ${s0.toFixed(2)} → ${year.soc.toFixed(2)}`);
  // a megtorlás emléke visszafogja (a félelem lassan múlik el), a válság tapasztalata erősíti a részvétel iránti igényt
  const short = (each: (rc: Court) => void): number => soc(() => undefined, 60, each).soc, n0 = short(() => undefined), rep = short((rc) => { rc.rep = 1; }), kx = short((rc) => { rc.kx = 0.9; });
  assert.ok(rep < n0 - 0.02, `tartós megtorlás mellett csökken: ${n0.toFixed(3)} → ${rep.toFixed(3)}`); assert.ok(kx > n0 + 0.02, `válságtapasztalat mellett nő: ${n0.toFixed(3)} → ${kx.toFixed(3)}`);
});

test('nézetréteg: tömbök súllyal, hűséggel és iránnyal, a szorítás összetevői, a társadalmi változás, a folyamatban lévő utódlási válság és a krónika', () => {
  const w = game('udvar-d'), v = courtOf(w, 'CHN')!; assert.ok(v && v.active && v.seat === 'H'); assert.equal(courtView, courtOf);
  assert.equal(v.ruler.name, w.countries.CHN.head); assert.ok(v.ruler.real && /valós személy/.test(v.ruler.note) && v.ruler.years > 5);
  assert.ok(v.blocs.length >= 3 && Math.abs(v.blocs.reduce((s, b) => s + b.weight, 0) - 1) < 0.01); for (const b of v.blocs) { assert.ok(b.name.length > 3 && b.head.length > 3 && b.note === 'kitalált szereplő' && ['keményvonalas', 'rendpárti', 'középutas', 'reformpárti'].includes(b.lean)); }
  assert.equal(v.drivers.length, 6); assert.ok(v.drivers.every((d) => d.label.length > 5 && Number.isFinite(d.v))); assert.ok(v.grip > 0 && v.grip < 1 && v.social > 0 && v.social < 1 && v.personal > 0);
  assert.match(v.note, /modellbecslés/); assert.equal(courtOf(w, 'DEU'), undefined); assert.equal(courtOf(w, 'SWE'), undefined, 'demokráciában nincs hatalmi kör');
  // utódlási válság a nézetben: versengő tömbök az igényük erejével; a krónikában az esemény
  const cv = trial(w, 'RUS', 'nézet', 400, (c, rc) => { rc.per = 0.95; rc.since = w.day - 30 * 365; }, (c, rc) => { if (rc.cr) return false; rc.per = 0.95; }, () => courtOf(w, 'RUS')!);
  assert.ok(cv.crisis && cv.crisis.contenders.length >= 3 && Math.abs(cv.crisis.contenders.reduce((s, x) => s + x.share, 0) - 1) < 0.05); assert.ok(cv.log.some((e) => e.k === 'crisis')); assert.ok(!cv.ruler.real && cv.ruler.note === 'kitalált szereplő');
});

test('régi mentés: a hatalmi kör nélküli állapot betölthető, a réteg az első havi lépésben pótlódik; a hiányzó tömbvezetők is', () => {
  const w = game('udvar-k', 400), before = JSON.stringify(others(w).filter((c) => c.pol!.rc).map((c) => [c.id, c.pol!.rc!.b.map((b) => b.k)]));
  for (const c of Object.values(w.countries)) delete c.pol!.rc; delete w.rng.court;
  const w2 = JSON.parse(JSON.stringify(w)) as World; for (let i = 0; i < 40; i++) tick(w2);
  // ahol a helyzet a betöltés körül nyugodt, ugyanaz az ország ugyanazt a tömbszerkezetet kapja vissza. Eltérés csak friss fordulat mellett lehet: a réteg ott jön létre, ahol a
  // végrehajtó hatalom nem szabad és tisztességes versenyben dől el (a közben demokratizálódott ország nem kapja vissza, az újonnan lecsúszott megkapja), és a rendszer jellegének
  // változása (megegyezéses átmenet, hatalomátvétel) után a szerkezet az új jelleget követi
  const B = new Map(JSON.parse(before) as [string, string[]][]); let same = 0;
  for (const c of others(w2)) { const a = c.pol!.rc?.b.map((b) => b.k).join(), b = B.get(c.id)?.join(); if (a === b) { if (a) same++; continue; }
    // a közben demokratizálódott ország nem kapja vissza a réteget (a folyamatos játszmában ott a réteg alvó állapotban marad meg): ez nem eltérés a szerkezetben
    const dormant = !a && c.pol!.regime <= 1 && !c.pol!.junta && !c.pol!.unel && isElected(c);
    assert.ok(dormant || c.pol!.log.some((e) => e.d > w.day - 60), `${c.id}: a tömbszerkezet csak friss fordulat vagy demokratizálódás után térhet el (${b} → ${a})`); }
  assert.ok(same >= 0.9 * B.size && same >= 50, `változatlan tömbszerkezet: ${same}/${B.size}`);
  for (const c of others(w2)) { const rc = c.pol!.rc; if (!rc) continue; for (const b of rc.b) assert.ok(c.elite!.p[b.head] && !c.elite!.p[b.head].q); }
  // sérült vagy hiányos állapot: a tömb vezetője már nincs a szereplők között – a következő lépésben új (kitalált) vezető kerül a helyére
  const c = w2.countries.RUS, b = c.pol!.rc!.b[0]; delete c.elite!.p[b.head]; for (let i = 0; i < 35; i++) tick(w2); assert.ok(c.elite!.p[c.pol!.rc!.b[0].head]?.role === 'B');
  run(w2, 1); assert.ok(ROW.get('RUS'));
});
