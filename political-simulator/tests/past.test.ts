/**
 * A múlt képernyői (világkrónika, személyi lapok, archívum, választások listája): mi áll dokumentumként, mi szimulációként, és mire nincs adat.
 * Minden eset egy korábban valóban megjelent hibás állítás; a világok frissek vagy kézzel beállított naplójúak, hosszú futás nélkül.
 */
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test'; import assert from 'node:assert/strict';
registerHooks({ load: (url, ctx, next) => (/\.(png|webp|woff2|css)$/.test(url) ? { format: 'module', source: 'export default ""', shortCircuit: true } : next(url, ctx)) });
const { newGame } = await import('../src/game/newgame.ts');
const { exec } = await import('../src/game/commands.ts');
const { dayOf, fmtDate } = await import('../src/core/calendar.ts');
const P = await import('../src/people/life.ts');
const { HU } = await import('../src/people/db.ts');
const C = await import('../src/world/chronicle.ts');
const { turnoutKnown } = await import('../src/world/election-src.ts');
const { POSTS } = await import('../src/gov/policies.ts');
const { panelBody } = await import('../src/ui/s-chron-panel.ts');
const { archive } = await import('../src/ui/s-media.ts');
const { elections } = await import('../src/ui/s-elect.ts');
const { careerView, foreignPage, pathView, personTab, span } = await import('../src/ui/s-person.ts');
const { shownCountry, paintGlobe, past } = await import('../src/ui/globeview.ts');
const { run } = await import('../src/ui/chief.ts');
const { provLine } = await import('../src/ui/blocks.ts');
import type { Chron, World } from '../src/world/types.ts';
import type { App } from '../src/app/app.ts';

type N = { t: string; p: Record<string, unknown>; c: unknown[] };
const all = (v: unknown, out: N[] = []): N[] => { if (Array.isArray(v)) v.forEach((x) => all(x, out)); else if (v && typeof v === 'object' && 'c' in v) { out.push(v as N); all((v as N).c, out); } return out; };
const text = (v: unknown): string => (Array.isArray(v) ? v.map(text).join(' ') : v && typeof v === 'object' ? text((v as N).c) : v === null || v === undefined || v === false ? '' : String(v)).replace(/\s+/g, ' ');
const cls = (v: unknown, c: string): N[] => all(v).filter((n) => String(n.p?.class ?? '').split(' ').includes(c));
const game = (country: string, mode: 'observer' | 'sandbox' = 'observer'): World => newGame({ seed: 'mult-1', mode, country });
/** a felület nélkül is hívható alkalmazás: a képernyők innen olvassák az állapotot, a léptetést feljegyzi */
function appOf(w: World, ui: Record<string, unknown> = {}): App & { went: [string, Record<string, unknown> | undefined][] } {
  const went: [string, Record<string, unknown> | undefined][] = [];
  const a = { w, ui, went, screen: 'chronicle', panel: 'open', theme: 'dark', saves: [], settings: {}, stage: { quality: 'off' }, meta: { shows: [], name: 'x' }, chat: [], v: (k: string, d: unknown) => ui[k] ?? d, set: (k: string, v: unknown) => { ui[k] = v; }, redraw: () => {}, toast: () => {}, onScreen: () => {}, do: (c: Parameters<typeof exec>[1]) => exec(w, c), go: (to: string, sub?: Record<string, unknown>) => { went.push([to, sub]); Object.assign(ui, sub ?? {}); a.screen = to; } };
  return a as unknown as ReturnType<typeof appOf>;
}
const panel = (w: World, y: number, tab = 'year', a = appOf(w)): unknown => panelBody({ a, w, H: C.historyOf(w), y, tab, go: () => {}, set: () => {} });
const GBR = game('GBR'), HUN = game('HUN');

// ---------- kormányok ----------
test('kitalált kezdőnapi kormányfő nem dokumentum: a játék kezdő állapota, hivatalba lépési nap nélkül; a valós kormányfőé dokumentált', () => {
  for (const w of [GBR, game('FRA'), game('DEU'), game('NLD')]) {
    const [g] = C.govList(w); assert.equal(g.src, 'sim', w.focus); assert.equal(g.seed, true); assert.equal(g.since, w.start, 'a választás napja nem a kormány kezdete'); assert.equal(g.pms[0].src, 'sim'); assert.equal(g.pms[0].real, false); assert.equal(C.pmList(w)[0].src, 'sim');
    assert.ok(!C.marksOf(w).some((m) => m.k === 'gov'), 'a kezdő állapot nem kormányalakulás'); assert.ok(!C.historyOf(w).years.some((y) => y.src === 'doc' && y.has.includes('gov')));
  }
  const [h] = C.govList(HUN); assert.equal(h.src, 'doc'); assert.equal(h.seed, undefined); assert.ok(h.since < HUN.start); assert.equal(h.pms[0].real, true); assert.equal(C.marksOf(HUN).find((m) => m.k === 'gov')!.src, 'doc');
});
test('krónika: a kezdőév előtti brit évben nincs kitalált kormányfő, a kezdőévben a jelvénye szimuláció', () => {
  const pm = C.govList(GBR)[0].pm; assert.ok(!text(panel(GBR, 2024)).includes(pm)); const t = panel(GBR, 2027), li = cls(t, 'chg'); assert.equal(li.length, 1); assert.match(text(li), new RegExp(`${pm}.*a játék kezdő állapota, kitalált kormányfő.*a kezdőnapon már hivatalban.*szimuláció`)); assert.ok(!text(li).includes('dokumentált')); assert.ok(!text(li).includes('2024'));
  assert.match(text(cls(panel(HUN, 2026), 'chg')), /dokumentált/);
});
test('az államfő sora is kitalált személynél a játék kezdő állapota', () => { const [x] = C.headList(GBR), [y] = C.headList(HUN); assert.equal(x.src, 'sim'); assert.equal(x.seed, true); assert.equal(y.src, 'doc'); assert.equal(y.real, true); });
/** a dokumentált kormányfőt a cikluson belül kitalált utód váltja, majd új kormány alakul */
function changed(): { w: World; real: string; next: string } {
  const w = game('HUN'), n = w.nation, g = n.government!, pm = n.actors[g.pm], b = Object.values(n.actors).find((a) => !a.q && a.active && a.kind !== 'institution')!, s = w.start;
  n.chron = [{ day: s + 300, kind: 'pm', text: `${b.name} az új kormányfő, elődje ${pm.name}`, actors: [b.id, pm.id] }, { day: s + 900, kind: 'gov', text: `Megalakult ${b.name} kormánya: TISZA`, actors: [b.id], party: g.parties[0] }];
  n.govs = [{ no: 1, pm: b.name, actor: b.id, parties: ['Tisza'], since: g.since, until: s + 900 }]; n.government = { ...g, no: 2, pm: b.id, since: s + 900 }; w.day = s + 1000; return { w, real: pm.name, next: b.name };
}
test('archívum: a cikluson belül leváltott dokumentált kormányfő kormánya dokumentált marad, mindkét kormányfővel', () => {
  const { w, real, next } = changed(), li = cls(archive(appOf(w, { 'tab.archive': 'gov' })).body, 'li').map(text); assert.equal(li.length, 2);
  assert.match(li[1], new RegExp(`^ ?${real} → ${next} kormánya dokumentált`)); assert.match(li[0], new RegExp(`^ ?${next} kormánya szimuláció`)); assert.equal(C.pmNames(C.govList(w)[0]), `${real} → ${next}`);
});
/** a kezdőnapi kormányfő a választás után új kormányt alakít, és abban a ciklusban váltják le; utána az utód kormánya következik */
function again(country: string): { w: World; pm: string; next: string } {
  const w = game(country), n = w.nation, g = n.government!, pm = n.actors[g.pm], b = Object.values(n.actors).find((a) => !a.q && a.active && a.kind !== 'institution' && a.id !== pm.id)!, s = w.start, short = [n.parties.find((p) => p.id === g.parties[0])!.short], gov = (day: number, who: typeof b): Chron => ({ day, kind: 'gov', text: `Megalakult ${who.name} kormánya: ${short[0]}`, actors: [who.id], party: g.parties[0] });
  n.chron = [gov(s + 1200, pm), { day: s + 1900, kind: 'pm', text: `${b.name} az új kormányfő, elődje ${pm.name}`, actors: [b.id, pm.id] }, gov(s + 2600, b)];
  n.govs = [{ no: 1, pm: pm.name, actor: pm.id, parties: short, since: g.since, until: s + 1200 }, { no: 2, pm: b.name, actor: b.id, parties: short, since: s + 1200, until: s + 2600 }]; n.government = { ...g, no: 3, pm: b.id, since: s + 2600 }; w.day = s + 2900; return { w, pm: pm.name, next: b.name };
}
test('az újraválasztott dokumentált kormányfő új kormánya szimuláció: krónika, időrend és archívum', () => {
  const { w, pm, next } = again('HUN'), G = C.govList(w), y = 2031; assert.deepEqual(G.map((g) => [g.src, g.pms.map((p) => [p.name, p.src, p.since - w.start, p.seed])]), [['doc', [[pm, 'doc', G[0].since - w.start, undefined]]], ['sim', [[pm, 'sim', 1200, undefined], [next, 'sim', 1900, undefined]]], ['sim', [[next, 'sim', 2600, undefined]]]]); assert.equal(G[1].pms[0].real, true);
  const li = cls(panel(w, y), 'chg'); assert.equal(li.length, 1); assert.match(text(li), new RegExp(`^ ?${pm}.*szimuláció ?$`)); assert.ok(!text(li).includes('dokumentált')); assert.match(text(cls(panel(w, 2028), 'chg')), /dokumentált/);
  assert.deepEqual(cls(panel(w, y, 'time'), 'chg').map((x) => [text(x).includes('dokumentált'), text(x).includes('szimuláció')]), [[false, true], [false, true], [true, false]], 'legújabb elöl');
  const ar = cls(archive(appOf(w, { 'tab.archive': 'gov' })).body, 'li').map(text); assert.ok(ar[1].includes(`${pm} → ${next} kormánya szimuláció`), ar[1]); assert.ok(!ar[1].includes('dokumentált'), ar[1]); assert.equal(cls(archive(appOf(w, { 'tab.archive': 'gov' })).body, 'doc').length, 1, 'csak az első kormány jelvénye dokumentált');
});
test('a kitalált kezdőnapi kormányfő második kormánya a megalakulása napján kezdődik, nem a kezdőnapon', () => {
  const { w, pm, next } = again('GBR'), G = C.govList(w); assert.equal(G[0].seed, true); assert.equal(G[1].seed, undefined); assert.ok(G.slice(1).every((g) => g.pms.every((p) => !p.seed && p.src === 'sim' && p.since >= g.since)));
  const ar = cls(archive(appOf(w, { 'tab.archive': 'gov' })).body, 'li').map(text); assert.ok(ar[1].includes(`${pm} → ${next}`)); assert.ok(!ar[1].includes('a kezdőnaptól'), ar[1]); assert.ok(ar[1].includes(`${pm}: ${fmtDate(w.start + 1200, 'hu', true)} – ${fmtDate(w.start + 1900, 'hu', true)}`), ar[1]); assert.match(ar[2], /a kezdőnapon már hivatalban/);
});

// ---------- választások ----------
test('a külföldi kezdő jegyzőkönyv helykitöltő részvétele nem jelenik meg; a becsült mandátum nem dokumentált', () => {
  const ARG = game('ARG'), eb = GBR.nation.elections[0], ea = ARG.nation.elections[0]; assert.equal(eb.turnout, 0.64); assert.equal(turnoutKnown(eb), false); assert.equal(turnoutKnown(HUN.nation.elections.find((e) => e.valid > 0)!), true); assert.equal(turnoutKnown({ turnout: 0.5, valid: 0, simulated: true }), true);
  const b = text(cls(panel(GBR, 2024), 'che')), a = text(cls(panel(ARG, 2025), 'che')); assert.match(b, /dokumentált/); assert.match(b, /részvétel: nincs adat/); assert.ok(!b.includes('64%')); assert.ok(!a.includes('64%')); assert.match(a, /becslés/); assert.ok(!/dokumentált(?! eredmények)/.test(a), a);
  const list = (w: World): string => text(elections(appOf(w)).body); assert.match(list(GBR), /dokumentált eredmény · részvétel: nincs adat/); assert.match(list(ARG), /becsült kiinduló adat · részvétel: nincs adat/); for (const w of [GBR, ARG]) assert.ok(!list(w).includes('64%')); void ea;
  assert.match(C.marksOf(ARG).find((m) => m.k === 'el')!.t, /becsült adat/);
});
test('ahol a választás napja nincs betöltve, a jegyzőkönyv nem kerül évhez a krónikában', () => { const w = game('GNB'), y = 2025; assert.equal(w.nation.elections.length, 1); assert.deepEqual(C.datedElections(w), []); assert.ok(!C.historyOf(w).years.some((q) => q.has.includes('elect'))); assert.equal(cls(panel(w, y), 'che').length, 0); });
test('naptár: ahol a választás napja nincs betöltve, a helykitöltő nap helyén ez áll; a szimulált választásé megjelenik', () => {
  const w = game('GNB'), e = w.nation.elections[0], list = (): string => { const t = text(elections(appOf(w)).body); return t.slice(t.indexOf('Legutóbbi választások')); }; assert.match(list(), /Parlamenti választás, a napja nincs betöltve dokumentált eredmény/); assert.ok(!list().includes(fmtDate(e.day, 'hu', true)), list());
  w.nation.elections.push({ ...e, id: 'uj', day: w.start + 500, simulated: true }); w.day = w.start + 600; assert.ok(list().includes(`Parlamenti választás, ${fmtDate(w.start + 500, 'hu', true)} szimulált eredmény`), list()); assert.match(text(elections(appOf(GBR)).body), /Parlamenti választás, 2024\. 07\. 04\. dokumentált eredmény/);
});
test('a krónika „Részletes eredmény” gombja tiszta lappal nyitja a választást', () => {
  const a = appOf(HUN, { 'el.step': 9, 'el.tab': 'list', 'el.party': 'X', elId: 'masik' }), b = all(panel(HUN, 2026, 'year', a)).find((n) => n.t === 'button' && text(n).includes('Részletes eredmény'))!; (b.p.onclick as () => void)();
  assert.equal(a.ui['el.step'], undefined); assert.equal(a.ui['el.party'], undefined); assert.equal(a.ui['el.tab'], 'sum'); assert.equal(a.ui.elId, HUN.nation.elections.find((e) => e.day >= dayOf(2026, 1, 1) && e.day < HUN.start)!.id);
});

test('külföldi vezető lapján a becsült kezdő összetétel nem dokumentált, a levezetett kormányoldal becslés', () => {
  const row = (c: string): string => { const E = HUN.countries[c].elite!, fl = `${c}|${E.hog}`, a = appOf(HUN, { 'ppl.for': 'f|' + fl, 'ppl.tab': 'pol' }); return text(cls(foreignPage(a, fl)!.body, 'pvl')[0]); }; assert.match(row('ZAF'), /becslés$/); assert.match(row('ZWE'), /kormányoldal \(becslés\): .*dokumentált$/);
  /* a folytonos bal oldali vonal csak a dokumentált adaté */ const line = (c: string): unknown => { const E = HUN.countries[c].elite!, fl = `${c}|${E.hog}`; return cls(foreignPage(appOf(HUN, { 'ppl.for': 'f|' + fl, 'ppl.tab': 'pol' }), fl)!.body, 'pvl')[0].p.class; }; assert.equal(line('ZAF'), 'pvl none'); assert.equal(line('ZWE'), 'pvl'); assert.equal(provLine('sim'), 'pvl sim');
  assert.match(readFileSync(new URL('../src/ui/css/person.css', import.meta.url), 'utf8'), /\.pvl\.none\{border-left:[^}]*dotted/);
});

// ---------- dokumentált tisztségek vége ----------
test('a forrásban lezáratlan, de nem igazolt tisztség vége nincs adat; az igazolt a kezdőnapon is tartott', () => {
  const of = (n: string): ReturnType<typeof P.docStations> => P.docStations(HUN, HU.people.find((p) => p.n === n)!), r = of('Rétvári Bence'), sec = r.find((s) => s.t.includes('államtitkár (Emberi'))!; assert.ok(sec); assert.equal(sec.to, null); assert.equal(sec.open, undefined); assert.match(span(sec), /vége: nincs adat a forrásban$/);
  assert.ok(r.find((s) => s.k === 'mp' && s.open), 'az ülésező Országgyűlés tagja'); assert.ok(r.find((s) => s.k === 'lead' && s.open), 'a játékban szereplő párthoz tartozó pártelnök'); const pm = of('Magyar Péter').find((s) => s.k === 'pm')!; assert.equal(pm.open, true); assert.match(span(pm), /a kezdőnapon is tartott$/);
  for (const p of HU.people) for (const s of P.docStations(HUN, p)) if (s.k === 'oth' && s.open && !/Nemzeti Bank|ügyész|Alkotmánybíróság|Számvevőszék|Országgyűlés elnöke/.test(s.t)) assert.ok(p.o.some((x) => x[2] && x[2] > '2027-01-01'), `${p.n}: ${s.t}`);
  const v = careerView(HUN, r), tr = all(v).filter((n) => n.t === 's'); assert.ok(tr.length >= 1, 'a nem ismert végű tisztségnek csak a kezdete látszik'); assert.match(text(v), /a végéről nincs adat/);
  const solo = P.careerLine([sec], HUN.day)!; assert.equal(solo.lanes.length, 1); assert.equal(P.tally([sec], HUN.day)[0].doc, 0); assert.equal(P.tally([sec], HUN.day)[0].gap, true);
});
test('külföldi vezető: a forrásban lezáratlan korábbi tisztség nem tart a kezdőnapon, ha akkor más viselte', () => {
  const c = HUN.countries.BGR, l = P.foreignLife(HUN, 'BGR', c.elite!.hog!); assert.equal(c.leader, c.elite!.p[c.elite!.hog!].name); const head = l.find((s) => s.k === 'head' && s.src === 'doc')!; assert.ok(head, 'korábban államfő volt'); assert.equal(head.to, null); assert.equal(head.open, undefined); assert.equal(l.find((s) => s.k === 'pm' && s.src === 'doc')!.open, true);
});

// ---------- miniszterek, pártelnökök ----------
const MIN = (w: World, post: string): string => POSTS[w.nation.government!.ministers.find((m) => m.post === post)!.post as keyof typeof POSTS];
test('miniszter: azonos vezető pártú újraalakítás nem zárja le és nem kettőzi a megbízatást; bejegyzés nélküli cserénél nincs kitalált nap', () => {
  const w = game('HUN'), n = w.nation, g = n.government!, s = w.start, lead = g.parties[0], other = n.parties.find((p) => p.active && p.id !== lead && !p.rest)!.id, ids = Object.values(n.actors).filter((a) => a.active && a.id !== g.pm && !g.ministers.some((m) => m.actor === a.id)).slice(0, 6).map((a) => a.id), [a, b, c, d, e, f] = ids, nm = (i: string): string => n.actors[i].name;
  const old = (post: string): string => g.ministers.find((m) => m.post === post)!.actor, cul0 = old('culture'), T = { def: MIN(w, 'defence'), cul: MIN(w, 'culture'), fin: MIN(w, 'finance'), agr: MIN(w, 'agriculture') }, ch = (day: number, post: string, x: string, y: string): Chron => ({ day, kind: 'minister', text: `${post}: ${nm(x)} váltja ${nm(y)} minisztert`, actors: [x, y], party: lead });
  const gov = (day: number, party: string): Chron => ({ day, kind: 'gov', text: `Megalakult ${nm(g.pm)} kormánya: X`, actors: [g.pm], party });
  n.chron = [ch(s + 100, T.def, a, old('defence')), gov(s + 500, lead), ch(s + 700, T.cul, b, cul0), ch(s + 800, T.fin, c, d), gov(s + 1000, lead), ch(s + 1100, T.fin, e, f), gov(s + 1500, other), gov(s + 2000, other)];
  g.ministers = [{ ...g.ministers[0], post: 'agriculture', actor: a, since: s + 1700 }]; n.chron.splice(7, 0, ch(s + 1700, T.agr, a, c)); w.day = s + 2500;
  const min = (id: string): (string | number | boolean | null)[][] => P.officesOf(w).min.filter((x) => x.id === id).map((x) => [x.post, x.from === null ? null : x.from - s, x.to === null ? null : x.to - s, x.now, !!x.late, !!x.held]);
  assert.deepEqual(min(a), [[T.def, 100, 1500, false, true, false], [T.agr, 1700, null, true, false, false]], 'a két újraalakítás után nem dönthető el, meddig maradt; a mai megbízatás egyszer szerepel, a kezdő nappal');
  assert.deepEqual(min(cul0).filter((x) => x[0] === T.cul), [[T.cul, null, 700, false, false, false]], 'az újraalakítás óta nem tudni, mikor kezdte'); assert.deepEqual(min(d), [[T.fin, null, 800, false, false, false]]);
  assert.deepEqual(min(c).filter((x) => x[0] === T.fin), [[T.fin, 800, 1000, false, true, false]]); assert.deepEqual(min(f), [[T.fin, 1000, 1100, false, false, false]], 'egyetlen szóba jövő nap: az újraalakításé'); assert.deepEqual(min(e), [[T.fin, 1100, 1500, false, false, false]], 'más vezető párt: a kormány minden tárcája aznap véget ér');
  const first = game('HUN'), m0 = first.nation.government!.ministers[0]; first.day += 400; first.nation.chron = [gov(first.start + 200, lead)]; assert.deepEqual(P.officesOf(first).min.filter((x) => x.id === m0.actor && x.post === POSTS[m0.post as keyof typeof POSTS]).map((x) => [x.from, x.held, x.now]), [[first.start, true, true]]);
});
test('pártelnök: a párt irányváltásának bejegyzése nem vezetőváltás', () => {
  const w = game('HUN'), n = w.nation, p = n.parties.find((x) => x.active && n.actors[x.leader])!; n.chron = [{ day: w.start + 30, kind: 'leader', text: `${p.short} irányváltása: mérsékelt közép → mérsékelt jobbközép`, party: p.id }]; w.day = w.start + 800; const l = P.simStations(w, p.leader).filter((s) => s.k === 'lead'); assert.equal(l.length, 1); assert.equal(l[0].now, true); assert.equal(l[0].held, true);
  const q = Object.values(n.actors).find((x) => !x.q && x.active && x.id !== p.leader)!, was = p.leader; n.chron.push({ day: w.start + 400, kind: 'leader', text: `${p.short}: ${q.name} az új pártelnök, elődje ${n.actors[was].name}`, party: p.id, actors: [q.id, was] }); p.leader = q.id; assert.deepEqual(P.simStations(w, was).filter((s) => s.k === 'lead').map((s) => [s.from, s.to]), [[w.start, w.start + 400]]);
});

// ---------- külföldi vezetők ----------
test('külföldi vezető: a később hivatalba lépett elnök, kormányfő és uralkodó nem „a kezdőnapon már hivatalban”', () => {
  const w = game('HUN'), s = w.start, B = w.countries.BRA, E = B.elite!, l = Object.values(E.p).filter((x) => !x.q && x.role === 'L'), a = l[0]; w.day = s + 1500; assert.ok(a.since <= s);
  E.hog = E.hos = a.id; a.car = [[s + 1400, 'G']]; B.leader = a.name; delete B.head; const st = P.foreignLife(w, 'BRA', a.id).filter((x) => x.k !== 'lead'); assert.deepEqual(st.map((x) => [x.k, x.from! - s, !!x.held, x.now]).sort(), [['head', 1400, false, true], ['pm', 1400, false, true]]);
  /* visszavonulás a kormányfői tisztség átadása előtt: egy megbízatás marad */ const b = l[1]; b.car = [[s + 900, 'G'], [s + 1200, 'l'], [s + 1200, 'X'], [s + 1230, 'g']]; b.role = 'X'; b.out = s + 1200; assert.deepEqual(P.foreignLife(w, 'BRA', b.id).filter((x) => x.k === 'pm').map((x) => [x.from! - s, x.to! - s]), [[900, 1230]]);
  const G = w.countries.GBR, F = G.elite!, k = Object.values(F.p).find((x) => !x.q)!, was = F.p[F.hos!]; k.role = 'H'; k.since = s - 600; delete k.car; F.hos = k.id; G.head = k.name; const from = (): unknown => P.foreignLife(w, 'GBR', k.id).filter((x) => x.k === 'head').map((x) => [x.from === null ? null : x.from - s, !!x.held]);
  assert.deepEqual(from(), [[null, false]], 'napló nélkül nincs adat a kezdetéről'); (G.pol!.con ??= { at: s, sf: ['', ''], h: [] }).h.push({ d: s + 1000, k: 'throne', r: 'throne', t: 'Trónváltás', why: [], fx: [`az új uralkodó (kitalált szereplő): ${k.name}`] }); assert.deepEqual(from(), [[1000, false]]);
  F.hos = was.id; const c = game('HUN').countries; for (const id of ['FRA', 'DEU', 'GBR', 'JPN']) assert.ok(c[id].elite!.hog);
});

// ---------- gyorsítótár, szövegek, kijelölés ----------
test('homokozó: a parancs után a krónika azonnal az új értékeket mutatja, a múltbeli évek pártneveivel együtt', () => {
  const w = game('HUN', 'sandbox'), y = 2027, p = w.nation.parties.find((x) => x.active)!; assert.ok(C.worldAt(w, y)!.home!.parties.some((x) => x.short === p.short)); C.worldAt(w, y);
  assert.ok(exec(w, { k: 'sandbox', s: { eco: { growth: 0.09, infl: 0.2 }, parties: [{ id: p.id, short: 'ÚjNév' }] } }).ok); const q = C.worldAt(w, y)!; assert.equal(q.countries.HUN.eco.growth!.v, w.countries.HUN.eco.growth); assert.ok(q.home!.parties.some((x) => x.short === 'ÚjNév'));
  assert.ok(exec(w, { k: 'sandbox', s: { eco: { growth: 0.01 } } }).ok); assert.equal(C.worldAt(w, y)!.countries.HUN.eco.growth!.v, w.countries.HUN.eco.growth);
});
test('szövegek: nincs kettős írásjel a dátum után, és nincs feloldatlan névelő', () => {
  const p = HUN.nation.parties.find((x) => x.ideo)!, X = p.ideo!, w = { ...HUN, day: HUN.start + 800 } as World, t = text(pathView(w, { short: p.short, ideo: { ...X, hist: [X.hist[0], [X.hist[0][0] + 365, ...X.hist[0].slice(1)]] } }, HUN.start, null)); assert.match(t, /tárolt pillanatkép/); assert.ok(!t.includes('..'), t);
  const b = game('HUN'); b.day = dayOf(2029, 3, 1); b.yb = { y0: 2028, c: [], p: [], l: {}, g: {}, r: [''], e: [] } as unknown as NonNullable<World['yb']>; const n = text(panel(b, 2029, 'trend')); assert.match(n, /első éve ebben a mentésben: 2028/); assert.ok(!n.includes('a(z)'));
});
test('kabinetfőnök: a „beszélj …” parancs a beszélgetés fülét nyitja meg', () => {
  const w = newGame({ seed: 'mult-2', mode: 'real', country: 'HUN', character: { name: 'Próba Klára', sex: 1, age: 41, focus: 'expert', issue: 'health' }, party: { id: 'TISZA' } }), a = appOf(w, { 'ppl.for': 'a|masik', 'ppl.tab': 'car' }); run(a, 'beszélj a Fidesz vezetőjével');
  const go = a.went.find((x) => x[0] === 'people')!; assert.ok(go, JSON.stringify(a.went)); assert.equal(personTab(a, 'a|' + String(go[1]!.actor)), 'talk');
});
test('a földgömb kijelölése mindig a látható képernyőé', () => {
  const a = appOf(HUN, { sel: 'DEU', 'ch.c': 'FRA' }), at = (s: string): unknown => { (a as { screen: string }).screen = s; return shownCountry(a); }; assert.deepEqual(['world', 'chronicle', 'country', 'more'].map(at), ['DEU', 'FRA', null, undefined]); a.ui.sel = ''; assert.equal(at('world'), null);
  /* a közös kifestő akkor is beállítja, ha a színezést más képernyő veszi át, adás alatt viszont nem nyúl hozzá */
  let got: unknown = 'régi'; const was = past.on; past.on = () => true; const S = { place: 'globe', globe: { ready: true, select: (c: unknown) => { got = c; }, marks: [], setArcs: () => {}, setColumns: () => {} } }; (a as unknown as { stage: unknown }).stage = S;
  try { (a as { screen: string }).screen = 'chronicle'; try { paintGlobe(a); } catch { /* a jelek rajza böngészőt kér */ } assert.equal(got, 'FRA'); S.place = 'tv'; got = 'ITA'; try { paintGlobe(a); } catch { /* ua. */ } assert.equal(got, 'ITA'); } finally { past.on = was; }
});
