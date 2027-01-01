/** Az új és átalakított műsorok visszavezethetősége: minden mondat és ábra a szimuláció rekordjaiból következik, valós személy nem szólal meg. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { analysisProgram, breakingProgram, newsProgram, type Gfx, type Line, type Program } from '../src/tv/rundown.ts';
import { economyProgram, govProgram, reviewProgram, worldProgram } from '../src/tv/programs.ts';
import { brief, sayWhy } from '../src/tv/spoken.ts';
import { spoken } from '../src/tv/program-kit.ts';
import { houseGfx } from '../src/tv/world-show.ts';
import { candidate, fresh, HEAVY, HOLD, MAX, step } from '../src/ui/breaking.ts';
import { POSTS, type PostId } from '../src/gov/policies.ts';
import { ymd } from '../src/core/calendar.ts';
import { num } from '../src/i18n/hungarian.ts';
import { simulate } from '../tools/unreal/show.ts';
import { ROW } from '../src/world/data.ts';
import type { World } from '../src/world/types.ts';

const WORLDS = [simulate('studio-teszt', 'hu-2026-12', 1400), simulate('tv-ut', 'hu-2026-12', 2600)];
/** a hivatkozott rekord; undefined, ha nem létezik */
function record(w: World, ref: string): unknown {
  const n = w.nation, [k, ...r] = ref.split('/'), id = r.join('/');
  switch (k) {
    case 'news': return n.news.find((x) => x.id === id); case 'chron': return n.chron?.[+id]; case 'election': return n.elections.find((x) => x.id === id); case 'country': return w.countries[id]; case 'series': return n.series.v[id]; case 'party': return n.parties.find((p) => p.id === id);
    case 'gov': return n.government?.no === +id ? n.government : n.govs?.find((g) => g.no === +id); case 'global': return w.global; case 'war': return w.wars.find((x) => `${x.a}-${x.b}` === id); case 'intl': return id === 'state' ? w.intl : w.intl?.log[+id.split('/')[1]]; default: return undefined;
  }
}
const strings = (x: unknown): string => JSON.stringify(x);
/** a mondatban álló szereplő- és országnevek a hivatkozott rekordokban is szerepelnek */
function traced(w: World, p: Program): void {
  const n = w.nation, names = new Map(Object.values(n.actors).map((a) => [a.name, a.id])), cast = new Set(p.cast.map((c) => c.name));
  for (const l of p.lines) {
    assert.ok(Array.isArray(l.refs), `${p.title}: nincs hivatkozás: ${l.text}`);
    const rec = l.refs!.map((r) => { const q = record(w, r); assert.ok(q !== undefined, `${p.title}: nem létező rekord (${r}): ${l.text}`); return q; }), src = strings(rec), body = `${l.text} ${l.g ? strings(l.g) : ''}`;
    if (!l.refs!.length) { let t = l.text; for (const c of cast) t = t.replaceAll(c, ''); assert.ok(!/\d/.test(t.replace(/20\d\d|21\d\d/g, '')) , `${p.title}: szám hivatkozás nélkül: ${l.text}`); for (const nm of names.keys()) assert.ok(!t.includes(nm), `${p.title}: név hivatkozás nélkül (${nm}): ${l.text}`); for (const c of Object.keys(w.countries)) { const hu = ROW.get(c)?.hu; if (hu && hu.length > 5) assert.ok(!l.text.includes(hu), `${p.title}: ország hivatkozás nélkül (${hu}): ${l.text}`); } }
    else for (const [nm, id] of names) if (body.includes(nm) && !cast.has(nm)) assert.ok(src.includes(nm) || src.includes(`"${id}"`), `${p.title}: ${nm} nincs a hivatkozott rekordokban: ${l.text}`);
  }
}
/** közös szabályok: nincs hibás szöveg, nyers modellszám, idézet; csak a csatorna kitalált munkatársai beszélnek */
function decent(w: World, p: Program): void {
  const real = Object.values(w.nation.actors).filter((a) => a.q).map((a) => a.name); assert.ok(p.cast.every((c) => c.host && !c.actor && !real.includes(c.name)), p.title);
  for (const l of p.lines) {
    assert.ok(!/undefined|NaN|null|\[object|\s{2,}|\.\.|\(\)|: \./.test(l.text), `${p.title}: ${l.text}`); assert.ok(!/\d\/100|(?<!\d)0,\d\d(?!\d)/.test(l.text), `${p.title}: nyers modellszám: ${l.text}`);
    assert.notEqual(l.g?.k, 'quote'); assert.ok(l.text.length < 620, `${p.title}: túl hosszú (${l.text.length}): ${l.text}`);
    for (const nm of real) { assert.ok(!l.lower || l.geo || l.lower[0] !== nm, `valós személy a névtáblán: ${nm}`); assert.ok(!new RegExp(`${nm}( szerint|:| így| azt mondta| úgy véli| nyilatkoz| közölte)`).test(l.text), `valós személynek tulajdonított megszólalás: ${l.text}`); }
  }
}
const kinds = (p: Program): string[] => p.lines.flatMap((l) => (l.g ? [l.g.k] : [])), find = <K extends Gfx['k']>(p: Program, k: K): { l: Line; g: Extract<Gfx, { k: K }> } | undefined => { const l = p.lines.find((x) => x.g?.k === k); return l && { l, g: l.g as Extract<Gfx, { k: K }> }; };

test('Kormány és kinevezések: a kabinettábla a mostani kormány, minden esemény krónikabejegyzés, az ok a tárolt ok', () => {
  let formed = 0, appointed = 0, reasoned = 0;
  for (const w of WORLDS) {
    const before = JSON.stringify(w), p = govProgram(w)!, n = w.nation, g = n.government!; assert.ok(p); traced(w, p); decent(w, p); assert.equal(JSON.stringify(w), before); assert.deepEqual(govProgram(w), p, 'ismételhető');
    const c = find(p, 'cabinet')!.g; assert.equal(c.pm.name, n.actors[g.pm].name); assert.equal(c.posts.length, g.ministers.length);
    g.ministers.forEach((m, i) => { assert.equal(c.posts[i][0], POSTS[m.post as PostId] ?? c.posts[i][0]); assert.equal(c.posts[i][1], n.actors[m.actor].name); const P = n.parties.find((q) => q.id === m.party); assert.equal(c.posts[i][2], P?.short ?? 'pártonkívüli'); });
    const s = find(p, 'seats')!; assert.equal(s.g.rows.reduce((a, r) => a + r[2], 0), n.mps.length); assert.ok(s.l.text.includes(String(n.mps.filter((m) => !m.vacant && g.parties.includes(m.party)).length)), s.l.text);
    for (const l of p.lines) for (const r of l.refs!.filter((q) => q.startsWith('chron/'))) { const x = n.chron![+r.slice(6)]; if (l.refs!.length <= 2) assert.ok(l.text.includes(spoken(x)) || (x.why ?? []).some((y) => sayWhy(y) && l.text.includes(sayWhy(y))), `${spoken(x)} ↔ ${l.text}`); const m = /(?:Az ok: |idáig vezetett: )(.+)\.$/.exec(l.text); if (m) { reasoned++; for (const part of m[1].split('; ')) assert.ok((x.why ?? []).some((y) => sayWhy(y).includes(part)), `nem tárolt ok: ${part}`); } if (x.kind === 'gov') formed++; if (x.kind === 'minister') appointed++; }
    const b = find(p, 'bars'); if (b) { const last = b.g.rows.at(-1)!; assert.ok(Math.abs(last[2] - (w.day - g.since) / 365.25) < 1e-9); }
  }
  assert.ok(formed && appointed && reasoned, `kormányalakulás ${formed}, kinevezés ${appointed}, ok ${reasoned}`);
});
test('Világtükör: a betétek a hírek országai fölött járnak, a mandátumábra az ország mai pártjaiból áll', () => {
  for (const w of WORLDS) {
    const p = worldProgram(w); traced(w, p); decent(w, p); const film = p.lines.filter((l) => l.geo); assert.ok(film.length >= 3, `betétek: ${film.length}`); assert.ok(!p.lines[0].geo && !p.lines.at(-1)!.geo, 'a stúdió a keret');
    for (const l of film) { assert.ok(w.countries[l.geo!]); assert.equal(l.lower![0], ROW.get(l.geo!)!.hu); assert.ok(l.g, 'minden betéthez ábra tartozik'); const nw = l.refs!.find((r) => r.startsWith('news/')); if (nw) { const x = w.nation.news.find((q) => q.id === nw.slice(5))!; assert.equal(x.country, l.geo); assert.ok(l.text.startsWith(x.title.replace(/[„”]/g, '')), l.text); } if (l.g!.k === 'seats') assert.deepEqual(l.g, houseGfx(w.countries[l.geo!])); }
  }
});
test('Hírszöveg: a nyers mutatók az ábrára kerülnek, a mondat csak a hír állításait ismétli', () => {
  let scored = 0; for (const w of WORLDS) for (const x of w.nation.news.filter((q) => q.topic === 'world' || q.topic === 'diplomacy')) {
    const b = brief(x), words = (t: string): string[] => t.toLowerCase().match(/\p{L}{4,}/gu) ?? [], have = new Set(words(`${x.title} ${x.body} közrejátszott következmény után kezdeményezés háttere szavazásra hatott` /* a mondat saját kötőszavai: „A kezdeményezés háttere” az „Elakadt …” híreknél, „A szavazásra hatott” a népszavazásnál */)); assert.ok(!/\/100/.test(b.text), b.text); for (const q of words(b.text)) assert.ok(have.has(q), `új szó a hírben: ${q}: ${b.text}`);
    for (const q of b.text.match(/\d+(,\d+)?/g) ?? []) assert.ok(`${x.title} ${x.body}`.includes(q), `új szám: ${q}`); if (b.g?.k === 'bars') { scored++; for (const r of b.g.rows) assert.ok(x.body.includes(String(Math.abs(r[2]))), `${r[0]} ${r[2]}: ${x.body}`); }
  } assert.ok(scored > 20, `ábrás hírek: ${scored}`);
  assert.equal(brief({ title: 'Próba', body: 'Okok: a kormányoldal (A, B) erősebb korlátokat akar a fennállónál: elkötelezettsége 78/100, a terület mostani szintje 80/100; mandátumaránya 46%; a többsége elég hozzá. Következmények: erősödik a törvényhozás. (Szimulált esemény.)' }).text, 'Próba. Az ok: a kormányoldal erősebb korlátokat akar a fennállónál. Közrejátszott: a többsége elég hozzá. A következmény: erősödik a törvényhozás.');
});
test('Évkönyv: évszalag, tisztségek, görbék és összevetés a krónikából, a jegyzőkönyvekből és az idősorokból', () => {
  const seen = new Set<string>(); for (const w of WORLDS) for (let y = ymd(w.start).y; y < ymd(w.day).y; y++) {
    const p = reviewProgram(w, y); if (!p) continue; traced(w, p); decent(w, p); kinds(p).forEach((k) => seen.add(k)); const n = w.nation;
    for (const l of p.lines) { const g = l.g; if (g?.k === 'year') for (const r of g.rows) { assert.equal(ymd(r[0]).y, y); assert.ok(n.chron!.some((x) => x.day === r[0] && spoken(x).replace(/\s*\([^()]*\)/g, '').replace(/^Időközi választás, /, 'Időközi: ') === r[2]), r[2]); }
      if (g?.k === 'cmp' && g.unit === 'mandátum') { const e = n.elections.find((x) => l.refs![0] === 'election/' + x.id)!, old = n.elections.find((x) => l.refs![1] === 'election/' + x.id)!; for (const r of g.rows) { const id = Object.keys(e.names).find((k) => e.names[k][0] === r[0]) ?? Object.keys(old.names).find((k) => old.names[k][0] === r[0])!; assert.equal(r[3], e.seats[id] ?? 0); if (r[2] !== null) assert.equal(r[2], old.seats[id] ?? 0); } }
      if (g?.k === 'map') { const e = n.elections.find((x) => l.refs![0] === 'election/' + x.id)!; assert.equal(g.legend.reduce((a, r) => a + r[2], 0), n.cons.length); assert.equal(Object.keys(g.fill).length, Object.keys(e.winners!).length); }
      if (g?.k === 'lines') for (const s of g.series) assert.ok(Object.values(n.series.v).some((v) => v.join().includes(s.v.join())), s.name); } }
  for (const k of ['year', 'cmp', 'lines', 'line', 'map', 'seats']) assert.ok(seen.has(k), `hiányzó ábrafajta: ${k} (${[...seen]})`);
});
test('Elemzőműsorok: az összevető ábrák értékei az állapotból valók', () => {
  for (const w of WORLDS) {
    const n = w.nation, a = analysisProgram(w), e = economyProgram(w), two = find(a, 'lines')!; assert.ok(two); for (const r of two.l.refs!) assert.ok(record(w, r)); for (const s of two.g.series) { const P = n.parties.find((q) => q.short === s.name)!, v = n.series.v['p:' + P.id]; assert.equal(s.v.at(-1), v.at(-1)); assert.ok(two.l.text.includes(num(s.v.at(-1)! * 100, 1))); }
    const t = find(e, 'cmp')!; assert.ok(t); for (const r of t.g.rows) { const k = ({ Infláció: 'infl', Alapkamat: 'rate', Munkanélküliség: 'unemp' } as Record<string, string>)[r[0]] ?? 'deficit', v = n.series.v[k]; assert.equal(r[3], v.at(-1)); assert.equal(r[2], v[v.length - 13]); }
  }
});
test('Híradó és rendkívüli adás: nincs nyers modellszám, valós személy neve nem kerül a beszélő névtáblájára', () => {
  for (const w of WORLDS) for (const p of [newsProgram(w), ...w.nation.news.filter((x) => x.w > 0.6).slice(-12).map((x) => breakingProgram(w, x))]) for (const l of p.lines) { assert.ok(!/\d\/100/.test(l.text), l.text); if (l.lower) assert.ok(!Object.values(w.nation.actors).some((a) => a.q && a.name === l.lower![0]), l.lower[0]); }
});
test('Rendkívüli hírsáv: csak a megnyitás óta történt súlyos hír, egyszer, választási eredmény nélkül; az állapotot nem érinti', () => {
  const w = structuredClone(WORLDS[0]), s = fresh(), n = w.nation, mk = (id: string, day: number, k: number, data?: Record<string, unknown>): void => { n.news.push({ id, day, topic: 'economy', title: id, body: '', w: k, actors: [], tone: 0, data }); };
  assert.equal(step(s, w, 1000), '', 'megnyitáskor a régi hír nem ugrik elő'); const d0 = w.day; w.day += 3; mk('kicsi', d0 + 1, 0.5); mk('val', d0 + 2, 0.9, { election: 'x' }); const snap = JSON.stringify(w); assert.equal(step(s, w, 2000), ''); assert.equal(JSON.stringify(w), snap);
  mk('nagy', d0 + 3, 0.7); assert.equal(step(s, w, 3000), 'nagy'); w.day++; mk('nagyobb', d0 + 4, 0.9); assert.equal(step(s, w, 3000 + HOLD - 1), 'nagy', 'a következő csak a tartási idő után jön'); assert.equal(step(s, w, 3000 + HOLD), 'nagyobb'); assert.equal(step(s, w, 3000 + HOLD + MAX + 1), '', 'magától eltűnik, és nem tér vissza');
  assert.equal(candidate(w, d0, new Set(['nagy', 'nagyobb'])), null); assert.ok(HEAVY === 0.6);
});
