/** Valós politikusok dokumentált ideológiai besorolása: az adatfájl épsége, a megfeleltetési tábla teljessége és a betöltő függvények. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { HU, WORLD, HIST_PEOPLE } from '../src/people/db.ts';
import { AXES } from '../src/polity/dims.ts';
import { TRAITS } from '../src/actors/create.ts';
import { STANCES, STANCE_AXES, STANCE_NOTE, ideologyDef, partyStanceOfReal, stanceFrom, stanceOfReal, stanceValid, type StanceItem } from '../src/polity/stances.ts';

interface MapEntry { en: string; hu?: string; v?: (number | null)[]; pop?: number; rad?: number; why?: string; note?: string }
const MAP = JSON.parse(fs.readFileSync(new URL('../tools/data/ideology-map.json', import.meta.url), 'utf8')) as { axes: string[]; reasons: Record<string, string>; map: Record<string, MapEntry>; unmapped: Record<string, MapEntry>; skip: Record<string, MapEntry> };
const QID = /^Q\d+$/, DATE = /^\d{4}-\d\d-\d\d$/, pct = (x: unknown): boolean => Number.isInteger(x) && (x as number) >= 0 && (x as number) <= 100;
const SETS = { hu: new Set(HU.people.map((p) => p.q)), world: new Set(WORLD.people.map((p) => p.q)), hist: new Set(HIST_PEOPLE.map((p) => p.q)) }, ALL = new Set([...SETS.hu, ...SETS.world, ...SETS.hist]);
const lists = (): StanceItem[][] => [...Object.values(STANCES.people), ...Object.values(STANCES.parties).map((p) => p.i)];
const close = (a: number | null | undefined, b: number | null | undefined, msg: string): void => { if (a == null || b == null) assert.equal(a ?? null, b ?? null, msg); else assert.ok(Math.abs(a - b) < 1e-9, `${msg}: ${a} ≠ ${b}`); };
/** a betöltőtől független számolás: a megfeleltetett értékek egyszerű átlaga tengelyenként */
const avg = (items: StanceItem[], k: number): number | null => { const l = items.map((it) => STANCES.ideologies[it.i].v[k]).filter((x): x is number => x !== null); return l.length ? l.reduce((a, b) => a + b, 0) / l.length / 100 : null; };

test('besorolások: a fájl fejléce megnevezi a forrást, a licencet és a lekérdezés napját; a tengelyértékek becslésként vannak jelölve', () => {
  assert.equal(STANCES.status, 'documented'); assert.equal(STANCES.mapping, 'estimate'); assert.match(STANCES.source, /Wikidata/); assert.match(STANCES.source, /P1142/); assert.equal(STANCES.url, 'https://www.wikidata.org'); assert.equal(STANCES.license, 'CC0 1.0'); assert.match(STANCES.retrieved, DATE);
  for (const must of ['nem a személy önmeghatározása', 'modellbecslései', 'személyiségjegyet', 'nem a személy saját álláspontja', 'kis részének']) assert.ok(STANCES.note.includes(must), `a megjegyzésből hiányzik: ${must}`);
  assert.deepEqual(STANCES.axes, AXES); assert.deepEqual([...STANCE_AXES], AXES);
  assert.match(STANCE_NOTE.own, /nem a személy önmeghatározása/); assert.match(STANCE_NOTE.party, /nem a személy saját álláspontja/); assert.match(STANCE_NOTE.axes, /becslés/);
  assert.ok(fs.statSync(new URL('../data/people/stances.json', import.meta.url)).size < 200_000, 'a fájl 200 kB alatt marad');
});

test('besorolások: a lefedettségi számok a személyi adatbázisokból és a fájl tartalmából újraszámolva egyeznek; saját besorolása csak a személyek kis részének van', () => {
  const own = Object.keys(STANCES.people), party = Object.keys(STANCES.party);
  for (const [k, set] of Object.entries({ ...SETS, all: ALL })) assert.deepEqual(STANCES.coverage[k as 'hu'], { n: set.size, own: own.filter((q) => set.has(q)).length, party: party.filter((q) => set.has(q)).length }, `lefedettség: ${k}`);
  assert.ok(own.length > 0 && own.length < 0.1 * ALL.size, `saját besorolás: ${own.length} személy`); assert.ok(party.length > own.length);
});

test('besorolások: érvényes tartományok, minden használt tétel definiált, minden személy szerepel a személyi adatbázisban', () => {
  for (const [id, d] of Object.entries(STANCES.ideologies)) {
    assert.match(id, QID); assert.ok(d.en.length > 1 && d.hu.length > 1, `címke: ${id}`); assert.equal(d.v.length, AXES.length);
    for (const x of d.v) assert.ok(x === null || pct(x), `tengelyérték: ${id}`); for (const x of [d.pop, d.rad]) assert.ok(x === undefined || pct(x), `jelzés: ${id}`);
    const empty = d.v.every((x) => x === null) && d.pop === undefined && d.rad === undefined;
    assert.equal(empty, d.x !== undefined, `${id}: tengelyérték nélküli tételnél indok áll, a megfeleltetettnél nem`); if (d.x) assert.ok(STANCES.reasons[d.x], `indok: ${d.x}`);
  }
  const used = new Set<string>();
  for (const l of lists()) { assert.ok(l.length > 0);
    for (const it of l) { assert.ok(ideologyDef(it.i), `nem definiált tétel: ${it.i}`); used.add(it.i); for (const d of [it.s, it.e, it.t]) if (d !== undefined) assert.match(d, DATE); if (it.s && it.e) assert.ok(it.s <= it.e); assert.ok(it.a === undefined || it.a === 1); assert.ok(it.r === undefined || it.r === 1); }
    assert.equal(new Set(l.map((it) => `${it.i}|${it.s ?? ''}|${it.e ?? ''}|${it.t ?? ''}`)).size, l.length, 'ismétlődő állítás'); }
  assert.deepEqual([...used].sort(), Object.keys(STANCES.ideologies).sort(), 'minden definiált tétel elő is fordul');
  for (const q of [...Object.keys(STANCES.people), ...Object.keys(STANCES.party)]) assert.ok(ALL.has(q), `ismeretlen személy: ${q}`);
  const refd = new Set<string>(); for (const m of Object.values(STANCES.party)) { assert.ok(STANCES.parties[m.p], `ismeretlen párt: ${m.p}`); refd.add(m.p); if (m.s) assert.match(m.s, DATE); if (m.e) assert.match(m.e, DATE); }
  for (const [q, p] of Object.entries(STANCES.parties)) { assert.match(q, QID); assert.ok(p.n.length > 0 && !QID.test(p.n), `pártnév: ${q}`); assert.ok(refd.has(q), `egyetlen személyhez sem tartozó párt: ${q}`); }
  for (const [q, x] of Object.entries(STANCES.excluded)) { assert.ok(!STANCES.ideologies[q], `kihagyott tétel mégis szerepel: ${q}`); assert.ok(STANCES.reasons[x.why]); assert.ok(x.n[0] + x.n[1] > 0); }
});

test('megfeleltetési tábla: minden előforduló tétel pontosan egy listában áll, a fájl értékei a táblából származnak, a kihagyott tétel sehol nem fordul elő', () => {
  assert.deepEqual(MAP.axes, AXES);
  const keys = [...Object.keys(MAP.map), ...Object.keys(MAP.unmapped), ...Object.keys(MAP.skip)]; assert.equal(new Set(keys).size, keys.length, 'egy tétel több listában');
  for (const [id, d] of Object.entries(STANCES.ideologies)) {
    const m = MAP.map[id], u = MAP.unmapped[id]; assert.ok(m || u, `nincs megfeleltetve és nincs indokolva: ${id} ${d.en}`); assert.ok(!MAP.skip[id]);
    if (m) { assert.deepEqual(d.v, m.v); assert.equal(d.pop, m.pop); assert.equal(d.rad, m.rad); assert.equal(d.x, undefined); } else { assert.equal(d.x, u.why); assert.ok(MAP.reasons[u.why!]); }
    assert.equal(d.own === 1, !!(m ?? u).hu, `${id}: a program saját magyar megnevezése jelölve`); if (d.own) assert.equal(d.hu, (m ?? u).hu);
  }
  for (const id of Object.keys(STANCES.excluded)) assert.ok(MAP.skip[id], `a kihagyás nincs indokolva a táblában: ${id}`);
  for (const [id, m] of Object.entries(MAP.map)) { assert.ok(m.v && m.v.length === AXES.length && m.v.every((x) => x === null || pct(x)), id); assert.ok(m.v.some((x) => x !== null) || m.pop !== undefined || m.rad !== undefined, `üres megfeleltetés: ${id}`); }
  for (const l of [MAP.unmapped, MAP.skip]) for (const [id, m] of Object.entries(l)) assert.ok(m.why && MAP.reasons[m.why], `indok: ${id}`);
});

test('megfeleltetési tábla: a becslések egymáshoz képest következetesek', () => {
  const v = (id: string, ax: string): number => { const x = MAP.map[id]?.v?.[AXES.indexOf(ax as 'econ')]; assert.ok(typeof x === 'number', `${id} ${ax}`); return x as number; };
  const rising = (ax: string, ids: string[]): void => { for (let i = 1; i < ids.length; i++) assert.ok(v(ids[i - 1], ax) < v(ids[i], ax), `${ax}: ${MAP.map[ids[i - 1]].en} < ${MAP.map[ids[i]].en}`); };
  rising('econ', ['Q6186', 'Q7272', 'Q121254', 'Q201712', 'Q6216', 'Q729119', 'Q178598']); // kommunizmus < szocializmus < szociáldemokrácia < szociálliberalizmus < liberalizmus < gazdasági liberalizmus < libertarianizmus
  rising('econ', ['Q164597', 'Q737014', 'Q6587194', 'Q844072', 'Q76074']); // baloldal < balközép < közép < jobbközép < jobboldal
  rising('soc', ['Q821102', 'Q6216', 'Q209158', 'Q7169', 'Q1414298']); // progresszivizmus < liberalizmus < kereszténydemokrácia < konzervativizmus < szociálkonzervativizmus
  rising('auth', ['Q178598', 'Q6216', 'Q2853246']); // libertarianizmus < liberalizmus < antiliberalizmus
  rising('nat', ['Q3781399', 'Q59599', 'Q6235']); // Európa-pártiság < polgári nacionalizmus < nacionalizmus
  assert.ok(v('Q852739', 'soc') >= v('Q7169', 'soc') && v('Q852739', 'nat') >= 65, 'a nemzeti konzervativizmus a társadalmi és a nemzeti tengelyen is magas');
  assert.deepEqual(MAP.map.Q1331440.v, MAP.map.Q6235.v, 'országváltozat = általános tétel (nacionalizmus)'); assert.deepEqual(MAP.map.Q125531089.v, MAP.map.Q7169.v, 'országváltozat = általános tétel (konzervativizmus)');
  for (const id of ['Q180490', 'Q436860', 'Q11900614']) assert.ok((MAP.map[id].pop ?? 0) >= 60, `populizmus jelzés: ${id}`);
});

test('stanceOfReal: ismeretlen azonosítóra nincs adat; ismert személyre a megfeleltetett értékek átlaga és a forrástételek listája', () => {
  for (const q of ['Q0', '', 'constructor', '__proto__', 'NVI-1', null, undefined]) { assert.equal(stanceOfReal(q), undefined); assert.equal(partyStanceOfReal(q), undefined); }
  // akinek a forrás nem ad besorolást, arról a program sem állít semmit
  const none = HU.people.find((p) => !STANCES.people[p.q])!; assert.ok(none); assert.equal(stanceOfReal(none.q), undefined);
  let multi = 0;
  for (const [q, items] of Object.entries(STANCES.people)) {
    const open = items.filter((it) => !it.e), s = stanceOfReal(q); if (!open.length) { assert.equal(s, undefined); continue; }
    assert.ok(s, q); assert.deepEqual(Object.keys(s).filter((k) => !['v', 'n', 'pop', 'rad', 'src'].includes(k)), []); assert.equal(s.v.length, AXES.length);
    AXES.forEach((_, k) => { close(s.v[k], avg(open, k), `${q} ${AXES[k]}`); assert.equal(s.n[k], open.filter((it) => STANCES.ideologies[it.i].v[k] !== null).length); if (s.v[k] !== null) assert.ok(s.v[k]! >= 0 && s.v[k]! <= 1); });
    assert.deepEqual(s.src.map((x) => x.id), open.map((it) => it.i)); for (const x of s.src) { assert.equal(x.hu, STANCES.ideologies[x.id].hu); assert.equal(x.mapped, !STANCES.ideologies[x.id].x); assert.ok(x.kind === 'ideológia' || x.kind === 'irányultság'); }
    if (open.filter((it) => !STANCES.ideologies[it.i].x).length >= 2) multi++;
  }
  assert.ok(multi > 0, 'van több megfeleltetett tételből átlagolt személy');
});

test('stanceFrom: egyszerű átlag tengelyenként, a tengelyről hallgató tétel nem számít bele; a populizmus és a radikalizmus jelzése csak a rá utaló tételekből', () => {
  const sd = STANCES.ideologies.Q121254, cl = STANCES.ideologies.Q737014, nat = STANCES.ideologies.Q6235, pop = STANCES.ideologies.Q180490; assert.ok(sd && cl && nat && pop, 'a négy gyakori tétel szerepel a fájlban');
  const s = stanceFrom([{ i: 'Q121254' }, { i: 'Q737014', a: 1 }, { i: 'Q6235' }, { i: 'Q180490' }])!;
  close(s.v[0], (sd.v[0]! + cl.v[0]!) / 200, 'gazdaság: a szociáldemokrácia és a balközép átlaga'); close(s.v[1], sd.v[1]! / 100, 'társadalmi értékrend: csak a szociáldemokrácia szól róla'); assert.equal(s.v[2], null); close(s.v[3], nat.v[3]! / 100, 'nemzet: csak a nacionalizmus');
  assert.deepEqual(s.n, [2, 1, 0, 1]); close(s.pop, pop.pop! / 100, 'populizmus'); assert.equal(s.rad, undefined);
  assert.deepEqual(s.src.map((x) => x.kind), ['ideológia', 'irányultság', 'ideológia', 'ideológia']);
  assert.equal(stanceFrom([]), undefined); assert.equal(stanceFrom([{ i: 'Q0' }]), undefined);
  // tengelyérték nélkül megtartott tétel: dokumentált besorolásként megjelenik, de értéket nem ad
  const bare = Object.entries(STANCES.ideologies).find(([, d]) => d.x)!; const b = stanceFrom([{ i: bare[0] }])!; assert.deepEqual(b.v, [null, null, null, null]); assert.equal(b.src[0].mapped, false);
});

test('stanceFrom: az állítás időbeli érvényessége (kezdet, vég, időpont) számít', () => {
  const a: StanceItem = { i: 'Q121254' }, b: StanceItem = { i: 'Q6235', s: '2010-01-01', e: '2015-12-31' }, c: StanceItem = { i: 'Q180490', t: '2020-06-01' };
  assert.ok(stanceValid(a) && stanceValid(a, '1990-01-01')); assert.ok(!stanceValid(b), 'nap nélkül a lezárt állítás nem érvényes'); assert.ok(stanceValid(b, '2012-05-05') && !stanceValid(b, '2009-12-31') && !stanceValid(b, '2016-01-01'));
  assert.ok(stanceValid(c) && stanceValid(c, '2021-01-01') && !stanceValid(c, '2019-01-01'));
  assert.deepEqual(stanceFrom([a, b, c])!.src.map((x) => x.id), ['Q121254', 'Q180490']); assert.deepEqual(stanceFrom([a, b, c], '2012-05-05')!.src.map((x) => x.id), ['Q121254', 'Q6235']); assert.equal(stanceFrom([b], '2000-01-01'), undefined);
  assert.equal(stanceFrom([b], '2012-05-05')!.src[0].until, '2015-12-31'); assert.equal(stanceFrom([c])!.src[0].from, '2020-06-01');
});

test('partyStanceOfReal: pártszintű háttér a párt megnevezésével; a dokumentált belépés előtti napra nincs adat', () => {
  const [q, m] = Object.entries(STANCES.party).find(([, x]) => x.s && STANCES.parties[x.p].i.some((it) => !it.e))!, p = STANCES.parties[m.p], s = partyStanceOfReal(q)!;
  assert.ok(s); assert.equal(s.party.id, m.p); assert.equal(s.party.name, p.n); assert.equal(s.party.since, m.s); assert.deepEqual(s.v, stanceFrom(p.i)!.v); assert.ok(s.src.length > 0);
  assert.equal(partyStanceOfReal(q, '0001-01-01'), undefined); assert.ok(partyStanceOfReal(q, '2999-01-01'));
  const without = HU.people.find((x) => !STANCES.party[x.q]); if (without) assert.equal(partyStanceOfReal(without.q), undefined);
  // lezárult tagság: a párt a személy legutóbbi pártja, és ezt jelzés mutatja; a tagság ideje alatti napra nincs jelzés
  const ended = Object.entries(STANCES.party).find(([, x]) => x.e && x.s && x.s < x.e && STANCES.parties[x.p].i.some((it) => !it.s && !it.e && !it.t));
  if (ended) { assert.equal(partyStanceOfReal(ended[0])!.party.former, true); assert.equal(partyStanceOfReal(ended[0])!.party.until, ended[1].e); assert.equal(partyStanceOfReal(ended[0], ended[1].s)!.party.former, undefined); }
  assert.equal(s.party.former, m.e ? true : undefined);
  // a pártszintű adat nem keveredik a személy saját besorolásával
  const both = Object.keys(STANCES.people).find((x) => STANCES.party[x]); if (both) assert.notEqual(stanceOfReal(both)?.src, partyStanceOfReal(both)?.src);
});

test('besorolások: a fájl kizárólag ideológiai besorolást tartalmaz, személyiségjegyet és minősítést nem', () => {
  assert.deepEqual(Object.keys(STANCES).sort(), ['axes', 'checked', 'coverage', 'excluded', 'ideologies', 'license', 'mapping', 'note', 'parties', 'party', 'people', 'reasons', 'retrieved', 'source', 'status', 'url'].sort());
  const only = (o: object, ok: string[], what: string): void => { for (const k of Object.keys(o)) assert.ok(ok.includes(k), `nem várt mező (${what}): ${k}`); };
  for (const l of lists()) for (const it of l) { only(it, ['i', 'a', 's', 'e', 't', 'r'], 'állítás'); assert.match(it.i, QID); }
  for (const m of Object.values(STANCES.party)) only(m, ['p', 's', 'e'], 'párttagság'); for (const p of Object.values(STANCES.parties)) only(p, ['n', 'i'], 'párt'); for (const d of Object.values(STANCES.ideologies)) only(d, ['en', 'hu', 'own', 'v', 'pop', 'rad', 'x'], 'tétel');
  // a forrásból átvett szöveg (címke, pártnév) rövid, és nem tartalmaz vezérlőkaraktert vagy HTML-jelet
  for (const t of [...Object.values(STANCES.ideologies).flatMap((d) => [d.en, d.hu]), ...Object.values(STANCES.parties).map((p) => p.n), ...Object.values(STANCES.excluded).flatMap((x) => [x.en, x.hu ?? ''])]) assert.ok(t.length <= 120 && !/[\u0000-\u001f\u007f<>]/.test(t), `nem megengedett karakter vagy túl hosszú szöveg: ${t}`);
  // személyenként csak tételazonosító és dátum áll: szabad szöveg, jellemzés, életrajzi adat nem
  for (const l of Object.values(STANCES.people)) for (const it of l) for (const x of Object.values(it)) assert.ok(x === 1 || QID.test(String(x)) || DATE.test(String(x)));
  // a játék jellemvonásai és más személyes jellemzők nem szerepelhetnek tételként
  const traits = new Set([...TRAITS, 'machiavellianism', 'narcissism', 'opportunism', 'charisma', 'honesty', 'corruption', 'nepotism', 'cronyism', 'kleptocracy', 'fascism', 'neo-fascism', 'nazism', 'neo-nazism', 'far-right', 'far-left', 'right-wing extremism', 'totalitarianism', 'authoritarianism']);
  for (const [id, d] of Object.entries(STANCES.ideologies)) assert.ok(!traits.has(d.en.toLowerCase()), `nem ideológiai vagy minősítő tétel: ${id} ${d.en}`);
  // a táblában személyes jellemzőként vagy minősítésként kihagyott tétel sem személynél, sem pártnál nem szerepel
  const banned = new Set(Object.keys(MAP.skip)); assert.ok(banned.size > 0); for (const l of lists()) for (const it of l) assert.ok(!banned.has(it.i), `kihagyott tétel szerepel: ${it.i}`);
  for (const id of ['Q472246', 'Q126692', 'Q6223']) assert.ok(MAP.skip[id], `a táblában kihagyottként áll: ${id}`);
});
