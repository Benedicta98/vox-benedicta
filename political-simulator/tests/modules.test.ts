/** Országmodulok állapota: a besorolás a ténylegesen meglévő adatokból következik, és a játék kezdőnapjához tartozik. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIRST_WAVE, GRADE_HU, gradeOf, moduleStatus } from '../src/institutions/status.ts';
import { RULES } from '../src/institutions/derive.ts';
import { KNOWN, NEWER } from '../src/world/known.ts';
import { ROW, SOVEREIGN } from '../src/world/data.ts';
import { leadersAt } from '../src/people/db.ts';
import { newGame } from '../src/game/newgame.ts';
import { MODULES } from '../src/institutions/modules/index.ts';
import { iso } from '../src/core/calendar.ts';

test('országmodulok: az első hullám húsz országa létezik, a besorolás az adatokból következik, hiányos modul nem kap „részletes” címkét', () => {
  assert.equal(FIRST_WAVE.length, 20); assert.equal(new Set(FIRST_WAVE).size, 20); for (const id of FIRST_WAVE) assert.ok(ROW.get(id)?.sov, `${id} nincs az országlistában`);
  const hu = moduleStatus('HUN', '2027-01-01'); assert.equal(hu.grade, 'detailed'); assert.equal(hu.none, 0); assert.ok(hu.items.every((x) => x.level === 'ok'));
  for (const r of SOVEREIGN) {
    const m = moduleStatus(r.id, '2027-01-01'); assert.equal(m.grade, gradeOf(r.id)); assert.equal(m.ok + m.part + m.none, m.items.length); assert.ok(m.items.every((x) => x.text.length > 20 && !/undefined|NaN/.test(x.text)), r.id);
    if (r.id !== 'HUN') { const mod = !!MODULES[r.id]; assert.notEqual(m.grade, 'detailed'); assert.ok(m.none >= (mod ? 3 : 4), `${r.id}: a hiányzó területek jelölve vannak`); assert.ok(GRADE_HU[m.grade].includes('hiányos')); for (const k of ['history', 'people', 'local']) assert.equal(m.items.find((x) => x.k === k)!.level, 'none'); assert.equal(m.items.find((x) => x.k === 'rules2')!.level, mod ? 'part' : 'none'); }
    assert.equal(m.items.find((x) => x.k === 'rules')!.level, r.id === 'HUN' ? 'ok' : RULES[r.id] ? 'part' : 'none'); assert.equal(m.items.find((x) => x.k === 'result')!.level, r.id === 'HUN' ? 'ok' : KNOWN[r.id] && !NEWER[r.id] ? 'part' : 'none');
  }
  // az első hullámban minden ország legalább alapmodul, kivéve ahol a legutóbbi eredmény nincs forrásolva – ezek név szerint látszanak
  const derived = FIRST_WAVE.filter((id) => gradeOf(id) === 'derived'); assert.deepEqual(derived.sort(), FIRST_WAVE.filter((id) => !(RULES[id] && KNOWN[id])).sort());
  assert.ok(FIRST_WAVE.filter((id) => gradeOf(id) === 'basic').length >= 8, `alapmodul: ${FIRST_WAVE.filter((id) => gradeOf(id) === 'basic').join(', ')}`);
});

test('országmodulok: az állam- és kormányfő a kezdőnaphoz tartozik, nem a mai állapothoz', () => {
  const name = (id: string, d: string, k: 'hos' | 'hog'): string => { const L = leadersAt(id, d); return (L[k] ?? (ROW.get(id)!.sys === 'presidential' ? L.hog ?? L.hos : undefined))?.n ?? ''; };
  // néhány közismert, időben változó tisztség: a 2018-as és a 2027-es kezdőnapon más-más személy
  assert.match(name('USA', '2018-05-18', 'hos'), /Trump/); assert.match(name('DEU', '2018-05-18', 'hog'), /Merkel/); assert.match(name('GBR', '2018-05-18', 'hog'), /May/); assert.match(name('FRA', '2018-05-18', 'hos'), /Macron/);
  assert.notEqual(name('DEU', '2027-01-01', 'hog'), name('DEU', '2018-05-18', 'hog')); assert.notEqual(name('GBR', '2027-01-01', 'hog'), name('GBR', '2018-05-18', 'hog'));
  for (const id of FIRST_WAVE) for (const d of ['2018-05-18', '2022-05-24', '2027-01-01']) { const m = moduleStatus(id, d).items.find((x) => x.k === 'leaders')!, L = leadersAt(id, d); assert.equal(m.level, (L.hos && L.hog) || (ROW.get(id)!.sys === 'presidential' && (L.hos || L.hog)) ? 'ok' : L.hos || L.hog ? 'part' : 'none', `${id} ${d}`); if (L.hos) assert.ok(m.text.includes(L.hos.n)); assert.notEqual(m.level, 'none', `${id} ${d}: az első hullámban mindenhol van dokumentált vezető`); }
  // a játékban a külföldi vezető a kezdőnap szerinti valós személy
  const w = newGame({ seed: 'm', mode: 'observer', country: 'HUN', scenario: 'hu-2018-05' }), d = iso(w.start); for (const id of ['USA', 'DEU', 'GBR']) { const L = leadersAt(id, d), p = L.hog ?? L.hos; assert.equal(w.countries[id].leader, p!.n, id); }
});

test('első hullám: a forrásolt legutóbbi eredmények mandátumösszege a törvényhozás létszáma; az elavult adat jelölve van', () => {
  const SEATS: Record<string, number> = { DEU: 630, AUT: 183, POL: 460, SVK: 150, CZE: 200, ROU: 331, KOR: 300, UKR: 424, GBR: 650, CAN: 343, AUS: 150, FRA: 577, ITA: 400, JPN: 465, IND: 543, BRA: 513, RUS: 450, USA: 435 };
  for (const [id, n] of Object.entries(SEATS)) { const k = KNOWN[id]; assert.ok(k?.doc, id); assert.equal(k.rows.reduce((a, r) => a + r[2], 0), n, `${id}: mandátumösszeg`); assert.ok(k.date && k.src.length > 10, id); const sh = k.rows.reduce((a, r) => a + (r[3] ?? 0), 0); assert.ok(sh <= 100.5, `${id}: szavazatarányok összege ${sh}`); }
  // a játékban is ez a kiinduló összetétel, a szavazatarány a dokumentált értékekből következik
  const w = newGame({ seed: 'm', mode: 'observer', country: 'HUN', scenario: 'hu-2026-12' });
  for (const id of ['DEU', 'AUT', 'POL', 'SVK', 'CZE']) { const c = w.countries[id], k = KNOWN[id]; assert.equal(c.inst.lower.seats, SEATS[id]); assert.deepEqual(c.parties.map((p) => p.seats), k.rows.map((r) => r[2])); const tot = k.rows.reduce((a, r) => a + (r[3] ?? 0), 0); c.parties.forEach((p, i) => { const v = k.rows[i][3]; if (v !== undefined && !k.open) assert.ok(Math.abs(p.support - v / tot) < 1e-9, `${id} ${p.short}`); }); assert.ok(c.parties.some((p) => p.inGov), `${id}: kormánypárt`); }
  // Németország: a CSU aránya a dokumentált pártok szavazat/mandátum arányából becsült, a valós 6 százalék közelében
  const de = w.countries.DEU, raw = (s: string): number => de.parties.find((p) => p.short === s)!.support / de.parties.find((p) => p.short === 'CDU')!.support * 22.6; assert.ok(Math.abs(raw('CSU') - 6.0) < 0.3, `CSU: ${raw('CSU')}`); assert.ok(raw('SSW') < 0.5);
  // Spanyolország: 2026. november 29. után a betöltött (2023-as) eredmény elavult, és a modul ezt kimondja; korábbi kezdőnapnál nem
  assert.ok(NEWER.ESP); const es = moduleStatus('ESP', '2027-01-01').items.find((x) => x.k === 'result')!; assert.equal(es.level, 'none'); assert.match(es.text, /^Elavult/); assert.doesNotMatch(moduleStatus('ESP', '2026-01-01').items.find((x) => x.k === 'result')!.text, /^Elavult/);
  assert.ok(FIRST_WAVE.filter((id) => gradeOf(id) === 'basic').length >= 18); assert.deepEqual(FIRST_WAVE.filter((id) => gradeOf(id) === 'derived').sort(), ['CHN', 'ESP'].filter((id) => !(RULES[id] && KNOWN[id])).sort());
});
