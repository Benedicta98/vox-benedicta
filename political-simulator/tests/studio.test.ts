/** A Meridián egységes műsorgenerátora és stúdiókiadása: új műsorok, szóvivő-szabály, valós és fiktív szereplős változat. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { newGame } from '../src/game/newgame.ts';
import { tick } from '../src/game/tick.ts';
import { HU } from '../src/people/db.ts';
import { GENRES, economyProgram, program, reviewProgram, reviewYear, worldProgram } from '../src/tv/programs.ts';
import { debateProgram, houseProgram, interviewProgram, isStandIn, newsProgram, pressProgram, speaker, type Program } from '../src/tv/rundown.ts';
import { fictionalNames, fictionalWorld, leaks, rename, studioShow, type StudioShow } from '../src/tv/studio.ts';
import { simulate } from '../tools/unreal/show.ts';
import type { World } from '../src/world/types.ts';

const W = simulate('studio-teszt', 'hu-2026-12', 1400), REAL = new Set(HU.people.map((p) => p.n));
const texts = (p: Program): string => JSON.stringify([p.title, p.cast, p.lines, p.ticker]);
const flat = (s: StudioShow): string => JSON.stringify({ ...s, source: null });
/** a valós magyar politika jellegzetes szavai: a fiktív kiadásban egyik sem maradhat */
const STEMS = ['fidesz', 'kdnp', 'jobbik', 'mszp', 'mkkp', 'mi hazánk', 'demokratikus koalíció', 'tisztelet és szabadság', 'orbán viktor', 'magyar péter', 'toroczkai', 'gyurcsány', 'karácsony gergely', 'sulyok tamás'];

test('Mérleg, Világtükör, Évkönyv: csak a csatorna kitalált munkatársai szólalnak meg, és a műsor ismételhető', () => {
  for (const make of [economyProgram, worldProgram, (w: World) => reviewProgram(w)!]) {
    const p = make(W); assert.ok(p.lines.length >= 7, `${p.title}: ${p.lines.length} megszólalás`); assert.ok(p.cast.every((c) => c.host && !c.actor), p.title);
    assert.ok(p.cast.every((c) => !REAL.has(c.name)), 'a munkatárs neve nem egyezik valós politikuséval'); assert.ok(p.lines.every((l) => l.who < p.cast.length && l.text.length > 8));
    assert.equal(texts(make(W)), texts(p), `${p.title}: ugyanabból az állapotból ugyanaz a műsor`); assert.ok(p.lines.some((l) => l.g && ['line', 'bars', 'seats', 'cards'].includes(l.g.k)), 'van adatgrafika');
  }
});

test('Mérleg: a kimondott számok a gazdaság mért állapotával egyeznek', () => {
  const p = economyProgram(W), e = W.countries[W.focus].eco, all = p.lines.map((l) => l.text).join(' '), pc = (x: number, d = 1): string => (x * 100).toFixed(d).replace('.', ',') + '%';
  assert.ok(all.includes(`éves növekedése ${pc(e.growth)}`), all.slice(0, 400)); assert.ok(all.includes(`Az infláció ${pc(e.infl)}`)); assert.ok(all.includes(`A munkanélküliség ${pc(e.unemp)}`)); assert.ok(all.includes(`hiánya a GDP ${pc(e.deficit)}-a`));
  const cards = p.lines.map((l) => l.g).find((g) => g?.k === 'cards' && g.title === 'A gazdaság állapota'); assert.ok(cards && cards.k === 'cards'); assert.equal(cards.rows[0][1], pc(e.growth)); assert.equal(cards.rows[1][1], pc(e.infl));
});

test('Évkönyv: a krónika adott évéből készül, a választás számai a jegyzőkönyvből valók', () => {
  const y = reviewYear(W), p = reviewProgram(W, y)!; assert.match(p.title, new RegExp(`Évkönyv ${y}`));
  const el = W.nation.elections.filter((x) => x.simulated && x.kind === 'parliament').pop(); assert.ok(el, 'volt szimulált országgyűlési választás');
  const py = new Date(Date.UTC(1970, 0, 1) + el.day * 864e5).getUTCFullYear(), q = reviewProgram(W, py)!, g = q.lines.map((l) => l.g).find((x) => x?.k === 'seats'); assert.ok(g && g.k === 'seats', 'a választás évében mandátumgrafika van');
  const top = Object.entries(el.seats).sort((a, b) => b[1] - a[1])[0]; assert.equal(g.rows[0][2], top[1]); assert.equal(g.total, Object.values(el.seats).reduce((a, b) => a + b, 0));
  assert.ok(q.lines.some((l) => l.text.includes(`${top[1]} helyet`)), 'a mondat ugyanazt a mandátumszámot mondja');
  assert.equal(reviewProgram(W, 1990), null, 'a játék kezdete előtti évről nincs évkönyv');
});

test('Szóvivő-szabály: valós személy sem szereplőként, sem megszólalóként, sem idézettként nincs a műsorokban', () => {
  const w = newGame({ seed: 'szovivo', mode: 'observer', scenario: 'hu-2026-12', country: 'HUN' }), n = w.nation; for (let i = 0; i < 120; i++) tick(w);
  const real = Object.values(n.actors).filter((a) => a.q && a.active), names = new Set(real.map((a) => a.name)), pm = n.actors[n.government!.pm]; assert.ok(pm.q, 'a kezdő kormányfő dokumentált személy');
  const opp = n.parties.filter((p) => p.active && p.leader && !n.government!.parties.includes(p.id)).map((p) => n.actors[p.leader]).find((a) => a?.q)!; assert.ok(opp, 'van dokumentált ellenzéki pártvezető');
  const bill = n.bills.find((b) => b.votes) ?? n.bills[0], progs = [pressProgram(w, pm), interviewProgram(w, opp), debateProgram(w), newsProgram(w), ...(bill ? [houseProgram(w, bill)] : [])];
  for (const p of progs) {
    for (const c of p.cast) { assert.ok(!c.actor || !n.actors[c.actor]?.q, `${p.title}: valós szereplő a stábban (${c.name})`); assert.ok(!names.has(c.name), `${p.title}: ${c.name}`); }
    for (const l of p.lines) { if (l.g?.k === 'quote') assert.ok(!names.has(l.g.name), `idézet valós személytől: ${l.g.name}`); assert.ok(!/\S+ \S+ (így fogalmazott|szavaival|szerint): /.test(l.text) || ![...names].some((nm) => l.text.includes(`${nm} így fogalmazott`) || l.text.includes(`${nm} szavaival`) || l.text.includes(`${nm} szerint:`)), l.text); }
  }
  const sp = speaker(w, pm); assert.ok(isStandIn(sp) && !sp.q && sp.role === 'kormányszóvivő'); assert.equal(speaker(w, pm).name, sp.name, 'a szóvivő neve állandó'); assert.equal(speaker(w, opp, 'party').role, 'szóvivő'); assert.equal(speaker(w, opp, 'house').role, 'vezérszónok');
  const fict = Object.values(n.actors).find((a) => !a.q && a.kind === 'politician')!; assert.equal(speaker(w, fict), fict, 'kitalált szereplőt maga képvisel');
  assert.match(pressProgram(w, pm).cast[0].role, /kormányszóvivő/); assert.match(interviewProgram(w, opp).lines[0].text, /szóvivője/);
});

test('Egységes generátor: minden műfajból műsor készül, vagy jelzi, hogy most nincs miből', () => {
  for (const g of GENRES) { const p = program(W, g.kind); if (!p) { assert.ok(['breaking', 'review'].includes(g.kind), `${g.kind}: nincs műsor`); continue; } assert.equal(p.kind, g.kind); assert.ok(p.lines.length >= 4, g.kind); if (g.staffOnly) assert.ok(p.cast.every((c) => c.host), `${g.kind}: csak munkatársak`); }
  assert.throws(() => studioShow(W, 'election'), /nincs egységes kiadás/);
});

test('Stúdiókiadás valós nevekkel: a szerződés mezői, állandó SZIMULÁCIÓ felirat, a grafika adatai a kártyákkal egyeznek', () => {
  const before = JSON.stringify(W);
  for (const g of GENRES) {
    const s = studioShow(W, g.kind); if (!s) continue;
    assert.equal(s.format, 'gps-studio'); assert.equal(s.version, 1); assert.equal(s.kind, 'program'); assert.equal(s.genre, g.kind);
    assert.equal(s.source.status, 'simulated'); assert.equal(s.source.label, 'SZIMULÁCIÓ'); assert.equal(s.source.permanent, true); assert.equal(s.source.names, 'real'); assert.equal(s.source.publicExport, false); assert.match(s.source.note, /teljes hossza alatt/);
    assert.deepEqual(JSON.parse(JSON.stringify(s)), s); assert.equal(JSON.stringify(studioShow(W, g.kind)), JSON.stringify(s), 'ismételhető');
    for (let i = 1; i < s.cues.length; i++) assert.ok(s.cues[i].t >= s.cues[i - 1].t + s.cues[i - 1].dur - 0.011, `${g.kind}: átfedés`); assert.ok(s.cues.at(-1)!.t + s.cues.at(-1)!.dur <= s.duration);
    for (const c of s.cues) { assert.ok(c.speaker < s.cast.length); assert.ok(!/\d/.test(c.say), `felolvasandó szövegben számjegy: ${c.say}`); assert.ok(c.say.length > 3);
      if (c.chart?.kind === 'seats') { assert.equal(c.chart.rows!.reduce((a, r) => a + r.value, 0), c.chart.total); c.cards.forEach((k, i) => assert.equal(k.value, String(c.chart!.rows![i].value))); }
      if (c.chart?.kind === 'bars' && c.chart.unit === '%') c.cards.forEach((k, i) => { assert.match(k.value, /^-?\d+,\d%$/); assert.ok(Math.abs(parseFloat(k.value.replace(',', '.')) - c.chart!.rows![i].value) <= 0.0501, `kártya ${k.value}, diagram ${c.chart!.rows![i].value}`); }); }
    for (const p of s.cast) { assert.ok(!REAL.has(p.name), `valós személy a szereplők között: ${p.name}`); assert.ok(p.voice.pitch > 80 && p.voice.pitch < 260 && p.voice.rate > 0.9 && p.voice.rate < 1.1); }
    const ids = new Set(s.parties.map((p) => p.id)); for (const p of s.cast) assert.ok(!p.partyId || ids.has(p.partyId));
  }
  assert.equal(JSON.stringify(W), before, 'a kiadás a világ állapotát nem változtatja meg');
});

// számok a szövegben; a nevek részét képező számjegy (például egy külföldi párt rövidítésében: „M5S”) nem adat, a névcserével együtt eltűnik
const NUM = /(?<![\p{L}\d])\d+(,\d+)?(?!\p{L})/gu;
test('Fiktív szereplős változat: egyetlen ismert valós személy vagy párt neve sem marad, a számok ugyanazok', () => {
  for (const [seed, days] of [['studio-teszt', 0], ['fikt-a', 500], ['fikt-b', 900]] as const) {
    const w = days ? simulate(seed, 'hu-2026-12', days) : W, N = fictionalNames(w);
    for (const g of GENRES) {
      const f = studioShow(w, g.kind, { names: 'fictional' }), r = studioShow(w, g.kind); assert.equal(!!f, !!r, g.kind); if (!f || !r) continue;
      assert.equal(f.source.names, 'fictional'); assert.equal(f.source.publicExport, true); assert.equal(f.source.permanent, true); assert.match(f.source.note, /kitalált névre cserélte/);
      assert.deepEqual(leaks(f, N.check), [], `${seed}/${g.kind}`); const low = flat(f).toLowerCase(); for (const s of STEMS) assert.ok(!low.includes(s), `${seed}/${g.kind}: „${s}” maradt a kiadásban`);
      for (const p of HU.people) if (p.n.includes(' ')) assert.ok(!flat(f).includes(p.n), `${seed}/${g.kind}: ${p.n}`);
      assert.equal(JSON.stringify(studioShow(w, g.kind, { names: 'fictional' })), JSON.stringify(f), 'ismételhető');
      // a munkatársak műsoraiban a szerkezet és minden szám megegyezik a valós nevű változattal
      if (g.staffOnly) { assert.equal(f.cues.length, r.cues.length, g.kind); f.cues.forEach((c, i) => { assert.equal(c.screen, r.cues[i].screen); assert.deepEqual(c.chart?.rows?.map((x) => x.value), r.cues[i].chart?.rows?.map((x) => x.value)); assert.deepEqual(c.chart?.points, r.cues[i].chart?.points); assert.deepEqual(c.text.match(NUM), r.cues[i].text.match(NUM), `${g.kind}: a ${i}. megszólalás számai`); }); }
    }
  }
});

test('Fiktív világ: a másolatban nincs dokumentált személy, az eredeti világ érintetlen, a nevek a magból következnek', () => {
  const before = JSON.stringify(W), a = fictionalWorld(W), b = fictionalWorld(W); assert.equal(JSON.stringify(W), before);
  assert.equal(JSON.stringify(a.world), JSON.stringify(b.world), 'ugyanahhoz a világhoz ugyanazok a kitalált nevek');
  assert.ok(Object.values(a.world.nation.actors).every((x) => !x.q && !REAL.has(x.name))); assert.ok(a.world.nation.mps.every((m) => !m.q)); assert.ok(Object.values(a.world.countries).every((c) => !c.leaderQ && !c.headQ));
  assert.ok(a.world.nation.parties.every((p) => !p.real)); const shorts = a.world.nation.parties.filter((p) => p.active).map((p) => p.short); assert.equal(new Set(shorts).size, shorts.length, 'a pártok neve egyedi');
  // az azonosítók, a mandátumok és a támogatottság változatlanok
  assert.deepEqual(a.world.nation.parties.map((p) => p.id), W.nation.parties.map((p) => p.id)); assert.deepEqual(a.world.nation.mps.map((m) => m.party), W.nation.mps.map((m) => m.party)); assert.deepEqual(a.world.nation.support, W.nation.support);
  const other = fictionalWorld(simulate('masik-mag', 'hu-2026-12', 0)).world, pmA = a.world.nation.actors[W.nation.government!.pm]?.name; assert.ok(pmA); assert.notEqual(JSON.stringify(Object.values(other.nation.actors).slice(0, 30).map((x) => x.name)), JSON.stringify(Object.values(a.world.nation.actors).slice(0, 30).map((x) => x.name)), 'más maghoz más nevek');
});

test('Névcsere: a rag az új névhez igazodik, a településnevek és a köznevek érintetlenek', () => {
  const w = newGame({ seed: 'ragok', mode: 'observer', scenario: 'hu-2026-12', country: 'HUN' }), N = fictionalNames(w), R = (t: string): string => rename(t, N.all);
  const pm = R('Orbán Viktor'), tz = R('Tisza'); assert.notEqual(pm, 'Orbán Viktor'); assert.notEqual(tz, 'Tisza'); assert.ok(!REAL.has(pm));
  const out = R('Orbán Viktort, Orbán Viktornak és Orbán Viktorral együtt; Orbán Viktor-féle.'); assert.ok(!out.includes('Orbán')); assert.ok(out.includes(`${pm}-féle`)); assert.match(out, new RegExp(`${pm}(nak|nek)`)); assert.ok(!/Viktor/.test(out));
  assert.equal(R('Tiszafüred, Tiszaújváros és a Tisza-tó.'), 'Tiszafüred, Tiszaújváros és a Tisza-tó.', 'a településnevek maradnak');
  assert.match(R('A Tiszát és a Tiszával.'), new RegExp(`^Az? ${tz}\\S* és az? ${tz}\\S*\\.$`)); assert.ok(!R('a Fidesz–KDNP-nek és az MSZP-t').match(/Fidesz|KDNP|MSZP/));
  assert.equal(R('Együtt kell dolgozni. Párbeszéd kezdődött.'), 'Együtt kell dolgozni. Párbeszéd kezdődött.', 'mondat eleji köznév marad'); assert.ok(!R('Az Együtt és a Párbeszéd jelöltje.').match(/Együtt|Párbeszéd/));
  assert.equal(R('A gazdaság 2,1%-kal nő, a hiány a GDP 3,7%-a.'), 'A gazdaság 2,1%-kal nő, a hiány a GDP 3,7%-a.'); assert.match(R('az MSZP szerint'), /^az? \S+ szerint$/);
  const art = R('az MSZP'); assert.ok(/^(a [^aáeéiíoóöőuúüűAÁEÉIÍOÓÖŐUÚÜŰ]|az [aáeéiíoóöőuúüűAÁEÉIÍOÓÖŐUÚÜŰ])/.test(art), `névelő: ${art}`);
});

test('Tárolt minták: a kiadott fájlok megegyeznek azzal, amit a motor most készít', () => {
  const w = simulate('musor', 'hu-2026-12', 1500);
  for (const [file, kind, names] of [['show_program_economy.json', 'economy', 'real'], ['show_program_review_fiktiv.json', 'review', 'fictional']] as const) {
    const s = studioShow(w, kind, { names })!, path = new URL(`../tools/unreal/sample/${file}`, import.meta.url);
    assert.equal(fs.readFileSync(path, 'utf8'), JSON.stringify(s, null, 1) + '\n', `${file}: újra kell készíteni (node tools/unreal/show.ts ${kind} musor hu-2026-12 1500 tools/unreal/sample/${file}${names === 'fictional' ? ' fiktiv' : ''})`);
  }
});
