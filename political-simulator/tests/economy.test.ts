import { test } from 'node:test'; import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts'; import { tick } from '../src/game/tick.ts'; import { stepDemography, stepEconomy, autoFiscal } from '../src/economy/model.ts';

test('adósságazonosság: a ráta változása pontosan a hiányból és a nominális növekedésből adódik', () => {
  const w = newGame({ seed: 'id', mode: 'observer', country: 'HUN' }), c = structuredClone(w.countries.POL), e = c.eco;
  for (let i = 0; i < 240; i++) { const D0 = e.debt, r0 = e.real; stepEconomy(c, autoFiscal(c), { worldGap: 0, energy: 0, frontier: 80, techWave: 0, instability: 0 }, { d: 0.001 * ((i % 5) - 2), s: 0, fx: 0 }); const nom = (e.real / r0) * (1 + e.infl / 12); assert.ok(Math.abs(e.debt - (D0 + e.deficit / 12) / nom) < 1e-12); assert.ok(Math.abs(e.deficit - (e.spend - e.rev)) < 1e-12); }
});
test('népesedési azonosság: Δnépesség = születés − halálozás + vándorlás', () => {
  const w = newGame({ seed: 'd', mode: 'observer', country: 'HUN' }), d = w.countries.HUN.demo; for (let i = 0; i < 360; i++) { const p0 = d.pop, x = stepDemography(d, 1 / 12, { tfr: 0, life: 0.1, migr: 0 }); assert.ok(Math.abs(d.pop - (p0 + x.births - x.deaths + x.migr)) < 1e-9); assert.ok(Math.abs(d.y + d.w + d.o - 1) < 1e-12); }
});
test('a politika nagyságrendje: a kiadásnövelés élénkít, majd az adósságon keresztül visszaüt', () => {
  const run = (x: number) => { const w = newGame({ seed: 'pol', mode: 'observer', country: 'HUN' }); w.settings.events = 0; w.nation.government!.caretaker = true; for (let d = 0; d < 40; d++) tick(w); w.nation.budget.spend.transport += x; const e = w.countries.HUN.eco, r0 = e.real; let y1 = 0; for (let d = 0; d < 365 * 3; d++) { tick(w); if (d === 364) y1 = e.real / r0; } return { y1, debt: e.debt, infra: e.infra }; };
  const a = run(0), b = run(1.5); assert.ok(b.y1 > a.y1 + 0.001, `élénkítés ${a.y1} → ${b.y1}`); assert.ok(b.debt > a.debt + 0.015, 'többletadósság'); assert.ok(b.infra > a.infra, 'infrastruktúra');
});
for (const seed of ['w1', 'w2']) test(`30 év világgazdaság: véges, korlátos mutatók (${seed})`, () => {
  const w = newGame({ seed, mode: 'observer', country: 'HUN' }), C = Object.values(w.countries), g0 = C.reduce((a, c) => a + c.eco.real, 0); for (let d = 0; d < 365 * 30; d++) tick(w);
  for (const c of C) { const e = c.eco; for (const [k, v] of Object.entries(e)) if (typeof v === 'number') assert.ok(Number.isFinite(v), c.id + k); assert.ok(e.debt >= 0 && e.debt < 5, `${c.id} adósság ${e.debt}`); assert.ok(e.unemp > 0 && e.unemp < 0.56, c.id); assert.ok(e.infl < 2 && e.infl > -0.031, `${c.id} infl ${e.infl}`); assert.ok(c.demo.pop > 0 && c.demo.life < 100, c.id); }
  const g = (C.reduce((a, c) => a + c.eco.real, 0) / g0) ** (1 / 30) - 1; assert.ok(g > 0.012 && g < 0.04, `világnövekedés ${g}`);
});
