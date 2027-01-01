/**
 * Mit mondhat ki a felület és a tévé egy választási jegyzőkönyvről és egy évszámról: a helykitöltő részvétel és nap nem adat, a becslés nem hivatalos eredmény,
 * az évszám toldaléka a kiejtést követi, és angol nyelven nem marad magyar tengely- vagy országnév a személyi lapokon.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test'; import assert from 'node:assert/strict';
registerHooks({ load: (url, ctx, next) => (/\.(png|webp|woff2|css)$/.test(url) ? { format: 'module', source: 'export default ""', shortCircuit: true } : next(url, ctx)) });
Object.assign(globalThis as Record<string, unknown>, { innerWidth: 1440, innerHeight: 860, document: { getElementById: () => null, querySelector: () => null, activeElement: null } });
const { newGame } = await import('../src/game/newgame.ts');
const { fmtDate, iso, ymd } = await import('../src/core/calendar.ts');
const { electionDay, govAnchored, homeAt, marksOf, officeDay, startNote } = await import('../src/world/chronicle.ts');
const { archiveOf } = await import('../src/world/archive.ts');
const { basisOf, turnoutKnown } = await import('../src/world/election-src.ts');
const { analysisProgram, resultGfx } = await import('../src/tv/rundown.ts');
const { cabinetGfx, govProgram } = await import('../src/tv/gov-show.ts');
const { govAt, spanOf } = await import('../src/tv/then.ts');
const { liveChart } = await import('../src/tv/live-gfx.ts');
const { seatsCompare } = await import('../src/tv/review-show.ts');
const { buildReveal } = await import('../src/politics/reveal.ts');
const { electionCentre } = await import('../src/ui/s-election.ts');
const { elections } = await import('../src/ui/s-elect.ts');
const { board, originWord } = await import('../src/ui/elect-board.ts');
const { party } = await import('../src/ui/s-party.ts');
const { country } = await import('../src/ui/s-world.ts');
const { gov } = await import('../src/ui/s-gov.ts');
const { ideo } = await import('../src/ui/s-ideo.ts');
const { docNote } = await import('../src/ui/usnight-cmp.ts');
const { foreignPage, pathView } = await import('../src/ui/s-person.ts');
const { archive } = await import('../src/ui/s-media.ts');
const { elitesOf } = await import('../src/polity/view.ts');
const { dimEnd, dimName } = await import('../src/ui/dim-names.ts');
const { DIM, DIMS } = await import('../src/polity/dims.ts');
const { graphOf } = await import('../src/net/graph.ts');
const { setLang } = await import('../src/i18n/ui.ts');
import type { App } from '../src/app/app.ts';
import type { ElectionRecord, World } from '../src/world/types.ts';

type N = { t: string; p: Record<string, unknown>; c: unknown[] };
const text = (v: unknown): string => (Array.isArray(v) ? v.map(text).join(' ') : v && typeof v === 'object' ? text((v as N).c) : v === null || v === undefined || v === false ? '' : String(v)).replace(/\s+/g, ' ');
const attrs = (v: unknown): string => (Array.isArray(v) ? v.map(attrs).join(' ') : v && typeof v === 'object' ? String((v as N).p?.['aria-label'] ?? '') + ' ' + attrs((v as N).c) : '');
const game = (country: string): World => newGame({ seed: 'jegyzo-1', mode: 'observer', country });
const app = (w: World, ui: Record<string, unknown> = {}): App => ({ w, ui, screen: 'elections', panel: 'open', theme: 'dark', saves: [], settings: {}, stage: { quality: 'off' }, meta: { shows: [], name: 'x' }, v: (k: string, d: unknown) => ui[k] ?? d, set: () => {}, redraw: () => {}, go: () => {} }) as unknown as App;
const english = <T>(f: () => T): T => { setLang('en'); try { return f(); } finally { setLang('hu'); } };
const GBR = game('GBR'), ARG = game('ARG'), GNB = game('GNB'), HUN = game('HUN'), first = (w: World): ElectionRecord => w.nation.elections[0];

test('tévétábla: a külföldi kezdőállapot helykitöltő részvétele „nincs adat”, a becsült mandátum nem „hivatalos”, a dokumentált igen', () => {
  const g = (w: World): ReturnType<typeof resultGfx> => resultGfx(w.nation, first(w), electionDay(w, first(w))) as never;
  const note = (w: World): string => (g(w) as { note: string }).note, doc = (w: World): unknown => (g(w) as { doc?: boolean }).doc; assert.ok(!turnoutKnown(first(GBR)));
  assert.equal(note(GBR), 'Részvétel: nincs adat · hivatalos eredmény'); assert.equal(doc(GBR), true); assert.equal(note(ARG), 'Részvétel: nincs adat · becsült kiinduló adat'); assert.equal(doc(ARG), undefined); assert.match(note(HUN), /^Részvétel \d+(,\d)?% · hivatalos eredmény$/);
  assert.match((g(GBR) as { title: string }).title, /^Mandátumok, 2024$/); assert.equal((g(GNB) as { title: string }).title, 'Mandátumok a legutóbbi választáson');
  const e = { ...first(GBR), list: { [GBR.nation.parties[0].id]: 0.6, [GBR.nation.parties[1].id]: 0.4 } }, R = buildReveal(GBR.nation, e), b = liveChart('bars', { R, e, from: 0, step: R.steps }, 99, GBR.nation) as { note: string }; assert.equal(b.note, 'részvétel: nincs adat · dokumentált eredmény');
});
test('összevetés: a keltezetlen és a becsült korábbi eredmény nem kap napot, illetve dokumentált jelölést', () => {
  const uj = (w: World): ElectionRecord => ({ ...first(w), id: 'uj', day: w.start + 400, simulated: true, turnout: 0.7, valid: 100, note: undefined }); const c = seatsCompare(uj(GNB), first(GNB), electionDay(GNB, first(GNB))) as { a: string; docA?: boolean; note: string }; assert.equal(c.a, 'a legutóbbi választás'); assert.equal(c.docA, true);
  const d = seatsCompare(uj(ARG), first(ARG)) as { docA?: boolean; note: string }; assert.equal(d.docA, false); assert.match(d.note, /becsült kiinduló adat/); assert.equal(basisOf(first(ARG)), 'est'); assert.equal(originWord(first(ARG)), 'becslés');
});
test('választási központ, eredménytábla és párt lapja: a be nem töltött választási nap helyén ez áll, a helykitöltő nap sehol', () => {
  const w = structuredClone(GNB), n = w.nation, e0 = n.elections[0], P = n.parties[0].id, bad = [fmtDate(e0.day, 'hu', true), fmtDate(e0.day), String(ymd(e0.day).y)]; n.elections.push({ ...e0, id: 'uj', day: w.start + 400, simulated: true, turnout: 0.6, valid: 10, list: { [P]: 0.5 }, note: undefined }); e0.list = { [P]: 0.4 }; w.day = w.start + 500;
  for (const ui of [{}, { elId: 'e0', 'tab.elections': 'res' }, { elId: 'e0', 'tab.elections': 'res', 'el.tab': 'list' }, { elId: 'uj', 'tab.elections': 'res', 'el.tab': 'cmp' }, { elId: 'uj', 'tab.elections': 'res', 'el.tab': 'cmp', 'el.cmpT': true }, { elId: 'uj', 'tab.elections': 'res' }]) { const t = text(electionCentre(app(w, ui))).replace(startNote(w, e0)!, '') /* a forrásolt megjegyzés valódi évszámokat mond */; assert.match(t, /a napja nincs betöltve/, JSON.stringify(ui)); for (const b of bad) assert.ok(!t.includes(b), `${b}: ${JSON.stringify(ui)}`); }
  const b = text(board(app(w, { elId: 'e0', 'tab.elections': 'res' }))); assert.match(b, /Parlamenti választás, a napja nincs betöltve/); const p = text(party(app(w, { partySel: P })).body); assert.match(p, /Választások a napja nincs betöltve|a napja nincs betöltve/); assert.ok(!p.includes(bad[0])); assert.ok(p.includes(fmtDate(w.start + 400, 'hu', true)));
  assert.match(english(() => text(electionCentre(app(w, {})))), /General election, date not loaded/); assert.match(text(electionCentre(app(GBR, {}))), /részvétel: nincs adat/);
});
test('a kezdőállapot választásának napja a betöltött összetételé, nem a motor tárolt horgonya vagy egy be nem töltött eredményű újabb választásé', () => {
  for (const [id, want] of [['ESP', '2023-07-23'], ['AFG', '2018-10-21'], ['KWT', '2024-04-04'], ['MMR', '2020-11-08'], ['GBR', '2024-07-04'], ['GNB', null], ['HUN', '2026-04-12']] as const) {
    const w = { GBR, GNB, HUN }[id as 'GBR'] ?? game(id), e = first(w), d = electionDay(w, e); assert.equal(d === null ? null : iso(d), want, id); if (id === 'GNB') continue;
    assert.equal(archiveOf(w, id)[0].day, d, `${id}: az archívum kezdő sora ugyanezt a napot mondja`); const y = ymd(d!).y, g = resultGfx(w.nation, e, d) as { title: string }; assert.equal(g.title, `Mandátumok, ${y}`);
    assert.ok(homeAt(w, y)!.elections.includes(e), `${id}: a krónikában a saját évéhez tartozik`); assert.ok(marksOf(w).some((m) => m.k === 'el' && m.d === d)); if (e.day === d) continue;
    const shown = (ui: Record<string, unknown>): string => text(electionCentre(app(w, ui))), bad = [fmtDate(e.day), fmtDate(e.day, 'hu', true)]; assert.deepEqual(homeAt(w, ymd(e.day).y)?.elections ?? [], []); assert.ok(!marksOf(w).some((m) => m.k === 'el' && m.d === e.day));
    assert.ok(shown({}).includes(fmtDate(d!, 'hu', true))); assert.ok(shown({ elId: 'e0', 'tab.elections': 'res' }).includes(fmtDate(d!))); for (const t of [shown({}), shown({ elId: 'e0', 'tab.elections': 'res' }), text(elections(app(w)).body)]) for (const b of bad) assert.ok(!t.includes(b), `${id}: ${b}`);
  }
  const ESP = game('ESP'), e = first(ESP), t = text(electionCentre(app(ESP, { elId: 'e0', 'tab.elections': 'res' }))); assert.match(t, /Elavult összetétel: 2026\. november 29-én előrehozott választást tartottak, az eredménye nincs betöltve/); assert.equal(startNote(GBR, first(GBR)), null); assert.equal(startNote(HUN, first(HUN)), null);
  /* régi mentés: a kezdő sor a betöltéskori, már szimulált állapot */ ESP.archive = { ESP: [{ ...archiveOf(ESP, 'ESP')[0], day: ESP.start + 900, sim: true }] }; assert.equal(iso(electionDay(ESP, e)!), '2023-07-23'); assert.equal(electionDay(ESP, { ...e, simulated: true, day: 5 }), 5);
});
test('Súlypont: a választáskori mandátumok táblája becslésnél nem dokumentált jelölésű, ismeretlen napnál nem ír dátumot', () => {
  const table = (src: World): { text: string; g: { a: string; docA?: boolean; note: string } } => { const w = structuredClone(src), m = w.nation.mps, p = m[0].party, q = m.find((x) => x.party !== p)!.party; m[0].party = q; return analysisProgram(w).lines.find((l) => (l.g as { title?: string } | undefined)?.title === 'Mandátumok a választáskor és ma') as never; };
  const est = table(ARG); assert.equal(est.g.docA, false); assert.match(est.g.note, /becsült kiinduló adatok/); assert.match(est.text, /^A játék kezdőnapja óta 1 mandátum/); const none = table(GNB); assert.equal(none.g.a, 'a legutóbbi választás');
  const doc = table(GBR); assert.equal(doc.g.docA, true); assert.equal(doc.g.a, '2024. július 4. választás'); assert.match(doc.g.note, /dokumentáltak/); assert.match(doc.text, /^A választás óta 1 mandátum/); assert.equal(table(game('ESP')).g.a, '2023. július 23. választás');
  const sim = structuredClone(ARG); Object.assign(sim.nation.elections[0], { simulated: true, note: undefined }); assert.equal(table(sim).g.docA, false); assert.match(table(sim).g.note, /szimulált/);
});
test('a kezdőnapi kormány hivatalba lépése csak ott dátum, ahol dokumentált; a helykitöltő nap sem a lapokon, sem a műsorban nem áll', () => {
  for (const w of [GNB, GBR]) {
    const G = w.nation.government!, bad = [fmtDate(G.since), fmtDate(G.since, 'hu', true)]; assert.ok(G.since < w.start); assert.equal(officeDay(w, G.since), null); assert.equal(officeDay(w, w.start + 1), w.start + 1); const post = G.ministers.find((m) => w.nation.actors[m.actor])!.post;
    const pages = [text(country(app(w)).body), text(gov(app(w)).sub), text(gov(app(w, { 'cab.sel': post })).body)]; for (const t of pages) { assert.match(t, /már a kezdőnapon is/); for (const b of bad) assert.ok(!t.includes(b), b); }
    const later = structuredClone(w); later.day += 200; const P = govProgram(later)!, s = JSON.stringify(P.lines); assert.match(s, /a kabinet a játék kezdőnapján már hivatalban volt\./); for (const b of bad) assert.ok(!s.includes(b), b); assert.equal((cabinetGfx(later, later.day) as { pm: { since: string } }).pm.since, 'a kezdőnapon már hivatalban');
    assert.ok(!JSON.stringify(graphOf(w, 'party')).includes(`partnerei ${ymd(G.since).y}`)); const T = govAt(later, later.day)!; assert.equal(T.seed, true); assert.equal(T.days, 200); assert.equal(spanOf(T.days, T.seed).took, 'legalább 7 hónapot');
  }
  assert.deepEqual(Object.keys(HUN.countries).filter((id) => govAnchored(HUN, id)).sort(), ['AFG', 'ERI', 'GNB', 'KWT', 'MMR', 'PSX', 'SDN'], 'ezekben az országokban a hivatali idő is számított horgonytól indulna');
  const rule = (w: World, id: string): string | undefined => /Kormányoldal.*?(Hivatalban .*?)(?= [A-ZÁÉÍÓÖŐÚÜŰ]|$)/.exec(text(ideo(app(w, { 'tab.ideo': 'sys', 'ideo.c': id })).body))?.[1]; for (const [w, id, want] of [[GNB, 'GNB', 'Hivatalban már a kezdőnapon is'], [HUN, 'GBR', 'Hivatalban 2,5 éve'], [HUN, 'HUN', 'Hivatalban 0,6 éve']] as const) assert.equal(rule(w, id), want);
  const g = HUN.nation.government!; assert.equal(officeDay(HUN, g.since), g.since); assert.ok(text(country(app(HUN)).body).includes(`${fmtDate(g.since, 'hu', true)} óta`)); assert.ok(text(gov(app(HUN)).sub).includes(`${fmtDate(g.since, 'hu', true)} óta`)); assert.ok(JSON.stringify(govProgram(HUN)!.lines).includes(`hivatalba lépésének napja: ${fmtDate(g.since)}`)); assert.equal(govAt(HUN, HUN.day)!.seed, undefined);
});
test('az amerikai testületek megjegyzése megmondja, van-e dokumentált adat', () => {
  assert.equal(docNote('H', [1976, 2026]), null); assert.match(text(docNote('S', [2026])), /csak a 2026-os választás utáni összetétel szerepel; a többi évről nincs dokumentált adat/); for (const id of ['G', 'L'] as const) assert.match(text(docNote(id, [])), /egyetlen dokumentált választás utánról sincs adat/); assert.match(english(() => text(docNote('S', [2026]))), /only after the 2026 election/);
});
test('angol nyelven a személyi lap tengelyei és országneve angol, a megszámolt szavak száma egyezik', () => {
  for (const d of DIMS) { assert.equal(dimName(d), DIM[d].name); assert.equal(dimEnd(d, true), DIM[d].hi); english(() => { assert.notEqual(dimName(d), DIM[d].name); assert.doesNotMatch(dimName(d) + dimEnd(d, true) + dimEnd(d, false), /[áéíóöőúüű]/); }); }
  const h = structuredClone(HUN), P = h.nation.parties.find((p) => p.ideo)!, X = P.ideo!; X.hist = [[h.start, ...X.v.map((x) => Math.round(x * 100))], [h.start + 300, ...X.v.map((x) => Math.min(100, Math.round(x * 100) + 1))]]; const view = pathView(h, P, h.start, h.start + 400), en = english(() => pathView(h, P, h.start, h.start + 400)); assert.match(text(view), /Gazdaság 0 baloldali · 100 jobboldali/); assert.match(text(en), /Economy 0 left · 100 right/); assert.match(text(en), /\+1 point(?!s)/); assert.match(attrs(en), /Nation and world: /);
  const x = elitesOf(HUN, 'DEU').find((q) => q.hog) ?? elitesOf(HUN, 'DEU')[0], pg = (): string => { const p = foreignPage(app(HUN), `DEU|${x.id}`)!; return `${text(p.sub)} ${text(p.body)}`; }; assert.match(pg(), /Németország/); assert.match(english(pg), /Germany/); assert.doesNotMatch(english(pg), /Németország/);
  assert.match(english(() => text(archive(app(HUN)).sub)), /^Chronicle of the world since/);
});
test('az évszámok toldaléka a felületen és a kapcsolati hálóban a közös segédből jön, nem rögzített', () => {
  const bad: string[] = []; for (const d of ['ui', 'tv', 'net', 'maplayers', 'app']) for (const f of readdirSync(new URL(`../src/${d}/`, import.meta.url))) if (f.endsWith('.ts')) { const s = readFileSync(new URL(`../src/${d}/${f}`, import.meta.url), 'utf8'); for (const m of s.matchAll(/\$\{[^{}]*?(?:year|\.y|\by|start|ended|founded|slice\(0, 4\))\)*\}-(?:es|as|os|ös|ben|ban|től|tól)\b/g)) bad.push(`${f}: ${m[0]}`); }
  assert.deepEqual(bad, []); const w = structuredClone(HUN), p = w.nation.parties.at(-1)!; p.active = false; p.ended = w.start + 365 * 3 + 40; /* 2030 */ const s = JSON.stringify(graphOf(w, 'party')); assert.ok(!/2030-ben/.test(s)); if (/megszűnt/.test(s)) assert.match(s, /megszűnt 2030-ban/);
});
