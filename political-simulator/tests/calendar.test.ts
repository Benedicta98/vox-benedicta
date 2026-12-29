import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import { tick } from '../src/game/tick.ts';
import { upcoming } from '../src/politics/calendar.ts';
import { fmtDate } from '../src/core/calendar.ts';

/** A naptár jóslatát a szimuláció ténylegesen megtartott választásaival veti össze. */
function follow(cfg: Parameters<typeof newGame>[0], years: number): { hit: string[]; miss: string[] } {
  const w = newGame(cfg), n = w.nation, c = w.countries[n.id], hit: string[] = [], miss: string[] = [], end = w.day + Math.round(years * 365.25);
  while (w.day < end) {
    const up = upcoming(w), today = up.filter((u) => u.day === w.day + 1), before = n.elections.length, pres = n.president.until, sched = c.nextElection; tick(w);
    for (const u of today) { const tag = `${u.kind} ${fmtDate(w.day, 'hu', true)}`; if (u.kind === 'parliament' && sched !== u.day) continue; const he = c.headElect, ok = u.kind === 'president' ? n.president.until > pres || he?.day1 === w.day || he?.day2 === w.day : u.kind === 'upper' ? (w.archive?.[n.id] ?? []).some((x) => x.kind === 'upper' && x.day === w.day) : n.elections.slice(before).some((e) => e.kind === u.kind && e.day === w.day); (ok ? hit : miss).push(tag); }
    for (const e of n.elections.slice(before)) if (e.kind !== 'referendum' && !(e.kind === 'president') && !today.some((u) => u.kind === e.kind) && !(e.kind === 'parliament')) miss.push(`váratlan ${e.kind} ${fmtDate(e.day, 'hu', true)}`);
  }
  return { hit, miss };
}

test('választási naptár: a kitűzött napokon a játék valóban választást tart (Magyarország, 2027–2031)', () => {
  const r = follow({ seed: 'naptar', mode: 'observer', country: 'HUN', scenario: 'hu-2026-12' }, 4.8);
  assert.deepEqual(r.miss, []); for (const k of ['parliament', 'ep', 'local', 'president']) assert.ok(r.hit.some((x) => x.startsWith(k)), `nem volt: ${k} (${r.hit.join('; ')})`);
});
test('választási naptár: 2018-as kezdés, októberi önkormányzati választás', () => {
  const w = newGame({ seed: 'naptar', mode: 'observer', country: 'HUN', scenario: 'hu-2018-05' }), up = upcoming(w), d = (k: string): string => fmtDate(up.find((u) => u.kind === k)!.day, 'en', false);
  assert.equal(new Date(up.find((u) => u.kind === 'local')!.day * 864e5).toISOString().slice(0, 10), '2019-10-13'); assert.equal(new Date(up.find((u) => u.kind === 'ep')!.day * 864e5).toISOString().slice(0, 10), '2019-06-09'); assert.equal(new Date(up.find((u) => u.kind === 'parliament')!.day * 864e5).toISOString().slice(0, 10), '2022-04-03'); void d;
});
for (const id of ['DEU', 'FRA', 'USA', 'POL']) test(`választási naptár más országban: ${id}`, () => { const r = follow({ seed: 'naptar' + id, mode: 'observer', country: id }, 5.2); assert.deepEqual(r.miss, []); assert.ok(r.hit.length >= 2, r.hit.join('; ')); });

test('nemzetközi tagságok a kezdőnap szerint', () => {
  const at = (sc: string): ReturnType<typeof newGame> => newGame({ seed: 'tag', mode: 'observer', country: 'HUN', scenario: sc }), has = (w: ReturnType<typeof newGame>, o: string, c: string): boolean => w.countries[c].orgs.includes(o) && w.orgs[o].includes(c);
  const a = at('hu-2018-05'), b = at('hu-2022-05'), c = at('hu-2026-12');
  assert.ok(has(a, 'EU', 'GBR')); assert.ok(!has(b, 'EU', 'GBR')); assert.ok(!has(c, 'EU', 'GBR')); assert.equal(c.orgs.EU.length, 27); assert.equal(a.orgs.EU.length, 28);
  assert.ok(!has(a, 'NATO', 'FIN') && !has(b, 'NATO', 'FIN') && has(c, 'NATO', 'FIN')); assert.ok(!has(b, 'NATO', 'SWE') && has(c, 'NATO', 'SWE')); assert.ok(!has(a, 'NATO', 'MKD') && has(b, 'NATO', 'MKD')); assert.ok(has(a, 'NATO', 'MNE'));
  assert.ok(!has(c, 'EMU', 'SWE')); assert.ok(has(a, 'EMU', 'LTU')); assert.ok(!has(b, 'EMU', 'HRV') && has(c, 'EMU', 'HRV')); assert.ok(!has(b, 'EMU', 'BGR') && has(c, 'EMU', 'BGR'));
  assert.ok(!upcoming(newGame({ seed: 'tag', mode: 'observer', country: 'GBR' })).some((u) => u.kind === 'ep'), 'az Egyesült Királyságban nincs EP-választás');
});
