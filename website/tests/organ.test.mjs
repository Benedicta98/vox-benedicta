// The organ of the opening page (src/organ3d): what can be checked of it without a graphics card.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLAN, facadePipes } from '../src/organ3d/plan.js';
import { buildCase } from '../src/organ3d/casework.js';

const finish = (gen) => {
  for (;;) {
    const step = gen.next();
    if (step.done) return step.value;
  }
};

test('no surface of the case is without a direction, and no gilding sinks behind its board', () => {
  for (const detail of ['low', 'medium', 'high']) {
    const { fields } = facadePipes();
    const parts = finish(buildCase(fields, detail));
    for (const [name, g] of Object.entries(parts)) {
      assert.ok(g.idx.length > 0 && g.idx.length % 3 === 0, name);
      // A normal of nought is no number after normalize(): one such pixel became a black square on real graphics cards.
      for (let i = 0; i < g.nrm.length; i += 3) {
        const l = Math.hypot(g.nrm[i], g.nrm[i + 1], g.nrm[i + 2]);
        assert.ok(l > 0.5 && l < 1.5, `${detail} ${name}: a normal of length ${l} at ${g.pos.slice(i, i + 3)}`);
        assert.ok(Number.isFinite(g.pos[i] + g.pos[i + 1] + g.pos[i + 2]), `${detail} ${name}: a place that is no number`);
      }
    }
    // Round a tower the middle of every piece of gilding must lie before the board, not only its corners.
    const { gold, ground } = parts;
    for (const f of fields.filter((f) => f.kind === 'tower')) {
      const out = (x, z) => Math.hypot(x - f.cx, z - PLAN.towerZ);
      const within = (x, y, z) => Math.abs(x - f.cx) < f.radius * 0.95 && z > PLAN.towerZ && y < f.shadeY - 0.001 && y > f.shadeY - 1.5;
      let board = 0;
      for (let i = 0; i < ground.pos.length; i += 3) {
        const [x, y, z] = ground.pos.slice(i, i + 3);
        if (within(x, y, z)) board = Math.max(board, out(x, z));
      }
      assert.ok(board > f.radius, 'the tower has a board');
      let pieces = 0;
      for (let i = 0; i < gold.idx.length; i += 3) {
        const [x, y, z] = [0, 1, 2].map(
          (k) => (gold.pos[gold.idx[i] * 3 + k] + gold.pos[gold.idx[i + 1] * 3 + k] + gold.pos[gold.idx[i + 2] * 3 + k]) / 3,
        );
        if (!within(x, y, z)) continue;
        pieces++;
        assert.ok(out(x, z) > board - 0.0005, `${detail}: gilding ${Math.round((board - out(x, z)) * 1000)} mm behind its board at ${x}, ${y}`);
      }
      assert.ok(pieces > 100);
    }
  }
});
