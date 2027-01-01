/**
 * Alkotmányos réteg (src/polity/constitution.ts): az államforma és a kormányforma a szimuláció saját folyamataiból változhat.
 * A mechanizmustesztek egy-egy ország előkészített állapotából indulnak, és csak a réteg havi lépését futtatják sokszor egymás után: a véletlenfolyam
 * ismétlésről ismétlésre halad tovább, így ugyanabból az állapotból mindkét kimenetelnek elő kell fordulnia (nincs előre megírt eredmény).
 * A hosszú futás azt ellenőrzi, hogy a váltás után a választások, a kormányalakítás és az államfőválasztás évtizedekig hibátlanul működik,
 * az országmodullal rendelkező országokban is.
 */
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts'; import { tick } from '../src/game/tick.ts'; import { rngOf } from '../src/game/context.ts';
import { ROW } from '../src/world/data.ts';
import { D, I } from '../src/polity/dims.ts';
import { govOf, openUp } from '../src/polity/regime.ts';
import { conOf, enact, religious, repLean, stepConstitution } from '../src/polity/constitution.ts';
import { constitutionOf, crownOf, pendingOf, worldConstitution } from '../src/polity/view.ts';
import { audit } from '../tools/longrun.ts';
import type { ConEvent, Country, World } from '../src/world/types.ts';

const world = (seed: string, country = 'HUN'): World => newGame({ seed, mode: 'observer', country });
/** Ugyanabból az előkészített állapotból `n` ismétlés, `months` havi lépéssel; visszaadja az ismétlések alkotmánytörténetét és a végállapot egy-egy másolatát. */
function repeat(w: World, id: string, n: number, months: number, prep: (c: Country) => void, each?: (c: Country, m: number) => void): { h: ConEvent[]; c: Country }[] {
  const snap = JSON.stringify(w.countries[id]), day0 = w.day, out: { h: ConEvent[]; c: Country }[] = [];
  for (let k = 0; k < n; k++) { const c = (w.countries[id] = JSON.parse(snap) as Country); w.day = day0; delete c.pol!.con; conOf(w, c); prep(c);
    for (let m = 0; m < months; m++) { w.day += 30; each?.(c, m); stepConstitution(w, c); }
    out.push({ h: [...c.pol!.con!.h], c: JSON.parse(JSON.stringify(c)) as Country }); }
  w.countries[id] = JSON.parse(snap) as Country; w.day = day0; return out;
}
/** Egypárti többségű kormány beállítása: mandátumarány, szavazatarány, és a kormánypárt (az értékrendnél és a nemzeti tengelynél az ellenzék is) profilja. */
function gov(c: Country, o: { share: number; sup?: number; two?: boolean } & Partial<Record<'soc' | 'nat' | 'law' | 'dem' | 'pop' | 'rad', number>>): void {
  const ps = c.parties.filter((p) => p.ideo), N = c.inst.lower.seats, [a, b, x] = ps; assert.ok(a && b, `${c.id}: két profilos párt kell a teszthez`);
  for (const p of c.parties) { p.inGov = false; p.seats = 0; p.support = 0.0005; }
  a.inGov = true; a.seats = Math.round(o.share * N); a.support = o.sup ?? o.share; b.seats = N - a.seats; b.support = 1 - a.support;
  if (o.two && x) { x.inGov = true; x.seats = Math.round(a.seats / 2); a.seats -= x.seats; x.support = a.support / 2; a.support /= 2; x.ideo!.v = [...a.ideo!.v]; }
  for (const k of ['soc', 'nat', 'law', 'dem', 'pop', 'rad'] as const) if (o[k] !== undefined) { a.ideo!.v[D[k]] = o[k]!; if (o.two && x) x.ideo!.v[D[k]] = o[k]!; if (k === 'soc' || k === 'nat') b.ideo!.v[D[k]] = o[k]!; }
}
/** a korona elfogadottságának beállítása a kezdő becslés eltolásával */
function crownTo(w: World, c: Country, v: number): void { const C = conOf(w, c); assert.ok(C.cl !== undefined && C.co, `${c.id}: nincs korona`); C.co![0] += v - C.cl!; C.cl = v; }
const kinds = (h: ConEvent[], k: string, r?: string): ConEvent[] => h.filter((e) => e.k === k && (!r || e.r === r));
const count = (runs: { h: ConEvent[] }[], k: string, r: string): number => runs.filter((x) => kinds(x.h, k, r).length > 0).length;
const reasoned = (h: ConEvent[]): void => { for (const e of h) { assert.ok(e.why.length > 0 && e.why.every((x) => x.length > 3), `ok nélküli esemény: ${e.k}/${e.r} ${e.t}`); assert.ok(e.fx.length > 0 && e.fx.every((x) => x.length > 3), `következmény nélküli esemény: ${e.k}/${e.r} ${e.t}`); } };

test('A korona elfogadottsága minden monarchiában létrejön, a közös koronát felismeri, és a mozgatóit megnevezi', () => {
  const w = world('korona-a'), run = (days: number): void => { const end = w.day + days; while (w.day < end) tick(w); }; run(400);
  const mon = Object.values(w.countries).filter((c) => ROW.get(c.id)?.sov && c.id !== 'VAT' && c.pol!.form === 'monarchy'); assert.ok(mon.length >= 35, `monarchiák száma ${mon.length}`);
  for (const c of mon) { const v = crownOf(w, c.id); assert.ok(v, `${c.id}: nincs koronaérték`); assert.ok(v.v > 0.05 && v.v < 0.95 && Number.isFinite(v.v), `${c.id}: ${v.v}`); assert.ok(v.reign >= 0 && v.reign < 90, `${c.id}: uralkodás hossza ${v.reign}`); }
  // közös korona: a nemzetközösségi királyságok uralkodója az Egyesült Királyságban székel; ott a korona hátránnyal indul
  for (const id of ['AUS', 'CAN', 'NZL', 'JAM', 'ATG', 'TUV']) { const v = crownOf(w, id)!; assert.equal(v.seat, 'GBR', id); assert.ok(v.shared, id); }
  assert.equal(crownOf(w, 'GBR')!.shared, false); assert.equal(crownOf(w, 'SWE')!.seat, undefined);
  const avg = (ids: string[]): number => ids.reduce((a, id) => a + crownOf(w, id)!.v0, 0) / ids.length;
  assert.ok(avg(['NOR', 'SWE', 'DNK', 'NLD', 'BEL', 'JPN', 'GBR']) > avg(['JAM', 'BLZ', 'GRD', 'LCA', 'VCT', 'KNA', 'ATG']) + 0.1, 'a saját, megszilárdult demokráciában székelő korona elfogadottabb a távolinál');
  assert.ok(mon.some((c) => crownOf(w, c.id)!.drivers.length > 0), 'egy év után már vannak megnevezett mozgatók');
  assert.equal(crownOf(w, 'FRA'), null, 'köztársaságban nincs korona'); assert.equal(pendingOf(w, 'FRA'), null);
  // a pártok irányultsága a profiljukból jön: a progresszív párt köztársaságpártibb a hagyományelvűnél; a távoli koronával szemben a nemzeti hangsúly is a köztársaság felé húz
  const v = (soc: number, nat: number): number[] => { const x = new Array<number>(11).fill(0.5); x[D.soc] = soc; x[D.nat] = nat; x[D.rad] = 0.35; return x; };
  assert.ok(repLean(v(0.25, 0.5), false) > 0.6 && repLean(v(0.8, 0.5), false) < 0.4); assert.ok(repLean(v(0.5, 0.8), true) > repLean(v(0.5, 0.8), false) + 0.2);
});

test('Köztársasági népszavazás: gyenge korona és köztársaságpárti kormány mellett a legtöbb ismétlésben kiírják, és mindkét kimenetel előfordul', () => {
  const w = world('köztársaság-a'), runs = repeat(w, 'NZL', 30, 360, (c) => { gov(c, { share: 0.6, soc: 0.25, nat: 0.5 }); crownTo(w, c, 0.47); });
  const started = count(runs, 'republic', 'start'), ok = count(runs, 'republic', 'ok'), fail = count(runs, 'republic', 'fail');
  assert.ok(started >= 24, `30 ismétlésből ${started} népszavazás 30 év alatt`); assert.ok(ok >= 4 && fail >= 4, `siker ${ok}, kudarc ${fail}: mindkét kimenetelnek elő kell fordulnia`);
  for (const x of runs) { reasoned(x.h); const P = x.c.pol!, won = kinds(x.h, 'republic', 'ok')[0];
    if (won) { // következmények: köztársaság, parlamentáris kormányforma, parlament által választott kitalált államfő, megszűnt korona
      assert.equal(P.form, 'republic'); assert.equal(P.f0, 'monarchy'); assert.equal(x.c.inst.system, 'parliamentary'); assert.equal(x.c.inst.head.by, 'parliament'); assert.ok(x.c.head && !x.c.headQ, 'az új államfő kitalált szereplő');
      assert.ok(x.c.headUntil! > w.day, 'az államfő megbízatása folyamatosan megújul'); assert.equal(P.con!.cl, undefined); assert.ok(won.fx.some((f) => f.includes('kitalált szereplő'))); assert.deepEqual(won.f, ['monarchy', 'republic']); }
    else assert.equal(P.form, 'monarchy');
    const lost = kinds(x.h, 'republic', 'fail')[0];
    if (lost && !won) { assert.ok(lost.fx.some((f) => f.includes('lekerül a napirendről')) && lost.fx.some((f) => f.includes('megítélése')), 'a kudarc ára: lezárt kérdés és csorbuló tekintély'); assert.ok(Object.keys(P.con!.shut ?? {}).includes('rep')); }
    // egy elbukott népszavazás után évekig nincs újabb: két kiírás között legalább nyolc év telik el
    const st = kinds(x.h, 'republic', 'start'); for (let i = 1; i < st.length; i++) assert.ok(st[i].d - st[i - 1].d > 8 * 365, 'túl korai újabb népszavazás'); }
});

test('Köztársasági népszavazás: erős korona vagy királypárti kormány mellett 30 év alatt sincs', () => {
  const w = world('köztársaság-b');
  const strong = repeat(w, 'NZL', 20, 360, (c) => { gov(c, { share: 0.6, soc: 0.25, nat: 0.5 }); crownTo(w, c, 0.78); });
  assert.equal(count(strong, 'republic', 'start'), 0, 'erős korona mellett nem írnak ki népszavazást');
  const loyal = repeat(w, 'SWE', 20, 360, (c) => { gov(c, { share: 0.6, soc: 0.8, nat: 0.6 }); crownTo(w, c, 0.42); });
  assert.equal(count(loyal, 'republic', 'start'), 0, 'királypárti kormányoldal nem ír ki népszavazást');
  // uralkodói kormányzás alatt (nem a választott parlamentnek felelős kormány) a kérdés nem népszavazáson dől el
  const ruled = repeat(w, 'MAR', 10, 240, (c) => { gov(c, { share: 0.6, soc: 0.25, nat: 0.5 }); crownTo(w, c, 0.35); });
  assert.equal(count(ruled, 'republic', 'start'), 0);
});

test('Áttérés elnöki rendszerre: csak a feltételek együttállásakor indul, és elbukhat', () => {
  const w = world('elnöki-a'), base = (c: Country): void => { c.pol!.regime = 2; c.govSince = w.day - 5 * 365; c.satisfaction = 50; c.lever.mood = 0.5; };
  const runs = repeat(w, 'BGR', 30, 144, (c) => { base(c); gov(c, { share: 0.6, sup: 0.52, law: 0.15, pop: 0.7 }); });
  const started = count(runs, 'presidential', 'start'), ok = count(runs, 'presidential', 'ok'), fail = count(runs, 'presidential', 'fail');
  assert.ok(started >= 27, `30 ismétlésből ${started} kezdeményezés`); assert.ok(ok >= 4 && fail >= 4, `siker ${ok}, kudarc ${fail}`);
  for (const x of runs) { reasoned(x.h); const P = x.c.pol!;
    if (kinds(x.h, 'presidential', 'ok').length) { assert.equal(x.c.inst.system, 'presidential'); assert.equal(x.c.inst.head.by, 'people'); assert.equal(x.c.inst.noConfidence, 'none'); assert.equal(x.c.head, undefined, 'nincs külön államfő');
      assert.ok(P.i[I.parl] < P.i0[I.parl] - 0.02 && P.i[I.checks] < P.i0[I.checks] - 0.01, 'gyengül a parlament és a fékek rendszere'); assert.ok(x.c.nextElection - kinds(x.h, 'presidential', 'ok')[0].d < 200, 'az első elnökválasztás fél éven belül'); }
    else { assert.equal(x.c.inst.system, 'parliamentary'); if (kinds(x.h, 'presidential', 'fail').length) { assert.ok(P.con!.shut?.pres, 'a kudarc évekre lezárja a kérdést'); assert.ok((x.c.lever.mood ?? 0) < 0, 'a kudarc a kormány megítélését rontja'); assert.equal(kinds(x.h, 'presidential', 'start').length, 1); } } }
  // a feltételek egyenként is szükségesek
  const none = (name: string, prep: (c: Country) => void): void => assert.equal(count(repeat(w, 'BGR', 8, 144, prep), 'presidential', 'start'), 0, name);
  none('jogállami elkötelezettségű kormányoldal', (c) => { base(c); gov(c, { share: 0.6, law: 0.7, pop: 0.7 }); });
  none('többség fölötti tartalék nélküli kormányoldal (a mandátumok fele)', (c) => { base(c); gov(c, { share: 0.5, law: 0.15, pop: 0.7 }); });
  none('nincs meghatározó párt (koalíció)', (c) => { base(c); gov(c, { share: 0.6, law: 0.15, pop: 0.7, two: true }); });
  none('népszerűtlen vezetés', (c) => { base(c); c.satisfaction = 32; c.lever.mood = -1; gov(c, { share: 0.6, law: 0.15, pop: 0.7 }); });
  none('friss kormány (négy évnél rövidebb ideje hivatalban)', (c) => { base(c); c.govSince = w.day + 110 * 30; gov(c, { share: 0.6, law: 0.15, pop: 0.7 }); });
  none('megszilárdult liberális demokrácia', (c) => { base(c); c.pol!.regime = 0; gov(c, { share: 0.6, law: 0.15, pop: 0.7 }); });
});

test('Áttérés parlamentáris rendszerre: az egy kézben összpontosuló hatalmi rendszer vége utáni években, elkötelezett többséggel; a váltás után a parlament választ államfőt', () => {
  // az előkészített állapotban ugyanaz az elnök vezeti végig a kormányoldalt: a dokumentált elnök megbízatásának lejárta (2029) új, saját elkötelezettségű elnököt hozna, és a kérdés feltétele (az elkötelezett vezetés) változna meg
  // (az új többség a korábbi rendszer vége után alakított kormányt)
  const w = world('parlamentáris-a'), fall = (c: Country): void => { (c.pol!.last ??= {}).breakthrough = w.day - 100; c.govSince = w.day - 100; delete c.headUntil; };
  // Négy világ × 30 ismétlés. Egy világban a kudarcok száma a 30-ból 2 és 12 között ingadozik (nyolc világ mérése, átlag 6,6; a parlamenti adatok frissítése előtt és után ugyanennyi),
  // ezért a követelmény az összesített arányra vonatkozik: a korábbi, egyetlen világon álló küszöb (legalább 4 kudarc) a világok negyedében a véletlenen bukott meg.
  const runs = ['parlamentáris-a', 'parlamentáris-b', 'parlamentáris-c', 'parlamentáris-d'].flatMap((s) => repeat(s === 'parlamentáris-a' ? w : world(s), 'TUR', 30, 150, (c) => { fall(c); gov(c, { share: 0.58, sup: 0.5, dem: 0.85, law: 0.8 }); }));
  const started = count(runs, 'parliamentary', 'start'), ok = count(runs, 'parliamentary', 'ok'), fail = count(runs, 'parliamentary', 'fail');
  assert.ok(started >= 100, `120 ismétlésből ${started} kezdeményezés`); assert.ok(ok >= 40 && fail >= 12, `siker ${ok}, kudarc ${fail}`);
  for (const x of runs) { reasoned(x.h); if (!kinds(x.h, 'parliamentary', 'ok').length) { assert.equal(x.c.inst.system, 'presidential'); continue; }
    assert.equal(x.c.inst.system, 'parliamentary'); assert.equal(x.c.inst.head.by, 'parliament'); assert.equal(x.c.inst.noConfidence, 'simple'); assert.equal(x.c.inst.pmTitle, 'miniszterelnök');
    assert.ok(x.c.head && !x.c.headQ && x.c.headUntil! > w.day + 150 * 30 - 40, 'kitalált, a parlament által választott államfő, akinek a megbízatása megújul'); assert.ok(x.c.pol!.i[I.parl] > x.c.pol!.i0[I.parl]); }
  const none = (name: string, prep: (c: Country) => void): void => assert.equal(count(repeat(w, 'TUR', 8, 150, prep), 'parliamentary', 'start'), 0, name);
  none('nincs előzmény (nem ért véget egy kézben összpontosuló hatalmi rendszer)', (c) => gov(c, { share: 0.58, dem: 0.85, law: 0.8 }));
  none('gyengén elkötelezett új többség', (c) => { fall(c); gov(c, { share: 0.58, dem: 0.5, law: 0.45 }); });
  // nincs „új többség”, ha a korábbi hatalom pártja vezeti a kormányt (megnyerte az alapító választást), vagy ha a kormány még a korábbi rendszer vége előtt alakult
  none('a korábbi hatalom pártja kormányoz tovább', (c) => { fall(c); gov(c, { share: 0.58, sup: 0.5, dem: 0.85, law: 0.8 }); c.pol!.og = [c.parties.find((p) => p.inGov)!.id]; });
  none('a kormány a korábbi rendszer vége előtt alakult', (c) => { fall(c); c.govSince = w.day - 2500; gov(c, { share: 0.58, sup: 0.5, dem: 0.85, law: 0.8 }); });
});

test('Teokratikus fordulat: népmozgalom után csak akkor, ha a legerősebb mozgósító erő erősen hagyományelvű vallási párt; a kimenetel nyitott', () => {
  const w = world('teokrácia-a'), shape = (c: Country, relig: boolean): void => { const [a, b] = c.parties.filter((p) => p.ideo); a.support = 0.35; b.support = 0.45; b.name = relig ? 'Islamic Justice Movement' : 'Civic Movement'; b.ideo!.v[D.soc] = relig ? 0.9 : 0.4; b.ideo!.v[D.dem] = 0.3; assert.equal(religious(b), relig); };
  const revolt = (c: Country, m: number): void => { if (m === 0) openUp(w, c, rngOf(w, 'polity'), 'revolt', ['teszt: tömegtüntetések']); };
  const runs = repeat(w, 'EGY', 40, 3, (c) => shape(c, true), revolt), ok = count(runs, 'theocracy', 'ok'), fail = count(runs, 'theocracy', 'fail');
  assert.ok(ok >= 4 && fail >= 4, `siker ${ok}, kudarc ${fail}`); assert.equal(ok + fail, 40, 'a vallási mozgalom minden ismétlésben megkísérli átvenni az átmenet irányítását');
  for (const x of runs) { reasoned(x.h); const P = x.c.pol!;
    if (kinds(x.h, 'theocracy', 'ok').length) { assert.equal(P.form, 'theocracy'); assert.equal(P.f0, 'republic'); assert.equal(x.c.inst.system, 'theocratic'); assert.equal(P.unel, 1); assert.equal(P.tr, undefined, 'a megnyitás lezárul'); assert.ok(x.c.head && !x.c.headQ && !x.c.leaderQ);
      assert.deepEqual(x.c.parties.filter((p) => p.inGov).map((p) => p.name), ['Islamic Justice Movement']); assert.ok(P.i[I.rights] < 0.4 && P.i[I.opp] < 0.4); }
    else { assert.equal(P.form, 'republic'); assert.equal(P.tr?.k, 'opening', 'a megnyitás folytatódik'); } }
  const secular = repeat(w, 'EGY', 12, 3, (c) => shape(c, false), revolt); assert.equal(count(secular, 'theocracy', 'ok') + count(secular, 'theocracy', 'fail'), 0, 'világi mozgalom mellett nincs teokratikus fordulat');
  const calm = repeat(w, 'EGY', 12, 36, (c) => shape(c, true)); assert.equal(count(calm, 'theocracy', 'ok') + count(calm, 'theocracy', 'fail'), 0, 'népmozgalom vagy hatalomátvétel nélkül nincs teokratikus fordulat');
});

test('A teokratikus rend megszüntetése belső reformmal: nyomás és reformpárti kormányoldal kell hozzá; elbukhat', () => {
  const w = world('reform-a'), prep = (dem: number, mob: number, sat: number) => (c: Country): void => { c.pol!.mob = mob; c.satisfaction = sat; const p = c.parties.find((x) => x.inGov && x.ideo)!; p.ideo!.v[D.dem] = dem; assert.ok(govOf(w, c).party); };
  const runs = repeat(w, 'IRN', 30, 120, prep(0.5, 0.3, 22)), ok = count(runs, 'secular', 'ok'), fail = count(runs, 'secular', 'fail');
  assert.ok(count(runs, 'secular', 'start') >= 27); assert.ok(ok >= 4 && fail >= 4, `siker ${ok}, kudarc ${fail}`);
  for (const x of runs) { reasoned(x.h); const P = x.c.pol!, won = kinds(x.h, 'secular', 'ok')[0];
    if (won) { assert.equal(P.form, 'republic'); assert.equal(P.f0, 'theocracy'); assert.equal(x.c.inst.system, 'parliamentary'); assert.equal(x.c.inst.head.title, 'köztársasági elnök'); assert.ok(x.c.head && !x.c.headQ); assert.ok(P.i[I.elect] >= 0.49 && P.i[I.opp] >= 0.49, 'szabadabb verseny'); assert.ok(won.fx.some((f) => f.includes('alapító választás'))); }
    else { assert.equal(P.form, 'theocracy'); if (kinds(x.h, 'secular', 'fail').length) assert.ok(P.i[I.rights] < P.i0[I.rights], 'a kudarc után megtorlás'); } }
  assert.equal(count(repeat(w, 'IRN', 8, 120, prep(0.15, 0.3, 22)), 'secular', 'start'), 0, 'reformellenes kormányoldal mellett nincs alkotmányozás');
  assert.equal(count(repeat(w, 'IRN', 8, 120, prep(0.5, 0, 55)), 'secular', 'start'), 0, 'nyomás nélkül nincs alkotmányozás');
});

test('Monarchia visszaállítása: csak ott, ahol a játszma során szűnt meg, és az utána jövő köztársaság kudarcot vall', () => {
  const w = world('visszaállítás-a');
  const crisis = (c: Country): void => { c.satisfaction = 34; c.stability = 0.4; c.eco.unemp = 0.12; c.eco.infl = 0.1; };
  const runs = repeat(w, 'THA', 30, 240, (c) => { crownTo(w, c, 0.55); enact(w, c, 'republic', ['teszt: a monarchia megszűnése']); crisis(c); });
  const started = count(runs, 'restoration', 'start'), ok = count(runs, 'restoration', 'ok'), fail = count(runs, 'restoration', 'fail');
  assert.ok(started >= 27, `30 ismétlésből ${started} népszavazás`); assert.ok(ok >= 4 && fail >= 4, `siker ${ok}, kudarc ${fail}`);
  for (const x of runs) { reasoned(x.h); const P = x.c.pol!;
    if (kinds(x.h, 'restoration', 'ok').length) { assert.equal(P.form, 'monarchy'); assert.equal(x.c.inst.system, 'monarchy'); assert.equal(x.c.inst.head.by, 'hereditary'); assert.ok(x.c.head && !x.c.headQ, 'az új uralkodó kitalált szereplő'); assert.equal(x.c.headUntil, undefined); assert.ok(P.con!.cl !== undefined, 'a korona elfogadottsága újraindul'); }
    else assert.equal(P.form, 'republic'); }
  const fine = repeat(w, 'THA', 8, 240, (c) => { crownTo(w, c, 0.55); enact(w, c, 'republic', ['teszt']); c.satisfaction = 55; c.stability = 0.8; });
  assert.equal(count(fine, 'restoration', 'start') + count(fine, 'restoration', 'ok'), 0, 'működő köztársaságban nem merül fel a visszaállítás');
  const never = repeat(w, 'BGR', 8, 240, crisis); assert.equal(never.reduce((a, x) => a + kinds(x.h, 'restoration').length, 0), 0, 'ahol a játszma során nem volt monarchia, ott nincs mit visszaállítani');
  // a közös korona nem saját uralkodóház: megszűnése után nincs visszaállítás
  const realm = repeat(w, 'NZL', 8, 240, (c) => { enact(w, c, 'republic', ['teszt']); crisis(c); }); assert.equal(realm.reduce((a, x) => a + kinds(x.h, 'restoration').length, 0), 0);
});

test('Monarchia kikiáltása: csak kitalált vezetőjű, megszilárdult, személyhez kötött önkényuralomban; meghiúsulhat', () => {
  // a vezető személye végig ugyanaz: a dokumentált államfő megbízatása lejárna, és a helyére lépő kitalált vezetővel a kérdés már nem a valós személyről szólna
  const w = world('dinasztia-a'), prep = (real: boolean) => (c: Country): void => { assert.ok(c.pol!.regime >= 4 && c.leaderQ); delete c.headUntil; if (!real) { delete c.leaderQ; c.leader = 'Kitalált Vezető'; } c.govSince = w.day - 25 * 365; c.stability = 0.85; c.pol!.i[I.parl] = 0.05; c.pol!.mob = 0; };
  // nagyon ritka lépés: ötven évnyi tartós, teljes erejű feltétel mellett is csak az ismétlések egy részében történik kísérlet
  const runs = repeat(w, 'TKM', 80, 600, prep(false)), ok = count(runs, 'dynasty', 'ok'), fail = count(runs, 'dynasty', 'fail');
  assert.ok(ok + fail >= 15 && ok + fail <= 65, `80 ismétlésből ${ok + fail} kísérlet 50 év alatt`); assert.ok(ok >= 4 && fail >= 4, `siker ${ok}, kudarc ${fail}`);
  for (const x of runs) { reasoned(x.h); const P = x.c.pol!;
    if (kinds(x.h, 'dynasty', 'ok').length) { assert.equal(P.form, 'monarchy'); assert.equal(P.f0, 'republic'); assert.equal(x.c.inst.system, 'absolute'); assert.equal(P.unel, 1); assert.equal(x.c.leader, 'Kitalált Vezető'); assert.equal(x.c.inst.head.by, 'hereditary'); }
    else { assert.equal(P.form, 'republic'); if (kinds(x.h, 'dynasty', 'fail').length) assert.ok(x.c.stability < 0.85, 'a meghiúsult kísérlet megrendíti a vezetést'); } }
  // ahol van hatalmi kör, a személyhez kötöttség annak az értéke (rc.per), nem a parlament súlytalansága: kollektív vezetésnél a gyenge parlament ellenére sincs kísérlet, személyi uralomnál erősebb parlament mellett is lehet
  const per = (v: number, parl: number) => (c: Country): void => { prep(false)(c); c.pol!.i[I.parl] = parl; c.pol!.rc = { b: [], seat: 'G', since: w.day, g: 0.6, gd: [], per: v, course: 0.4, soc: 0.4, rep: 0, kx: 0.2, stale: 0, pm: 0, sig: 'pers', s: {}, d: w.day }; };
  assert.equal(count(repeat(w, 'TKM', 40, 600, per(0.05, 0.05)), 'dynasty', 'ok') + count(repeat(w, 'TKM', 40, 600, per(0.05, 0.05)), 'dynasty', 'fail'), 0, 'kollektív vezetés: nincs kísérlet');
  const pr = repeat(w, 'TKM', 40, 600, per(0.95, 0.35)); assert.ok(count(pr, 'dynasty', 'ok') + count(pr, 'dynasty', 'fail') >= 6, 'személyi uralom: van kísérlet');
  assert.equal(repeat(w, 'TKM', 20, 600, prep(true)).reduce((a, x) => a + kinds(x.h, 'dynasty').length, 0), 0, 'valós személyről a szimuláció nem állítja, hogy uralkodóvá kiáltja ki magát');
});

test('A játszott országban a réteg csak figyel: a koronát vezeti, eljárást nem indít', () => {
  const w = world('játszott-a', 'SWE'), c = w.countries.SWE, C = conOf(w, c); crownTo(w, c, 0.3);
  for (let m = 0; m < 360; m++) { w.day += 30; stepConstitution(w, c); }
  assert.ok(C.cl !== undefined && C.cl < 0.6); assert.equal(C.pr, undefined); assert.equal(C.h.length, 0, 'a játszott országban a réteg nem vált trónt és nem indít eljárást'); assert.equal(c.pol!.form, 'monarchy'); assert.ok(crownOf(w, 'SWE'));
  // a játszott ország trónváltását a saját intézményi kódja végzi; a réteg észleli, és a közös korona többi országában is érvényesíti (ugyanaz a kitalált uralkodó)
  const g = world('játszott-b', 'GBR'), uk = g.countries.GBR, K = conOf(g, uk); for (const id of ['AUS', 'JAM']) conOf(g, g.countries[id]);
  g.day += 30; stepConstitution(g, uk); assert.equal(K.h.length, 0); const cl0 = g.countries.JAM.pol!.con!.cl!;
  const heir = Object.values(g.nation.actors).find((a) => a.active && a.id !== g.nation.president.actor)!; g.day += 30; g.nation.president = { actor: heir.id, since: g.day - 3, until: g.day + 99999 }; stepConstitution(g, uk);
  assert.equal(kinds(K.h, 'throne').length, 1); reasoned(K.h); assert.equal(uk.pol!.log.filter((e) => e.k === 'throne').length, 0, 'a játszott országban a hírt a saját intézményi kódja adja');
  for (const id of ['AUS', 'JAM']) { const x = g.countries[id]; assert.equal(kinds(x.pol!.con!.h, 'throne').length, 1, id); assert.ok([x.head, x.leader].includes(heir.name), `${id}: az új uralkodó ugyanaz a kitalált szereplő`); assert.ok(!x.headQ || x.head !== heir.name); }
  assert.notEqual(g.countries.JAM.pol!.con!.cl, cl0); g.day += 30; stepConstitution(g, uk); assert.equal(kinds(K.h, 'throne').length, 1, 'egy trónváltás egyszer számít');
});

test('Hosszú futás: a váltás után a választások, a kormányalakítás és az államfőválasztás évtizedekig működik (országmodulokkal is); régi mentés betölthető', () => {
  let w = world('hosszú-a', 'HUN'); const size = w.nation.mps.length, t0 = w.day, ALL = ['GBR', 'JPN', 'NZL', 'DEU', 'ITA', 'BGR', 'USA', 'FRA', 'BRA'], sys0 = Object.fromEntries(ALL.map((id) => [id, w.countries[id].inst.system]));
  // a váltások a futás elején, ugyanazzal a kóddal, mint a döntés utáni siker: köztársaság (GBR, JPN, NZL), elnöki rendszer (DEU, ITA, BGR), parlamentáris rendszer (USA, FRA, BRA)
  for (const id of ['GBR', 'JPN', 'NZL']) enact(w, w.countries[id], 'republic', ['teszt: államforma-váltás']);
  for (const id of ['DEU', 'ITA', 'BGR']) enact(w, w.countries[id], 'presidential', ['teszt: áttérés elnöki rendszerre']);
  for (const id of ['USA', 'FRA', 'BRA']) enact(w, w.countries[id], 'parliamentary', ['teszt: áttérés parlamentáris rendszerre']);
  for (const id of ['GBR', 'JPN', 'NZL']) { const c = w.countries[id]; assert.equal(c.pol!.form, 'republic'); assert.equal(c.inst.system, 'parliamentary'); assert.ok(c.head && !c.headQ); if (c.inst.rules) assert.equal(c.inst.rules.head.by, 'assembly'); }
  for (const id of ALL) { const v = constitutionOf(w, id)!; assert.ok(v.changed && v.events.some((e) => e.r === 'ok'), `${id}: a váltás az alkotmánytörténetben`); assert.equal(v.system0, sys0[id]); }
  for (const id of ['DEU', 'ITA']) { const R = w.countries[id].inst.rules!; assert.equal(R.cal.early, 'none'); assert.equal(R.gov.cohab, false); assert.equal(w.countries[id].headUntil, undefined); }
  assert.equal(w.countries.USA.inst.rules!.head.by, 'assembly'); assert.equal(w.countries.FRA.inst.rules!.gov.cohab, false);
  const run = (days: number): void => { const end = w.day + days; while (w.day < end) tick(w); };
  run(12 * 365);
  // régi mentés: az alkotmányos réteg mezői hiányoznak; a betöltött játék folytatható, a mezők az első hónapban pótlódnak
  w = JSON.parse(JSON.stringify(w)) as World; for (const c of Object.values(w.countries)) delete c.pol!.con;
  run(12 * 365);
  for (const c of Object.values(w.countries)) if (ROW.get(c.id)?.sov && c.id !== 'VAT') { const C = c.pol!.con; assert.ok(C, `${c.id}: az alkotmányos állapot nem pótlódott`); reasoned(C.h); if (c.pol!.form === 'monarchy') assert.ok(Number.isFinite(C.cl), `${c.id}: korona`); else assert.equal(C.cl, undefined, c.id); }
  const rows = (id: string, kind: string): number => (w.archive?.[id] ?? []).filter((r) => r.kind === kind && r.sim && r.day > t0).length;
  for (const id of ALL) { const c = w.countries[id], P = c.pol!;
    assert.ok(w.day - c.lastElection < 6.2 * 365, `${id}: utolsó választás ${Math.round((w.day - c.lastElection) / 365)} éve`); assert.ok(c.nextElection > w.day - 40, `${id}: elmaradt választás`);
    if (!P.junta && P.regime < 4) assert.ok(c.parties.some((p) => p.inGov), `${id}: nincs kormánypárt`);
    assert.ok(Math.abs(c.parties.reduce((a, p) => a + p.support, 0) - 1) < 0.02, `${id}: támogatottságok összege`);
    if (c.inst.rules) assert.ok(rows(id, 'lower') >= 4, `${id}: ${rows(id, 'lower')} alsóházi választás 24 év alatt`); }
  // köztársasággá vált és parlamentáris rendszerre áttért országok: a parlament rendszeresen államfőt választ; az államfő kitalált szereplő
  for (const id of ['GBR', 'JPN', 'NZL', 'USA', 'FRA', 'BRA']) { const c = w.countries[id]; if (c.inst.system !== 'parliamentary' || c.pol!.form !== 'republic') continue; // közben a szimuláció maga is változtathatott
    assert.ok(rows(id, 'head') >= 3, `${id}: ${rows(id, 'head')} államfőválasztás 24 év alatt`); assert.ok(c.head && !c.headQ, `${id}: államfő`); assert.ok(c.headUntil! > w.day - 45, `${id}: lejárt államfői megbízatás`); }
  // elnöki rendszerre áttért országok: nincs külön államfőválasztás, a kormány egypárti, előrehozott választás nincs
  for (const id of ['DEU', 'ITA', 'BGR']) { const c = w.countries[id]; if (c.inst.system !== 'presidential') continue;
    assert.equal(rows(id, 'head'), 0, `${id}: külön államfőválasztás elnöki rendszerben`); /* az elnök pártja kisebb partnerekkel kormányozhat együtt (a kezdőnapi adatok szerint 39 elnöki rendszerből 20-ban koalíció kormányoz), a nála nagyobb párt nem tagja a kormánynak */ if (!c.pol!.junta && c.pol!.regime < 4) { const g = c.parties.filter((p) => p.inGov).map((p) => p.seats).sort((a, b) => b - a); assert.ok(g.length >= 1, `${id}: nincs kormánypárt`); assert.ok(g.length === 1 || g[1] < g[0], `${id}: a partner nem kisebb az elnök pártjánál`); } assert.equal(c.head, undefined); }
  assert.ok(ALL.filter((id) => w.countries[id].inst.system !== sys0[id]).length >= 7, 'a váltások többsége 24 év múlva is érvényben van');
  assert.deepEqual(audit(w, w.nation.mps.length === size ? size : w.nation.mps.length), [], 'a játszott ország szerkezete ép');
  // a világ többi része: minden alkotmányos eseménynek van oka és következménye; az országok túlnyomó többségének alkotmánya változatlan
  const all = worldConstitution(w); reasoned(all); const touched = new Set(all.filter((e) => e.r === 'ok' || e.r === 'ext').map((e) => e.c));
  assert.ok(touched.size < 40, `${touched.size} országban változott az alkotmány 24 év alatt`);
});
