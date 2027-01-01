/** Okok a krónikában: minden politikai esemény visszakövethető az azt előidéző tényezőkre; a parlamenti választás okmérlege pontosan összeadódik. */
import { test, type TestContext } from 'node:test'; import assert from 'node:assert/strict';
import { newGame, type NewGame } from '../src/game/newgame.ts'; import { tick } from '../src/game/tick.ts'; import { exec } from '../src/game/commands.ts';
import { NO_WHY, SIM, because, chron, forget, isPlayerPm, party, politicians, realMp, whyOf } from '../src/game/context.ts';
import { LEDGER_PARTS, LEDGER_TERMS, TERM_LABEL, electionCauses, electionWhyHome, ledgerShares } from '../src/society/ledger.ts';
import { activeParties, partyPull, stepSociety, tally } from '../src/society/model.ts'; import { Rng } from '../src/core/rng.ts';
import { KINDS } from '../src/events/kinds.ts'; import { resolveSituation, startThread } from '../src/events/threads.ts'; import { holdDebate, openCampaign } from '../src/politics/campaign.ts';
import { mergeable } from '../src/politics/merge.ts'; import { snapElection } from '../src/politics/formation.ts';
import { fictionalWorld } from '../src/tv/studio.ts';
import type { Chron, ChronKind, ElectionRecord, World } from '../src/world/types.ts';

/** A futás közben megjelent hírek és döntési helyzetek világonként (mindkét lista rövidül a játékban, ezért a teszt menet közben gyűjti őket), és a kezdőnap valós személyei. */
interface Text { title: string; body: string; actors: string[] }
const NEWS = new WeakMap<World, Text[]>(), SITS = new WeakMap<World, (Text & { options: string[] })[]>(), REAL = new WeakMap<World, { ids: Set<string>; names: string[] }>(), SEEN = new WeakSet<object>(), YEARS = 12;
function run(w: World, days: number): World {
  const n = w.nation, L = NEWS.get(w) ?? [], S = SITS.get(w) ?? []; NEWS.set(w, L); SITS.set(w, S);
  if (!REAL.has(w)) { const q = Object.values(n.actors).filter((a) => a.q); REAL.set(w, { ids: new Set(q.map((a) => a.id)), names: [...new Set([...q.map((a) => a.name), ...n.mps.filter((m) => realMp(n, m)).map((m) => m.name)])] }); }
  for (let i = 0; i < days; i++) {
    tick(w); const N = n.news; for (let j = N.length - 1; j >= 0 && !SEEN.has(N[j]); j--) { SEEN.add(N[j]); L.push({ title: N[j].title, body: N[j].body ?? '', actors: N[j].actors ?? [] }); }
    for (const s of n.situations) if (!SEEN.has(s)) { SEEN.add(s); S.push({ title: s.title, body: s.body, actors: s.actor ? [s.actor] : [], options: s.options.map((o) => `${o.label}. ${o.detail}`) }); }
  }
  return w;
}
const observer = (o: Partial<NewGame>): World => run(newGame({ seed: 'okok', mode: 'observer', country: 'HUN', ...o } as NewGame), Math.round(YEARS * 365.25));
// közös futások: Magyarország valós szereplőkkel és egy ország valós személyek adatai nélkül
let HU: World | undefined, BR: World | undefined;
const hu = (): World => (HU ??= observer({ scenario: 'hu-2026-12' })), br = (): World => (BR ??= observer({ country: 'BRA' }));
const rows = (w: World): Chron[] => w.nation.chron ?? [], parl = (w: World): ElectionRecord[] => w.nation.elections.filter((e) => e.kind === 'parliament' && e.simulated && e.causes);
const pts = (s: string): number => { const m = /([+−±])(\d+),(\d) pont/.exec(s); assert.ok(m, `nincs pontérték: ${s}`); return (m![1] === '−' ? -1 : 1) * (+m![2] + +m![3] / 10); };

/** Minden sornak van legalább egy értelmes hosszúságú oka, és egyik sem a „nem jegyezte fel” pótszöveg; fajtánkénti arány a naplóba. */
function covered(t: TestContext, name: string, w: World): void {
  const l = rows(w), by: Partial<Record<ChronKind, [number, number]>> = {}; assert.ok(l.length >= 12, `${name}: kevés krónikasor (${l.length})`);
  for (const c of l) {
    const k = (by[c.kind] ??= [0, 0]); k[0]++; const ok = Array.isArray(c.why) && c.why.length >= 1 && c.why.every((x) => typeof x === 'string' && x.trim().length >= 12 && x.length <= 420) && !c.why.includes(NO_WHY); if (ok) k[1]++;
    assert.ok(ok, `${name}: ok nélküli vagy értelmezhetetlen okú sor: [${c.kind}] ${c.text} → ${JSON.stringify(c.why)}`);
    assert.ok(new Set(c.why).size === c.why!.length && c.why!.length <= 20, `${name}: ismétlődő vagy túl sok ok: ${c.text}`);
  }
  t.diagnostic(`${name}, ${YEARS} év: ${l.length} sor – ${Object.entries(by).sort().map(([k, v]) => `${k} ${v![1]}/${v![0]} (${Math.round((100 * v![1]) / v![0])}%)`).join(', ')}`);
  assert.ok(Object.keys(by).length >= 5, `${name}: kevés eseményfajta fordult elő (${Object.keys(by).join(', ')})`);
}

test('minden krónikasornak van oka: Magyarország, 12 év megfigyelőként', (t) => { covered(t, 'Magyarország (hu-2026-12)', hu()); });
test('minden krónikasornak van oka: valós személyek adatai nélküli ország (Brazília), 12 év', (t) => { covered(t, 'Brazília', br()); });

test('az okok a döntés helyén használt tényezőket nevezik meg, számokkal', () => {
  for (const w of [hu(), br()]) {
    const of = (k: ChronKind): Chron[] => rows(w).filter((c) => c.kind === k), all = (k: ChronKind, re: RegExp): void => { for (const c of of(k)) assert.ok(c.why!.some((x) => re.test(x)), `[${k}] ${c.text} → ${c.why!.join(' | ')}`); };
    all('gov', /mandátum/); all('generation', /átlagéletkora \d+ év/); all('byelection', /részvétel \d+,\d%/); all('dissolved', /támogatottsága|mandátumot/); all('founded', /fő ügye/); all('split', /egysége 0,\d\d|vált ki|szorította/);
    all('defect', /egysége 0,\d\d/); all('snap', /hátra|kormány|feloszlat|bizalm/); all('confidence', /\d+ igen, \d+ nem/); all('govfall', /\d+ igen, \d+ nem/); all('head', /szavazat|megbízatás|öröklés|megüresedett/); all('pm', /kormányfő|elnök/);
    for (const c of of('minister')) assert.ok(c.why!.some((x) => /teljesítménye 0,\d\d|előző miniszter|kormányfő|kormányból|játékos/.test(x)), `${c.text} → ${c.why}`);
    for (const c of of('leader')) assert.ok(c.why!.some((x) => /támogatottsága \d|mandátumot szerzett|elmozdulás|irányvonal|címke|államfő|kormányfő|áramlat/.test(x)), `${c.text} → ${c.why}`);
    for (const c of of('merged')) assert.ok(c.why!.some((x) => /\d+,\d%/.test(x)), `${c.text} → ${c.why}`);
    for (const c of of('election')) assert.ok(c.why!.some((x) => /\d+,\d%/.test(x)), `${c.text} → ${c.why}`);
  }
});

test('a parlamenti választás okmérlege: a tagok összege a tényleges változás (0,3 ponton belül), minden pártra', (t) => {
  for (const [name, w] of [['Magyarország', hu()], ['Brazília', br()]] as [string, World][]) {
    const l = parl(w); assert.ok(l.length >= 2, `${name}: legalább két szimulált parlamenti választás kell (${l.length})`); let worst = 0, k = 0;
    for (const e of l) {
      const C = e.causes!, top = Object.entries(e.list).filter(([p]) => p !== 'EGYEB' && p !== 'NEMZ' && C.p[p]).sort((a, b) => b[1] - a[1])[0][0], id = C.lead ?? top; assert.ok(C.p[id], `${name}: a kormányt vezető (ennek híján a legtöbb szavazatot szerző) pártnak van okbontása`);
      for (const [p, x] of Object.entries(C.p)) {
        assert.equal(x.t.length, LEDGER_TERMS.length); assert.ok(x.t.every(Number.isFinite) && x.e.every(Number.isFinite));
        const d1 = x.t.reduce((a, b) => a + b, 0) - 100 * (x.b - x.a), d2 = x.e.reduce((a, b) => a + b, 0) - 100 * (x.r - x.b); worst = Math.max(worst, Math.abs(d1), Math.abs(d2)); k++;
        assert.ok(Math.abs(d1) < 0.3, `${name} ${p}: a ciklus tagjainak összege ${d1.toFixed(3)} ponttal tér el a változástól`); assert.ok(Math.abs(d2) < 0.3, `${name} ${p}: a választás napi tagok összege ${d2.toFixed(3)} ponttal tér el`);
        assert.equal(x.r, e.list[p], 'a végpont a jegyzőkönyv listás eredménye');
      }
      // a függvény és a krónika sora ugyanazt mondja; a megjelenített (tizedre kerekített) tagok is kiadják a megjelenített változást
      const x = electionCauses(w, e, id)!; assert.ok(x && x.party === id && x.lead === !!C.lead); if (C.lead) assert.deepEqual(electionCauses(w, e), x); assert.ok(x.terms.length >= 5, 'a tagok külön szerepelnek'); assert.ok(x.terms.every((q, i) => i === 0 || Math.abs(q.pts) <= Math.abs(x.terms[i - 1].pts)), 'nagyság szerint');
      const row = rows(w).find((c) => c.kind === 'election' && c.day === e.day && /mandátum/.test(c.text))!, y = row.why!; assert.deepEqual(y.filter((_, i) => i !== 1), electionWhyHome(w, e), 'a krónika sora a függvény szövegét hordozza');
      assert.match(y[0], new RegExp(`^${x.short.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\(${C.lead ? 'a kormányt vezető párt' : 'a legtöbb szavazatot szerző párt'}\\) támogatottsága .*\\d,\\d%, e választás előtt \\d+,\\d%: [+−±]\\d+,\\d pont$`), 'az első ok a kormányt vezető párt támogatottsága a ciklus elején és e választás előtt');
      assert.match(y[1], /ciklus lejárt|előrehozott választás/); const end = y.findIndex((q) => q.startsWith('a választás napján')); assert.ok(end > 2);
      const shown = y.slice(2, end).reduce((a, q) => a + (/ pont$/.test(q) ? pts(q) : 0), 0); assert.ok(Math.abs(shown - pts(y[0])) < 0.051, `${name}: a megjelenített tagok összege ${shown.toFixed(2)}, a megjelenített változás ${pts(y[0])}`);
      assert.ok(Math.abs(pts(y[0]) - 100 * (x.b - x.a)) < 0.3);
    }
    // a láncolat folytonos: a ciklus kezdőértéke az előző választás előtti érték; az első ciklus a szimuláció kezdetétől számol
    for (let i = 1; i < l.length; i++) { assert.equal(l[i].causes!.from, l[i - 1].day); assert.equal(l[i].causes!.el, 1); for (const [p, x] of Object.entries(l[i].causes!.p)) if (!x.n0 && l[i - 1].causes!.p[p]) assert.equal(x.a, l[i - 1].causes!.p[p].b, `${name} ${p}: a ciklus kezdőértéke`); }
    assert.equal(l[0].causes!.el, undefined); assert.ok(l[0].causes!.from - w.start <= 14);
    t.diagnostic(`${name}: ${l.length} választás, ${k} párt-okbontás, a legnagyobb eltérés ${worst.toFixed(4)} pont`);
  }
});

test('az okmérleg számolása megegyezik a választói modellével, és minden tagot megnevez', () => {
  for (const w of [hu(), br()]) { const n = w.nation, a = ledgerShares(w, partyPull), b = tally(n, activeParties(n), 'list', n.campaign?.boost).national; for (const p of activeParties(n)) assert.ok(Math.abs(a[p] - b[p]) < 1e-9, `${p}: ${a[p]} ≠ ${b[p]}`); }
  for (const k of LEDGER_TERMS) assert.ok(TERM_LABEL[k].length > 5); for (const k of ['wave', 'noise', 'region'] as const) assert.match(TERM_LABEL[k], /véletlen/, 'a véletlen tagok véletlenként szerepelnek');
  const used = new Set(parl(hu()).flatMap((e) => electionCauses(hu(), e)!.terms.map((q) => q.key))); for (const k of ['perf', 'wear', 'issue', 'back', 'wave', 'noise', 'event', 'camp'] as const) assert.ok(used.has(k), `a(z) ${k} tag megjelenik a magyar választások okbontásában`);
  assert.equal(electionCauses(hu(), hu().nation.elections.find((e) => !e.causes)), null, 'okbontás nélküli (dokumentált) választásra nincs válasz');
});

test('az okmérleg tagjai lefedik a választói modell képletét: véletlen nélkül a véletlen tagok nullák', () => {
  // ha a modell képlete úgy változik, hogy a mérleg tagjai nem követik, a különbség a maradékként számolt „csoportonkénti ingadozás” tagban jelenne meg
  for (const w0 of [hu(), br()]) {
    const w = structuredClone(w0), n = w.nation, r = new Rng('nulla'); r.n = (mean = 0) => mean; const ix = (k: typeof LEDGER_TERMS[number]): number => LEDGER_TERMS.indexOf(k), Q = LEDGER_PARTS;
    // a korábbi véletlen kilengések összetevőit a „korábbi kilengések” közé soroljuk (ahogy a mérleg a választás napján teszi), hogy a lecsengésük ne a véletlen tagokban jelenjen meg
    for (const c of Object.values(n.ledger!.c)) for (let j = 0; j < c.length; j += Q.n) { c[j + Q.old] += c[j + Q.wave] + c[j + Q.noise]; c[j + Q.wave] = c[j + Q.noise] = 0; }
    for (let i = 0; i < 6; i++) {
      const was = structuredClone(n.ledger!.a); stepSociety(w, r, 1); let moved = 0;
      for (const [p, a] of Object.entries(n.ledger!.a)) { if (!was[p] || n.groups.some((g) => Math.abs(g.aff[p] ?? 0) >= 4)) continue;
        assert.ok(Math.abs(a[ix('noise')] - was[p][ix('noise')]) < 1e-7, `${p}: a maradék tag ${a[ix('noise')] - was[p][ix('noise')]}`); assert.equal(a[ix('wave')], was[p][ix('wave')], `${p}: országos hullám véletlen nélkül`);
        moved += LEDGER_TERMS.reduce((x, _, j) => x + Math.abs(a[j] - was[p][j]), 0); }
      assert.ok(moved > 1e-6, 'a modell tagjai közben mozognak');
    }
  }
});

test('az okmérleg tagjai nem egymást kioltó bruttó áramlások: a kötődést mozgató tagok nagyságrendje a tényleges változásé', () => {
  // a tartósan ható tagok (kopás, saját ügy) a saját lecsengésükkel együtt szerepelnek, a „visszatérés” csak az előző választás előtti kilengéseké;
  // ha a lökéseket és a lecsengést külön könyvelnénk, ezek a tagok ciklusonként 30–50 pontos, egymást kioltó tételek lennének
  const AFF = ['perf', 'wear', 'issue', 'pledge', 'ideo', 'comp', 'tilt', 'back', 'habit', 'wave', 'noise'] as const; let k = 0;
  for (const w of [hu(), br()]) for (const e of parl(w)) for (const [p, x] of Object.entries(e.causes!.p)) for (const t of AFF) { k++; const v = x.t[LEDGER_TERMS.indexOf(t)]; assert.ok(Math.abs(v) <= 25, `${p}, ${t}: ${v.toFixed(1)} pont`); }
  assert.ok(k > 100);
});

test('valós személyről szóló ok semleges: nincs személyiség, egészség, életkor, bűn vagy botrány', () => {
  const w = hu(), n = w.nation, real = new Set(Object.values(n.actors).filter((a) => a.q).map((a) => a.id)), names = Object.values(n.actors).filter((a) => a.q).map((a) => a.name);
  assert.ok(real.size > 20, 'a magyar világban vannak valós szereplők');
  const BAD = /beteg|egészség(?!ügy)|elhunyt|halál|meghalt|kór|idős|öreg|éves|életkor|fárad|kiég|botrány|gyanú|vád|bűn|korrup|visszaél|plágium|csalás|lop|hazug|részeg|alkalmatlan|gyenge|tehetség|becsvágy|karizm|indulat|lobban|makacs|ambíci|hiú|nézeteltérés|menesztés oka|megbukott miniszter/i;
  /* a pártnevek nem a személyről szólnak: egy kitalált párt neve (például „Idősek Szava”) ne akadjon fenn a szűrőn */
  const pn = n.parties.flatMap((p) => [p.name, p.short]).filter((x) => x.length > 2).sort((a, b) => b.length - a.length), strip = (x: string): string => { for (const nm of pn) x = x.split(nm).join('§'); return x; };
  let k = 0, lines = 0;
  for (const c of rows(w)) {
    const who = (c.actors ?? []).filter((id) => real.has(id)); if (!who.length) continue; k++;
    // a fiatalítás sora a (kitalált vagy valós) alelnök életkorát tényként közli: ott az életkor nem hanyatlásként szerepel, a többi tilalom ott is áll
    for (const x of c.why!) { lines++; if (/kitalált szereplő/.test(x) && !names.some((nm) => x.includes(nm))) continue; assert.ok(!(c.kind === 'generation' ? new RegExp(BAD.source.replace('éves|életkor|', ''), 'i') : BAD).test(strip(x)), `valós szereplőt érintő sor oka nem semleges: [${c.kind}] ${c.text} → ${x}`); }
  }
  assert.ok(k >= 3 && lines >= 6, `kevés valós szereplőt érintő sor (${k})`);
  // valós személy távozása: indok nélkül, a brief szerinti semleges szöveggel; „kitalált szereplő” megjelölés valós névvel soha nem áll egy okban
  for (const c of rows(w)) for (const x of c.why!) { if (/kitalált szereplő/.test(x)) assert.ok(!names.some((nm) => x.includes(`(${nm})`)), `valós név kitalált szereplőként: ${x}`); const m = /az előző \S+ \(([^)]+)\) (.*)$/.exec(x); if (m && names.includes(m[1])) assert.match(m[2], /^(távozott a tisztségből|államfő lett|megbízatása lejárt)$/, x); }
  // a kitalált nevű kiadásban az okok szövege sem tartalmaz valós nevet
  const f = fictionalWorld(w).world, txt = (f.nation.chron ?? []).flatMap((c) => c.why ?? []).join('\n'); for (const nm of names) assert.ok(!txt.includes(nm), `valós név maradt a kitalált nevű kiadás okai között: ${nm}`);
});

test('valós személy távozásáról a hír is semleges: nincs megnevezett indok, életkor, „lemondott” vagy „menesztették”', () => {
  const w = hu(), n = w.nation, real = new Map(Object.values(n.actors).filter((a) => a.q).map((a) => [a.id, a.name])), L = NEWS.get(w)!; assert.ok(L.length > 500, `kevés összegyűjtött hír: ${L.length}`);
  const BAD = /nézeteltérés|vállalta a felelősséget|\d+ éves volt|[Bb]ejelentette a döntést|[Mm]enesztett|[Ll]emondott|Lemond a |Visszavonul|lezárja közéleti pályáját|helyreállítása lesz/;
  // minisztercserénél a cím az elődöt és az utódot is megnevezi: a távozó az, akiről a szövegtörzs a távozást állítja
  const leaves = (body: string, nm: string): boolean => { const i = body.indexOf(nm); return i >= 0 && /^ (\d+ hónap után )?(távoz|lemond)/.test(body.slice(i + nm.length, i + nm.length + 40)); };
  let gone = 0;
  for (const x of L) for (const id of x.actors) {
    const nm = real.get(id); if (!nm || !x.title.includes(nm)) continue; // a hír alanya az, akinek a neve a címben áll
    if (/helyére/.test(x.title) && !leaves(x.body, nm)) continue; // a cím az utódként nevezi meg
    const all = x.title + ' ' + x.body; if (/távozott a tisztségből|távozott a .* éléről/.test(all)) gone++;
    assert.ok(!BAD.test(all), `valós személy távozásáról szóló hír nem semleges: ${x.title} — ${x.body}`);
  }
  assert.ok(gone >= 3, `valós személy távozásáról legalább néhány hírnek lennie kell a 12 évben (${gone})`);
});

/** Idézet, közvetett beszéd, vélemény, szándék, indok, minősítés: valós személyt megnevező mondatban egyik sem állhat. */
const SPEECH = /[„”"]|szerint|kijelent|jelentette|nyilatkoz|üzen|mondta|mondott|beszélt|fogalmaz|bírál|emleget|ígért[ea]|ígéri|indokol|hangsúly|kifogásol|követel|többet kér|próbál|akarja|szeretné|megbuktat|kihív|összecsap|háttérbe|rendreutas|menesz|nézeteltér|vállalta a felelősséget|otthagyta|teljesítmény|szereplés|legjobb|leggyeng|uralta|vitagyőztes|hajszál|megvédte|megállta|elbukott|megbukott|fő feladat|kiegyensúlyozott|terhelt|\d+ éves\b/i;
/** A valós személyről szóló szövegek szabálya; visszaadja, hány szöveg nevez meg valós személyt, és hány döntés címe szól valós tisztségviselőről. */
function voiceless(l: (Text & { options?: string[] })[], R: { ids: Set<string>; names: string[] }, label: string): { named: number; decided: number } {
  let named = 0, decided = 0; const has = (t: string): boolean => R.names.some((m) => t.includes(m));
  for (const x of l) {
    const all = [x.title, x.body, ...(x.options ?? [])], txt = `${label}: ${all.join(' — ')}`, dec = /^(.*?) döntése: /.exec(x.title), mine = x.actors.some((id) => R.ids.has(id));
    for (const s of all.flatMap((t) => t.split(/(?<=[.!?”])\s+/))) if (has(s)) assert.ok(!SPEECH.test(s), `valós személyről szóló mondat idézettel, véleménnyel vagy minősítéssel: „${s}” (${txt})`);
    if (all.some(has)) { named++; assert.ok(x.body.endsWith(SIM) && x.body.split(SIM).length === 2, `a jelölés nem pontosan egyszer, a szöveg végén áll: ${txt}`); }
    if (!dec || !mine) continue; decided++;
    assert.match(dec[1], /^Az? .*(miniszter|miniszterelnök|elnökének)$/, `a döntés nem a tisztségé: ${txt}`); assert.ok(!has(dec[1]), txt); assert.ok(x.body.endsWith(SIM), txt); assert.ok(!/[„”]|szerint|emleget|sajtótájékoztat/.test(x.body), `valós tisztségviselő döntésének szövegében állítás áll: ${txt}`);
  }
  return { named, decided };
}

test('valós személy a hírekben és a döntési helyzetekben sem szólal meg: nincs idézet, vélemény, szándék, minősítés, életkor; a döntés a tisztségé', (t) => {
  const w = hu(), R = REAL.get(w)!, a = voiceless(NEWS.get(w)!, R, 'hír'), b = voiceless(SITS.get(w)!, R, 'helyzet');
  t.diagnostic(`12 év: ${NEWS.get(w)!.length} hír, ebből ${a.named} nevez meg valós személyt, ${a.decided} valós tisztségviselő döntése; ${SITS.get(w)!.length} döntési helyzet, ebből ${b.named} nevez meg valós személyt`);
  assert.ok(R.names.length > 150 && a.named >= 15 && a.decided >= 20, `kevés vizsgált szöveg: ${R.names.length} név, ${a.named} hír, ${a.decided} döntés`);
  // kitalált szereplőnél a döntés továbbra is név szerinti, és az ő szavai idézhetők
  const F = NEWS.get(br())!, n = br().nation; assert.ok(F.some((x) => x.actors.some((id) => n.actors[id] && x.title.startsWith(`${n.actors[id].name} döntése: `))), 'kitalált szereplő döntése név szerint'); assert.ok(F.some((x) => x.body.includes('„')), 'kitalált szereplő idézete');
});

test('a ritka szálak is a tisztségről és az intézményről szólnak, ha valós személy a szereplőjük', () => {
  // a közös világban nem minden ág fordul elő: itt minden fajta közvetlenül, a kezdőnap valós szereplőivel fut végig, minden döntési lehetőséggel
  const base = newGame({ seed: 'valós-szálak', mode: 'observer', country: 'HUN', scenario: 'hu-2026-12' }), q = Object.values(base.nation.actors).filter((a) => a.q), R = { ids: new Set(q.map((a) => a.id)), names: [...new Set([...q.map((a) => a.name), ...base.nation.mps.filter((m) => m.q).map((m) => m.name)])] };
  let named = 0, decided = 0; const kinds = new Set<string>();
  for (const id of ['leadership', 'coalition', 'confidence', 'newparty', 'ministerrow', 'rating', 'protest', 'scandal', 'alliance', 'courtcase']) for (let k = 0; k < 4; k++) {
    const w = structuredClone(base), n = w.nation, g = n.government!, r = new Rng([k + 1, 7, 11, 13]), L: Text[] = [], S: (Text & { options: string[] })[] = [], other = n.parties.find((p) => p.active && !g.parties.includes(p.id) && R.ids.has(p.leader))!;
    if (id === 'coalition') { g.parties.push(other.id); g.coherence = k < 2 ? 0.2 : 0.9; n.actors[other.leader].rel[g.pm] = -80; for (const m of g.ministers.slice(-3)) n.actors[m.actor].party = other.id; }
    n.bills.push({ id: 'próba', title: 'Próbatörvény', by: g.parties[0], actor: null, day: w.day - 9, stage: 'law', next: w.day, changes: [{ policy: 'vat', from: 27, to: 26 }], rule: 'present', lines: {}, support: 0 });
    const t = startThread(w, id, id === 'newparty' ? { actors: [n.parties[0].leader] } : {})!; if (!KINDS[id].start({ w, t, r })) continue; t.data.started = 1; n.news.length = 0;
    for (let i = 0; i < 6 && !t.over; i++) { KINDS[id].step({ w, t, r }); t.stage++; for (const s of [...n.situations]) { S.push({ title: s.title, body: s.body, actors: [s.actor!], options: s.options.map((o) => `${o.label}. ${o.detail}`) }); resolveSituation(w, s.id, s.options[(k + i) % s.options.length].id, 'ai'); } }
    if (id === 'scandal') assert.ok(!R.ids.has(t.actors[0]), 'visszaélési ügy alanya csak kitalált szereplő lehet');
    for (const x of n.news) L.push({ title: x.title, body: x.body, actors: x.actors }); const a = voiceless(L, R, id), b = voiceless(S, R, id + ' helyzet'); named += a.named + b.named; decided += a.decided; if (L.length) kinds.add(id);
  }
  assert.ok(named >= 10 && decided >= 15 && kinds.size >= 8, `${named} megnevezés, ${decided} döntés, ${[...kinds].join(', ')}`);
  // pártelnökök vitája: rangsor és minősítés nélkül
  const w = structuredClone(base); openCampaign(w, 'parliament', w.day + 50); w.nation.news.length = 0; holdDebate(w); const d = w.nation.news.at(-1)!; assert.ok(d.data?.debate); assert.ok(!/legjobb|leggyeng|vitagyőztes|hajszál|uralta/.test(d.title + d.body), `${d.title} — ${d.body}`); assert.ok(d.body.endsWith(SIM));
});

test('az okjegyzék: érvényességi idő, átvétel, törlés; a krónika soha nem készül ok nélkül', () => {
  const w = newGame({ seed: 'jegyzék', mode: 'observer', country: 'HUN', scenario: 'hu-2026-12' }), n = w.nation;
  because(w, 'pm', ['első ok', '', false, 'első ok', 'a tényező értéke 0,42']); assert.deepEqual(n.because!.pm.w, ['első ok', 'a tényező értéke 0,42'], 'az üres és az ismétlődő elemek kimaradnak');
  because(w, 'pm', ['későbbi ok'], 5); assert.deepEqual(whyOf(w, 'pm', false), ['első ok', 'a tényező értéke 0,42', 'későbbi ok']); assert.equal(n.because!.pm.u, w.day + 5);
  assert.deepEqual(whyOf(w, 'pm'), ['első ok', 'a tényező értéke 0,42', 'későbbi ok']); assert.deepEqual(whyOf(w, 'pm'), [], 'az átvett ok törlődik');
  because(w, 'minister:health', ['x ok a tárcáról'], 3); because(w, 'minister:finance', ['y ok a tárcáról']); because(w, 'gov', ['z ok a kormányról']); forget(w, 'minister:'); assert.deepEqual(Object.keys(n.because!), ['gov']);
  because(w, 'leader:TISZA', ['rövid életű ok']); run(w, 2); assert.deepEqual(whyOf(w, 'leader:TISZA'), [], 'a lejárt ok nem érvényes'); assert.equal(n.because?.['leader:TISZA'], undefined, 'a figyelő a lejárt feljegyzést törli');
  chron(w, 'pm', 'próbasor ok nélkül'); assert.deepEqual(n.chron!.at(-1)!.why, [NO_WHY]); chron(w, 'pm', 'próbasor okkal', { why: ['a ok', null, 'az ok'] }); assert.deepEqual(n.chron!.at(-1)!.why, ['az ok']);
  // előrehozott választás a modell döntéséből: a kiírás sora a döntés helyén feljegyzett okot viszi, ennek híján a kiírás közölt indokát; a választás sora hivatkozik rá
  const d = newGame({ seed: 'jegyzék-dán', mode: 'observer', country: 'DNK' }); run(d, 200); because(d, 'snap', ['a kormányt vezető párt támogatottsága 41,0%, a legutóbbi választáson 33,0% volt']); snapElection(d, 'A kormányfő kérte a feloszlatást.');
  const s1 = d.nation.chron!.at(-1)!; assert.equal(s1.kind, 'snap'); assert.equal(s1.why![0], 'a kormányt vezető párt támogatottsága 41,0%, a legutóbbi választáson 33,0% volt'); assert.match(s1.why![1], /^a rendes választásig még \d+ nap lett volna hátra$/); assert.equal(s1.why!.length, 2);
  const el = d.nation.elections.length; while (d.nation.elections.length === el) tick(d); const er = d.nation.chron!.find((c) => c.kind === 'election' && c.day === d.day)!; assert.match(er.why![1], /^előrehozott választás \(kiírva: .*\): a kormányt vezető párt támogatottsága 41,0%/);
  const f = newGame({ seed: 'jegyzék-dán-2', mode: 'observer', country: 'DNK' }); run(f, 200); snapElection(f, 'Nem sikerült kormányt alakítani.'); assert.equal(f.nation.chron!.at(-1)!.why![0], 'nem sikerült kormányt alakítani');
  // régi mentés: a mezők hiányoznak, a játék megy tovább, és az új sorok már okkal készülnek
  const old = hu(), c = structuredClone(old); delete c.nation.because; delete c.nation.ledger; for (const x of c.nation.chron!) delete x.why; for (const e of c.nation.elections) delete e.causes; const k = c.nation.chron!.length;
  run(c, 800); const fresh = c.nation.chron!.slice(k); assert.ok(fresh.length > 0); for (const x of fresh) assert.ok(x.why?.length && !x.why.includes(NO_WHY), `${x.text} → ${x.why}`);
});

const cfg = (o: Partial<NewGame> = {}): NewGame => ({ seed: 'okok-játékos', mode: 'real', country: 'HUN', scenario: 'hu-2026-12', character: { name: 'Próba Anna', sex: 1, age: 44, focus: 'orator', issue: 'health' }, party: { id: 'TISZA' }, ...o });
const PLAYER = /^a játékos döntése/;

test('a játékos lépéseire valós pártelnök nem válaszol személyesen: a hír, a napló és a visszajelzés a pártról szól', () => {
  const w = newGame(cfg({ seed: 'válasz' })), n = w.nation, p = w.player!, q = Object.values(n.actors).filter((a) => a.q), R = { ids: new Set(q.map((a) => a.id)), names: q.map((a) => a.name) }, rivals = n.parties.filter((x) => x.active && x.id !== p.party && R.ids.has(x.leader)), out: string[] = []; assert.ok(rivals.length >= 2); run(w, 3);
  for (let i = 0; i < 24; i++) { const T = rivals[i % rivals.length]; p.actions = 9; p.capital = p.influence = 90; w.day += 40; for (const c of [{ id: 'attack', party: T.id }, { id: 'meet', actor: T.leader }, { id: 'promise', actor: T.leader, policy: 'vat', dir: 1 }]) out.push(exec(w, { k: 'act', a: c, ...c } as never).text); out.push(exec(w, { k: 'invite', party: T.id }).text); }
  const b = n.bills.find((x) => !['law', 'rejected', 'withdrawn'].includes(x.stage)); if (b) for (const T of rivals) out.push(exec(w, { k: 'deal', bill: b.id, party: T.id }).text);
  assert.ok(n.news.some((x) => /utasította vissza a bírálatot/.test(x.body)), 'a bírálatra a párt válaszol'); assert.ok(out.some((x) => x.startsWith('Találkozó: ') && x.endsWith(SIM)));
  voiceless(n.news.map((x) => ({ title: x.title, body: x.body, actors: x.actors })), R, 'játékos'); for (const x of [...out, ...p.log.map((l) => l.text)]) for (const s of x.split(/(?<=[.!?”])\s+/)) if (R.names.some((m) => s.includes(m))) assert.ok(!SPEECH.test(s) && !/közelebb|távolságtartó|számon/.test(s), x);
});

test('a játékos által előidézett események oka: a játékos döntése', () => {
  // kormányfőként: minisztercsere, előrehozott választás, utódlás
  const w = newGame(cfg()), n = w.nation, me = w.player!.actor; assert.ok(isPlayerPm(w), 'a játékos a kormányfő'); run(w, 40);
  const g = n.government!, post = g.ministers.find((m) => m.actor !== me)!.post, cand = politicians(n, 'TISZA').find((a) => a.active && a.id !== me && !g.ministers.some((m) => m.actor === a.id))!;
  assert.ok(exec(w, { k: 'post', actor: cand.id, post }).ok); tick(w);
  const mr = rows(w).filter((c) => c.kind === 'minister').at(-1)!; assert.ok(mr && mr.actors!.includes(cand.id)); assert.match(mr.why![0], PLAYER); assert.ok(mr.why!.some((x) => /teljesítménye 0,\d\d/.test(x)), mr.why!.join(' | '));
  assert.ok(exec(w, { k: 'snap' }).ok); const sr = rows(w).at(-1)!; assert.equal(sr.kind, 'snap'); assert.match(sr.why![0], PLAYER); assert.ok(sr.why!.some((x) => /rendes választásig még \d+ nap/.test(x)));
  const el = n.elections.length; while (n.elections.filter((e) => e.kind === 'parliament').length === n.elections.slice(0, el).filter((e) => e.kind === 'parliament').length) tick(w);
  const er = rows(w).filter((c) => c.kind === 'election' && /mandátum/.test(c.text)).at(-1)!; assert.match(er.why![1], /^előrehozott választás \(kiírva: .*\): a játékos döntése/, er.why![1]);
  // utódlás: a pártelnöki és (ha a játékos még kormányfő) a kormányfői sor is a játékos döntését nevezi meg
  const v = newGame(cfg({ seed: 'okok-utód' })); run(v, 20); const heir = politicians(v.nation, 'TISZA').find((a) => a.active && a.id !== v.player!.actor)!;
  // a játékos szereplője mindig kitalált: valós párttárs szerepét nem veheti át, a párt új, kitalált politikusáét igen; a valós elnök helyére lépve a mandátumán sem marad valós azonosító
  assert.ok(heir.q, 'a Tisza párttársai a kezdőnapon dokumentált személyek'); { const r0 = exec(v, { k: 'successor', actor: heir.id }); assert.equal(r0.ok, false); assert.match(r0.text, /Valós személy szerepét nem veheted át/); assert.equal(v.nation.mps.find((x) => x.actor === v.player!.actor)?.q, undefined); }
  assert.ok(exec(v, { k: 'successor', actor: 'new' }).ok); assert.equal(v.nation.actors[v.player!.actor].q, undefined, 'az utód kitalált szereplő'); assert.equal(party(v.nation, 'TISZA')!.leader, v.player!.actor); tick(v);
  const lr = rows(v).filter((c) => c.kind === 'leader').at(-1)!, pr = rows(v).filter((c) => c.kind === 'pm').at(-1)!; assert.match(lr.why![0], PLAYER); assert.match(pr.why![0], PLAYER);
  // ellenzékből: bizalmatlansági indítvány; a szavazás sora megnevezi a kezdeményezőt és a szavazatokat
  const o = newGame(cfg({ seed: 'okok-ellenzék', party: { id: 'FIDESZ' } })); run(o, 30); o.player!.influence = 60; assert.ok(exec(o, { k: 'noconf' }).ok); run(o, 7);
  const cr = rows(o).find((c) => c.kind === 'confidence' || c.kind === 'govfall')!; assert.ok(cr, 'a bizalmatlansági szavazás bekerült a krónikába'); assert.match(cr.why![0], PLAYER); assert.ok(cr.why!.some((x) => /\d+ igen, \d+ nem/.test(x)) && cr.why!.some((x) => /^pártonként – igen: /.test(x)));
  // homokozó: pártok összevonása
  const s = newGame(cfg({ seed: 'okok-homok', mode: 'sandbox', scenario: 'hu-2018-05', party: { id: 'MSZP' } })); run(s, 5); const ids = mergeable(s.nation).filter((p) => !s.nation.government!.parties.includes(p.id)).slice(0, 2).map((p) => p.id);
  assert.ok(exec(s, { k: 'merge', ids }).ok); tick(s); const gr = rows(s).filter((c) => c.kind === 'merged'); assert.ok(gr.length >= 1); for (const c of gr) assert.match(c.why![0], PLAYER);
  // a játékos döntése nem szerepel olyan világ okai között, ahol nincs játékos
  for (const c of rows(hu())) for (const x of c.why!) assert.ok(!/játékos/.test(x), x);
});
