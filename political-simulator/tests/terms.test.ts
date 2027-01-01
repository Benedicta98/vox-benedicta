/**
 * A dokumentált tisztségviselők megbízatásának vége: az államfők ciklusa a keltezett tisztségtáblából (constitution.ts: seedHeadTerms, headElection), a törés utáni államfő adatai (elite.ts: stepAside),
 * a dokumentált kormányfői tisztség forgása (elite.ts: officeExit) más országban és a játszott országban (politics/parties.ts: retire, vacateOffices).
 * Valós személy távozásának oka csak a három megengedett mondat egyike lehet, az utód mindig kitalált szereplő.
 */
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts'; import { tick } from '../src/game/tick.ts'; import { SIM } from '../src/game/context.ts';
import { addMonths, headTermAt } from '../src/institutions/rules.ts'; import { iso, parseDay, ymd } from '../src/core/calendar.ts'; import { seedState } from '../src/core/rng.ts';
import { WORLD, realNames } from '../src/people/db.ts'; import { isElected, noContest } from '../src/polity/regime.ts'; import { headMax, stepConstitution } from '../src/polity/constitution.ts'; import { listed } from '../src/institutions/derive.ts';
import { EXPIRED, LEFT, OFFICE_EXIT, exitChance, lifeExit, officeExit, stepAside } from '../src/polity/elite.ts'; import { seatOf } from '../src/polity/court.ts'; import { isResidual } from '../src/world/residual.ts';
import { retire, stepActors } from '../src/politics/parties.ts'; import { watchPolitics } from '../src/politics/life.ts';
import type { Country, World } from '../src/world/types.ts';

const world = (seed: string, country = 'HUN'): World => newGame({ seed, mode: 'observer', country }), base = world('megbízatás-1'), copy = (w: World): World => structuredClone(w);
/** a tisztség betöltője: külön államfő, ennek híján a kormány élén álló személy */
const holder = (c: Country) => c.elite!.p[(c.head && c.head !== c.leader ? c.elite!.hos : c.elite!.hog)!];
const elects = (c: Country): boolean => !c.inst.rules && ['parliament', 'people'].includes(c.inst.head.by) && c.pol!.form === 'republic';
/** egy ország a megbízatás végén: a havi alkotmányos lépés azon a napon */
function expire(w: World, id: string, k = 0): { c: Country; old: ReturnType<typeof holder>; until: number } {
  const c = w.countries[id], old = holder(c), until = c.headUntil!; if (k) w.rng.headterm = seedState(`megbízatás/${k}`); w.day = until; stepConstitution(w, c); return { c, old, until };
}

test('minden dokumentált, választott államfőnek van megbízatási határideje, és az a keltezett hivatalba lépésből következik', (t) => {
  let n = 0; const months = new Map<string, number>();
  for (const c of Object.values(base.countries)) { if (c.id === base.focus || !elects(c)) { if (c.id !== base.focus && !c.inst.rules) assert.equal(c.headUntil, undefined, `${c.id}: nem választott államfő`); continue; }
    const a = holder(c), h = a?.q ? headTermAt(c.id, c.inst, iso(base.start), base.start, parseDay, a.q) : null; if (!h) { assert.equal(c.headUntil, undefined, c.id); continue; }
    n++; assert.ok(c.headUntil! > base.start && c.headTerms! >= 1, c.id); const m = iso(c.headUntil!).slice(0, 7); months.set(m, (months.get(m) ?? 0) + 1);
    if ((WORLD.offices[c.id] ?? []).some((o) => o[1] === a.q && o[3] == null && o[4]?.act)) { assert.ok(c.headUntil! - base.start < 100, `${c.id}: az ügyvezető államfő megbízatása rövid`); continue; }
    assert.equal(c.headUntil, h.until, c.id); assert.equal(c.headTerms, h.terms, c.id); }
  t.diagnostic(`${n} ország, a legtöbb lejárat egy hónapban: ${Math.max(...months.values())}`); assert.ok(n > 120); assert.ok(Math.max(...months.values()) <= 10, 'a lejáratok nem egy hónapra esnek');
});

test('a megbízatás végén a korlátot elért dokumentált államfő távozik: megengedett ok, kitalált utód, a nyilvántartás is változik', () => {
  /* parlament; közvetlen választás; elnöki rendszer külön kormányfővel; elnök = kormányfő, egy megbízatás; kormányzó elnök; ügyvezető; egy megbízatás */
  for (const id of ['CPV', 'LTU', 'COD', 'MEX', 'ZAF', 'SRB', 'ISR']) {
    const w = copy(base), c0 = w.countries[id]; assert.ok(!noContest(c0), id); assert.ok(c0.headActing || c0.leaderActing || (headMax(c0) > 0 && c0.headTerms! >= headMax(c0)), `${id}: ${c0.headTerms}/${headMax(c0)}`); const { c, old, until } = expire(w, id), a = holder(c);
    assert.ok(old.q && old.role === 'X' && old.out === w.day, `${id}: a távozó személy`); assert.ok(a && !a.q && a.id !== old.id && !realNames().has(a.name), `${id}: kitalált utód`); assert.ok(!c.headQ && a.name === (c.head ?? c.leader), id);
    assert.equal(c.headTerms, 1, id); assert.equal(c.headUntil, addMonths(until, c.inst.head.termMonths), id); const P = c.parties.find((p) => p.id === c.headParty); if (c.headParty) assert.ok(P && !isResidual(P), `${id}: jelölő párt`);
    const e = c.elite!.log.find((x) => x.t.includes(old.name))!; assert.match(e.t, /távozott hivatalából \(szimulált esemény\)/); assert.match(e.why[0], new RegExp(`^az előző (államfő|elnök|kormányfő) ${EXPIRED}$`), id); assert.ok(e.why.every((y) => !/elégedettség|nem kapott|korlátja/.test(y)), id);
    const r = w.archive![id].at(-1)!; assert.equal(r.kind, 'head'); assert.equal(r.leader, a.name); assert.ok(!/jelöltje$/.test(r.note ?? ''), 'pártsemleges sor');
  }
});

test('a korláton belül a hivatalban lévő újabb megbízatást kaphat; a harmadikat nem', () => {
  let stay = 0, go = 0; const fin = base.countries.FIN; assert.equal(fin.headTerms, 1);
  for (let k = 1; k <= 24; k++) { const w = copy(base); w.countries.FIN.satisfaction = 50; const { c, old } = expire(w, 'FIN', k); if (holder(c).id !== old.id) { go++; continue; }
    stay++; assert.equal(c.headTerms, 2); assert.ok(c.headQ); const x = expire(w, 'FIN', k); assert.notEqual(holder(x.c).id, old.id, 'két megbízatás után új államfő'); }
  assert.ok(stay >= 3 && go >= 3, `marad ${stay}, távozik ${go}`);
});

test('ahol nincs választott ház, a választás elmarad, és a megbízatás meghosszabbodik; zárt rendszerben a kitalált vezető sorsáról a hatalmi kör dönt', () => {
  const list = Object.values(base.countries).filter((c) => c.headUntil != null && !c.inst.rules && !isElected(c)).map((c) => c.id).sort(); assert.ok(list.includes('CHN') && list.includes('PRK') && !list.includes('EGY'), list.join());
  for (const id of list) { const w = copy(base), { c, old } = expire(w, id); assert.equal(holder(c).id, old.id, id); assert.equal(c.headUntil, w.day + 365, id); }
  /* zárt rendszer választott házzal: a naptár nem vált vezetőt, a megbízatások száma itt nem korlát; a nyilvántartás a rendszerről szól, nem a személyről */
  for (const id of ['EGY', 'RUS', 'BLR']) { const w = copy(base), c0 = w.countries[id], t0 = c0.headTerms!; assert.ok(noContest(c0) && isElected(c0) && headMax(c0) > 0 && t0 >= headMax(c0), id);
    const { c, old, until } = expire(w, id); assert.equal(holder(c).id, old.id, id); assert.ok(old.q && old.out === undefined, id); assert.equal(c.headTerms, t0 + 1, id); assert.equal(c.headUntil, addMonths(until, c.inst.head.termMonths), id);
    const r = w.archive![id].at(-1)!; assert.equal(r.kind, 'head'); assert.match(r.note ?? '', /^a választásnak nem volt tétje \(zárt rendszer\)/); assert.ok(!c.elite!.log.some((e) => e.d === w.day && e.k === 'exit'), id);
    for (let i = 0; i < 3; i++) expire(w, id); assert.equal(holder(c).id, old.id, id); }
  /* a dokumentált ügyvezető államfő: zárt rendszerben róla is a hatalmi kör dönt (marad), versengő rendszerben a megbízatása nem újul meg */
  { const w = copy(base), c = w.countries.RUS; c.headActing = 'ügyvezető'; const { old } = expire(w, 'RUS'); assert.equal(holder(c).id, old.id); }
  for (let k = 1; k <= 6; k++) { const w = copy(base), c = w.countries.FIN; assert.ok(!noContest(c) && c.headQ && c.headTerms === 1); c.headActing = 'ügyvezető'; c.satisfaction = 80; const { old } = expire(w, 'FIN', k); assert.notEqual(holder(c).id, old.id); assert.ok(!holder(c).q && !c.headActing && !c.headQ); }
});

test('a megbízatások megengedett száma: az ország saját szabálya, ennek híján az országonkénti lista, ennek híján a játék általános szabálya', () => {
  const c = copy(base).countries.MEX; assert.equal(listed('MEX')!.max, 1); assert.equal(headMax(c), 1); c.inst.head.maxTerms = 3; assert.equal(headMax(c), 3);
  assert.equal(listed('ISL')!.max, 0); assert.equal(headMax(base.countries.ISL), 0); assert.equal(listed('KIR')!.max, 3); assert.equal(listed('DEU')!.max, 2); assert.equal(listed('XXX'), undefined);
  for (const id of ['CHL', 'CRI', 'URY', 'PER', 'LBN', 'CHE']) assert.equal(listed(id)!.max, 1, `${id}: a hivatalban lévő nem követheti közvetlenül önmagát`);
  /* a megbízatás hossza is a listából, ahol a játék saját táblája nem adja meg */
  for (const [id, y] of [['ARM', 7], ['MDA', 4], ['KIR', 4], ['FJI', 3], ['CHE', 1], ['MNG', 6]] as [string, number][]) { assert.equal(listed(id)!.years, y, id); assert.equal(base.countries[id].inst.head.termMonths, y * 12, id); }
  /* ahol nincs korlát, a harmadik megbízatás is lehetséges (valódi versenyben, a szokásos eséllyel) */
  let third = 0; for (let k = 1; k <= 60 && !third; k++) { const w = copy(base), c2 = w.countries.ISL; c2.satisfaction = 75; const a = holder(c2); let same = true; for (let i = 0; i < 2 && same; i++) same = holder(expire(w, 'ISL', k * 7 + i).c).id === a.id; if (same) { assert.equal(c2.headTerms, 3); third++; } }
  assert.ok(third, 'korlát nélkül van harmadik megbízatás');
});

test('a megkezdett megbízatások száma: a korábbi miniszterelnökség más elnök alatt nem elnöki ciklus; ahol az elnök maga a kormányfő, a kormányfői sorok is számítanak', () => {
  const at = (id: string, q?: string) => headTermAt(id, base.countries[id].inst, iso(base.start), base.start, parseDay, q);
  const dza = base.countries.DZA, q = holder(dza).q!; assert.ok((WORLD.offices.DZA ?? []).some((o) => o[0] === 'hog' && o[1] === q && o[3]), 'a próba feltétele: korábbi kormányfői sor'); assert.equal(at('DZA', q)!.terms, 2);
  const usa = (WORLD.offices.USA ?? []).find((o) => o[0] === 'hos' && !o[3])!; assert.ok((WORLD.offices.USA ?? []).some((o) => o[0] === 'hog' && o[1] === usa[1] && o[3])); assert.equal(at('USA')!.terms, 2);
});

test('törés után az új államfő a saját jelölő pártjával és első megbízatásával szerepel, a megbízatás vége marad', () => {
  let n = 0; for (const c0 of Object.values(base.countries)) { if (!c0.headQ || !['parliament', 'people'].includes(c0.inst.head.by) || c0.headUntil == null || !c0.parties.some((p) => p.inGov && !isResidual(p))) continue;
    const w = copy(base), c = w.countries[c0.id]; c.headTerms = 2; c.headParty = 'régi'; const until = c.headUntil; stepAside(w, c, seatOf(c)); n++;
    assert.ok(!c.headQ && !holder(c).q, c.id); assert.equal(c.headTerms, 1, c.id); assert.equal(c.headUntil, until, c.id); const lead = [...c.parties].filter((p) => p.inGov && !isResidual(p)).sort((a, b) => b.seats - a.seats || (a.id < b.id ? -1 : 1))[0];
    assert.ok(c.headParty === lead.id || (c.headParty === undefined), `${c.id}: ${c.headParty}`); for (const e of c.elite!.log.filter((x) => x.k === 'exit')) assert.deepEqual(e.why, [LEFT]); if (n >= 25) break; }
  assert.ok(n >= 20, `${n}`);
});

test('a kormányfői tisztség forgása tisztségi szabály: csak a kormányforma számít, a személy és a hivatali ideje nem', () => {
  const c = copy(base).countries.GRC; assert.equal(officeExit(c), OFFICE_EXIT.parl); const g = c.elite!.p[c.elite!.hog!]; g.since -= 20000; g.born = 1900; c.satisfaction = 10; for (const p of c.parties) p.support *= 0.2; assert.equal(officeExit(c), OFFICE_EXIT.parl);
  assert.equal(officeExit(base.countries.FRA), OFFICE_EXIT.semi); assert.equal(officeExit(base.countries.KOR), OFFICE_EXIT.pres); for (const id of ['USA', 'BRA', 'CHN', 'EGY', 'SAU']) assert.equal(officeExit(base.countries[id]), 0, id);
  assert.ok(Math.abs(1 - (1 - exitChance(0.2, 6)) ** 2 - exitChance(0.2, 12)) < 1e-9);
});

test('a játszott ország: a dokumentált kormányfői tisztség ugyanazzal a rátával forog, az utód kitalált, a hír semleges', () => {
  const w0 = copy(base); let out = 0; const N = 700, pm0 = w0.nation.government!.pm; assert.ok(w0.nation.actors[pm0].q);
  for (let k = 0; k < N; k++) { const w = { ...w0, rng: { ...w0.rng, actors: seedState(`tisztség/${k}`) }, nation: structuredClone(w0.nation) } as World, L = w.countries.HUN.leader; stepActors(w); if (w.nation.government!.pm !== pm0) out++; w.countries.HUN.leader = L; }
  const want = N * exitChance(OFFICE_EXIT.parl, 1); assert.ok(Math.abs(out - want) < 4 * Math.sqrt(want), `${out} távozás, várt ${want.toFixed(1)}`);
  const w = copy(base); tick(w); const n = w.nation, old = n.actors[n.government!.pm]; retire(w, old, false); watchPolitics(w); const a = n.actors[n.government!.pm];
  assert.ok(a.active && !a.q && !realNames().has(a.name), 'kitalált utód, bár a pártnak kezdetben csak valós politikusai vannak'); assert.equal(a.party, n.government!.parties[0]); assert.equal(n.parties.find((p) => p.id === a.party)!.leader, a.id); assert.equal(w.countries.HUN.leader, a.name);
  const c = n.chron!.find((x) => x.kind === 'pm')!; assert.equal(c.why![0], `az előző kormányfő ${LEFT}`); const news = n.news.filter((x) => (x.title + x.body).includes(old.name) && x.day === w.day); assert.ok(news.length); for (const x of news) { assert.ok(x.body.endsWith(SIM)); assert.ok(!/éves|lemond|visszavonul/i.test(x.title + x.body)); }
});

test('régi mentés: a határidők az első havi lépésben egyszer pótlódnak, a kezdőnapival azonos értékkel', () => {
  const w = JSON.parse(JSON.stringify(world('megbízatás-2'))) as World, want = new Map(Object.values(w.countries).filter((c) => c.headUntil != null && !c.inst.rules).map((c) => [c.id, [c.headUntil, c.headTerms]]));
  delete w.hdt; for (const id of want.keys()) { const c = w.countries[id]; delete c.headUntil; delete c.headTerms; delete c.inst.head.maxTerms; }
  for (let i = 0; i < 3 || ymd(w.day).d !== 1; i++) tick(w); let same = 0; for (const [id, v] of want) { const c = w.countries[id]; if ((v[0] as number) > w.day && holder(c)?.q) { assert.deepEqual([c.headUntil, c.headTerms], v, id); same++; } } assert.ok(same > 110 && w.hdt === 1, `${same}`);
  const c = w.countries.GRC; delete c.headUntil; tick(w); for (let i = 0; i < 31; i++) tick(w); assert.equal(c.headUntil, undefined, 'a pótlás egyszeri');
});

test('határidő nélküli tisztség: a megüresedés esélye az életkorral nő; a dokumentált idős uralkodók és vezetők húsz év alatt átadják a helyüket, a közös korona országai a székhelyet követik, a szöveg semleges', () => {
  assert.ok(lifeExit(50, 5) < 0.02 && lifeExit(80, 5) > 0.1 && lifeExit(95, 5) > 0.25); assert.ok(lifeExit(70, 5) < lifeExit(80, 5) && lifeExit(80, 5) < lifeExit(90, 5)); assert.equal(lifeExit(0, 10), 0.038); assert.equal(lifeExit(0, 60), 0.09);
  const w = world('megbízatás-3'), y0 = ymd(w.day).y, old = new Map<string, { q: string; born: number; name: string }>();
  /* a kezdőnapon legalább 70 éves dokumentált, határidő nélküli tisztséget betöltő személyek (örökletes államfők, a zárt rendszerek vezetői) */
  for (const c of Object.values(w.countries)) { if (c.id === w.focus) continue; const a = holder(c); if (a?.q && a.born && y0 - a.born >= 70 && (c.inst.head.by === 'hereditary' || (noContest(c) && c.headUntil == null))) old.set(c.id, { q: a.q, born: a.born, name: a.name }); }
  assert.ok(old.size >= 15 && old.has('GBR') && old.has('SWE'), `${old.size}`); const realms = Object.values(w.countries).filter((c) => c.id !== 'GBR' && c.headQ === w.countries.GBR.headQ).map((c) => c.id); assert.ok(realms.length >= 10, `${realms.length}`);
  for (let i = 0; i < 20 * 365; i++) tick(w);
  const still = [...old].filter(([id, o]) => holder(w.countries[id])?.q === o.q); assert.ok(still.length <= 2, `húsz év múlva is hivatalban: ${still.map(([id]) => id).join(', ')}`);
  const gbr = w.countries.GBR; assert.ok(!gbr.headQ && gbr.head && gbr.pol!.form === 'monarchy'); assert.ok(holder(gbr).born >= old.get('GBR')!.born + 22 && ymd(w.day).y - holder(gbr).born >= 18, `az utód egy nemzedékkel fiatalabb: ${holder(gbr).born}`);
  /* a szereplők és a nevek mindig egyeznek (a trónváltás után is azonnal) */
  for (const c of Object.values(w.countries)) { if (c.id === w.focus || !c.elite) continue; const E = c.elite; if (c.head && E.hos) assert.equal(E.p[E.hos].name, c.head, `${c.id}: az államfő neve és személye`); assert.equal(E.hog ? E.p[E.hog].name : '', c.leader || '', `${c.id}: a kormányfő neve és személye`); } for (const id of realms) { const c = w.countries[id]; if (c.pol!.form === 'monarchy' && c.pol!.con?.seat === 'GBR' && c.head) { assert.equal(c.head, gbr.head, `${id}: a közös korona uralkodója`); assert.ok(!c.headQ, id); } }
  /* a dokumentált személy távozásáról szóló bejegyzések: csak a megengedett ok, életkor és esély nélkül */
  let n = 0; for (const [id, o] of old) { const c = w.countries[id]; for (const e of c.pol!.con?.h ?? []) if (e.k === 'throne' && /távozott/.test(e.why.join(' '))) { n++; assert.match(e.why[0], /^(az előző uralkodó távozott a tisztségből; utódlás a trónöröklés rendje szerint|a hatalom birtokosa távozott a tisztségből) \(szimulált esemény\)$/, id); assert.ok(!/éves|életkor|esély|havi/.test(e.why.join(' ') + e.t), `${id}: ${e.why.join(' | ')}`); }
    for (const e of c.elite!.log) if (e.k === 'exit' && e.t.includes(o.name)) { assert.ok(e.why.length === 1 && (e.why[0] === LEFT || e.why[0] === EXPIRED), `${id}: ${e.why.join(' | ')}`); assert.ok(!/éves|életkor/.test(e.t), id); } }
  assert.ok(n >= 3, `${n} trónváltás dokumentált uralkodó után`);
});
