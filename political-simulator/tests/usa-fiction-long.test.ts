/**
 * A kitalált település hosszú futásainak rövid, a tesztsorozatba illő változata (terv: D 11.4, 11.15; lead.md L7.1, L7.6). A teljes mérést a tools/fic-lab.ts és a tools/usa-lab.ts --fic végzi sok maggal.
 * A sávok modellfeltevések (nincs dokumentált mérce); itt a kevés futás miatt tágabb határok állnak, mint a jelentésben: a teszt az elromlást jelzi, nem a hangolást ellenőrzi.
 * A mechanizmusok próbái nevet, kulcsot nem olvasnak.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setStrict } from '../src/usa/guard.ts';
import { keys } from '../src/usa/util.ts';
import { FICTIONS } from '../src/usa/fiction-data.ts';
import { FCAPS, type FicState } from '../src/usa/fiction-types.ts';
import { firmName } from '../src/usa/fiction-eco.ts';
import { townDay, vacate } from '../src/usa/fiction-town.ts';
import { townBad } from '../src/usa/fiction.ts';
import { engineRun, equalise, measure, monthSolo, openSolo, pairsOf, swapRes, type Run } from '../tools/fic-lab.ts';
import { monthDays } from './usa-fiction-kit.ts';

setStrict(true);
const IDS = Object.keys(FICTIONS), sum = (R: readonly Run[], f: (r: Run) => number): number => R.reduce((s, r) => s + f(r), 0), cnt = (R: readonly Run[], k: string): number => sum(R, (r) => r.c[k] ?? 0);
const within = (v: number, lo: number, hi: number, m: string): void => assert.ok(v >= lo && v <= hi, `${m}: ${v.toFixed(3)} (${lo}–${hi})`);

test('három mag × 25 év mindkét szereposztással, motor nélkül: gazdaság, választások és ülések a tágított sávokban, minden havi szabály teljesül', (t) => {
  const all: Run[] = []; for (const id of IDS) {
    const R = ['h1', 'h2', 'h3'].map((s) => measure(id, s, 25)); all.push(...R); for (const r of R) { assert.deepEqual(r.bad, [], `${id}/${r.seed}`); assert.ok(r.resLow >= -0.05, `${id}: tartalék ${r.resLow}`); assert.ok(r.rows.every((y) => y.bytes <= FCAPS.bytes)); }
    const firms = sum(R, (r) => sum([r], (x) => x.rows.reduce((a, y) => a + y.firms, 0) / x.rows.length)), P = R.map((r) => r.rows[r.rows.length - 1].P).sort((a, b) => a - b);
    within(cnt(R, 'eco.close') / 25 / firms, 0.04, 0.13, id + ' megszűnési arány'); within(P[1], 0.9, 1.3, id + ' lakásár'); assert.ok(cnt(R, 'eco.cap') / 75 <= 1, id + ': elutasított alapítás');
    for (const r of R) within((r.rows[r.rows.length - 1].inc / r.rows[0].inc) ** (1 / 25) - 1, -0.01, 0.035, `${id}/${r.seed} reáljövedelem`);
    t.diagnostic(`${id}: polgármester ${sum(R, (r) => r.votes.mayC)}/${sum(R, (r) => r.votes.may)}, más hely ${sum(R, (r) => r.votes.othC)}/${sum(R, (r) => r.votes.oth)}, sorsolt ${cnt(R, 'drawn')}/${cnt(R, 'el')}, ülés ügygel ${cnt(R, 'co.busy')}/${cnt(R, 'co.busy') + cnt(R, 'co.quiet')}`);
  }
  // a két szereposztás együtt; kevés futás, ezért tág határok
  within(sum(all, (r) => r.votes.mayC) / sum(all, (r) => r.votes.may), 0.25, 0.85, 'polgármesteri verseny'); within(sum(all, (r) => r.votes.othC) / sum(all, (r) => r.votes.oth), 0.15, 0.55, 'más hely versenye');
  within(cnt(all, 'drawn') / cnt(all, 'el'), 0, 0.08, 'sorsolt jelölt'); within(cnt(all, 'co.busy') / (cnt(all, 'co.busy') + cnt(all, 'co.quiet')), 0.08, 0.42, 'ülés ügygel');
  // a napirend nem csak az adó és a telek: a többi ügy is előkerül
  assert.ok(cnt(all, 'co.share') > 0 && cnt(all, 'co.bond') + cnt(all, 'co.deal') + cnt(all, 'co.chief') + cnt(all, 'bo.head') > 0, 'többféle ügy'); const age = all.map((r) => r.rows.slice(10).reduce((s, y) => s + y.age - y.tAge, 0) / r.rows.slice(10).length); within(age.reduce((a, b) => a + b, 0) / age.length, -8, 8, 'a felnőtt lakók átlagkora a településéhez képest');
});

test('nemzedékváltás: 60 év után a nyitó nap felnőttjei a tisztségek és a cégrészek legfeljebb felét, a horgonynap után születettek már legalább egy tisztséget vagy cégrészt birtokolnak', () => {
  for (const id of IDS) { const r = measure(id, 'nemz', 60), z = r.rows[r.rows.length - 1]; assert.deepEqual(r.bad, [], id); assert.ok(z.offA <= 0.5 && z.firA <= 0.5, `${id}: ${z.offA} ${z.firA}`); assert.ok(r.rows.some((y) => y.offN > 0 || y.firN > 0), id); }
});

test('cserepróba előkészítése: két lakó teljes nyitó adata felcserélhető, kétszer cserélve az eredeti áll vissza, és a cserélt település szabályosan fut', () => {
  for (const id of IDS) for (const p of pairsOf(openSolo(id, 'csere', 1))) {
    let before = '', back = ''; openSolo(id, 'csere', 1, true, (S) => { before = JSON.stringify(sorted(S)); swapRes(S, p.a, p.b); swapRes(S, p.a, p.b); back = JSON.stringify(sorted(S)); }); assert.equal(back, before, `${id} ${p.k}`);
    let g = ['', '']; const R = openSolo(id, 'csere', 2, true, (S) => { g = [S.r[p.a].g, S.r[p.b].g]; const n = [S.r[p.a].n, S.r[p.b].n]; swapRes(S, p.a, p.b); assert.deepEqual([S.r[p.b].g, S.r[p.a].g], g); assert.deepEqual([S.r[p.a].n, S.r[p.b].n], n); for (const i of keys(S.r)) for (const q of S.r[i].pa ?? []) assert.ok(q !== i, 'saját szülő'); });
    for (const d of monthDays(R.S.an, 24)) { monthSolo(R, d); assert.deepEqual(townBad(R.S, d), []); }
  }
});
/** Kulcsrendezett másolat az összehasonlításhoz (a csere a tárak kulcssorrendjét módosíthatja). */
function sorted(x: unknown): unknown { if (Array.isArray(x)) return x.map(sorted); if (x === null || typeof x !== 'object') return x; const o: Record<string, unknown> = {}; for (const k of Object.keys(x).sort()) o[k] = sorted((x as Record<string, unknown>)[k]); return o; }

test('azonos nyitó adatú felnőttek: a vezető család nem kötődik azonosítóhoz (24 futás, tág határ; a 400 futásos próba a mérőprogramé)', () => {
  const N = new Map<string, number>(); let n = 0; for (let s = 0; s < 24; s++) { const R = openSolo(IDS[s % IDS.length], 'egyenlo' + s, 8, true, (S) => { equalise(S, 'egyenlo' + s); }); for (const d of monthDays(R.S.an, 60)) monthSolo(R, d); const H = keys(R.S.h).sort((a, b) => R.S.h[b].inf - R.S.h[a].inf || (a < b ? -1 : 1))[0]; if (H) { N.set(H, (N.get(H) ?? 0) + 1); n++; } }
  assert.ok(n >= 20); assert.ok(N.size >= 7, `${N.size} különböző vezető család`); assert.ok(Math.max(...N.values()) <= 8, JSON.stringify([...N]));
});

test('cégnévben nem állhat egy lakó vagy archivált lakó teljes neve (a krónika a lakó nevét csak helyőrzővel fogadja el)', () => {
  const R = openSolo(IDS[0], 'nev', 1), S = R.S, c = R.ctx(S.an), i = keys(S.r)[0], sur = S.r[i].n.split(' ').pop()!, got = new Set<string>(); for (let k = 0; k < 60; k++) got.add(firmName(c, 0, 'k' + k, i)); const L = [...got].filter((n) => n.startsWith(sur + ' ')); assert.ok(L.length > 1);
  S.r[keys(S.r)[1]].n = L[0]; S.a.push({ i: 'n9999', n: L[1].slice(0, -2) } as FicState['a'][number]); for (let k = 0; k < 60; k++) { const n = firmName(c, 0, 'k' + k, i); assert.ok(n !== L[0] && !n.includes(L[1].slice(0, -2)), n); }
});

test('kinevezés tele névsornál: ha a sorsolt pályázó felvétele kiszorítja a helyi pályázókat, a hely üresen marad, és új forduló jön', () => {
  let n = 0; for (let k = 0; k < 12; k++) {
    const R = openSolo(IDS[k % 2], 'kin' + k, 1), S = R.S, c0 = R.ctx(S.an + 5), of = 'FS-0'; vacate(c0, of, []); const seat = new Set(keys(S.of).map((o) => S.of[o].h)), c = { ...c0, town: { ...c0.town, newResident: () => { for (const i of keys(S.r)) if (!seat.has(i)) delete S.r[i]; n++; return null; } } };
    S.cal = S.cal.filter((x) => x[1] !== 'app'); townDay(c, 'app', of + '|2'); if (S.of[of].h) assert.ok(S.r[S.of[of].h]); else assert.ok(S.cal.some((x) => x[1] === 'app' && x[2].startsWith(of)));
  } assert.ok(n > 0, 'volt sorsolt pályázó');
});

test('teljes motorral három év: szabályos állapot minden hónapban, a választások és a településen túli tisztségek mérése egyezik a számlálókkal', () => {
  const r = engineRun({ id: IDS[0] }, 'motor', 3); assert.deepEqual(r.bad, []); assert.equal(r.votes.may + r.votes.oth, r.c.el); assert.ok(r.c.el >= 8 && r.rows.length === 4 && r.pres.length === 1); for (const [q, m] of r.pres) assert.ok(Math.abs(q - m) < 0.2 && q > 0.2 && q < 0.8); assert.ok(r.above!.fic.reduce((a, b) => a + b, 0) <= 6);
});
