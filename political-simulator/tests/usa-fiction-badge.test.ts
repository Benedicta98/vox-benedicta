/**
 * Jelölés és tartalmi határ a teljes motorban (lead.md L9.5–6): a motor általános botrányszabálya felnőtt lakót is elérhet, a szövege vétséget nem nevez meg; a kitalált lakókról szóló minden motorbeli bejegyzés és eredménysor megjelölhető
 * a személy, a párt vagy az eredménysor `fic` mezőjével; 18 év alatti lakónak soha nincs személye a motorban. A próbák nevet, kulcsot nem olvasnak.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { dayOf, iso, ymd } from '../src/core/calendar.ts';
import { initUs, validate } from '../src/usa/index.ts';
import { labStep } from '../src/usa/lab.ts';
import { setStrict } from '../src/usa/guard.ts';
import { keys } from '../src/usa/util.ts';
import { create, person as personOf, prune, scandal } from '../src/usa/people.ts';
import { countyCols } from '../src/usa/data.ts';
import { ADULT, ageOf, type FicState } from '../src/usa/fiction-types.ts';
import { FICTIONS } from '../src/usa/fiction-data.ts';
import { districts, enterRace, person } from '../src/usa/fiction-bridge.ts';
import { ficAbout } from '../src/usa/fiction.ts';

setStrict(true);
const IDS = keys(FICTIONS), YEARS = 12, town = (w: World): FicState => w.us!.x!.fiction!; let base = '';
function world(id: string): World { if (!base) { const w = newGame({ seed: 'jeloles', mode: 'observer', country: 'HUN' }); initUs(w); base = JSON.stringify(w); } const w = JSON.parse(base) as World; delete w.us; initUs(w, { fic: { id } }); return w; }

/** A valaha jelölt személyek közül valakit említő, jelölés nélkül maradó sorok. */
function bare(w: World, all: ReadonlySet<string>): string[] {
  const us = w.us!, o: string[] = [], res = us.el.res.filter((x) => x.fic === 1), fic = (p: string): boolean => us.ppl.a[p]?.fic === 1, par = new Set(us.par.filter((p) => p.fic === 1).map((p) => p.id));
  for (const e of us.log.e) for (const p of e.a ?? []) if (all.has(p) && !fic(p) && !e.p?.some((x) => par.has(x)) && !e.u?.startsWith('fic:') && !res.some((x) => x.w === p && e.o?.includes(x.of))) o.push(`${iso(e.d)} ${p}: ${e.t}`);
  for (const x of us.el.res) if (all.has(x.w) && x.fic !== 1) o.push(`eredmény ${iso(x.d)} ${x.of}`); for (const x of us.el.res) if (x.fic === 1 && !all.has(x.w)) o.push(`idegen jelölés ${x.of}`); return o;
}

for (const id of IDS) test(`${YEARS} év a teljes motorral: minden lakót említő motorbeli sor megjelölhető, kiskorúnak nincs személye (${id})`, (t) => {
  const w = world(id), us = w.us!, S = town(w), all = new Set<string>(), end = dayOf(ymd(w.day).y + YEARS, 1, 3); let seen = 0, kids = 0, max = 0;
  while (w.day < end) {
    labStep(w); for (const i in S.r) { const r = S.r[i], a = ageOf(r, w.day); if (a < ADULT) { kids++; assert.equal(r.pid, undefined, `${iso(w.day)}: kiskorú személye`); } } if (ymd(w.day).d !== 1) continue;
    for (const p in us.ppl.a) if (us.ppl.a[p].fic === 1) all.add(p); assert.deepEqual(bare(w, all), [], iso(w.day)); for (const e of us.log.e) if (e.d > w.day - 31 && e.a?.some((p) => all.has(p))) seen++; max = Math.max(max, us.el.res.filter((x) => x.fic === 1).length);
    // hogy eredménysor is legyen: a második év elején néhány lakó képviselőházi versenybe lép, és a legerősebb közülük nyerő helyzetű
    if (ymd(w.day).y % 2 === 0 && ymd(w.day).m === 1) { const of = `H:${us.st[countyCols().st[S.o.host]].id}-${districts(w, S).cd}`; for (const i of keys(S.r).filter((k) => ageOf(S.r[k], w.day) >= 26).slice(-6)) enterRace(w, S, i, of); }
    for (const r of us.el.races) if (r.stg !== 'done' && r.c.some((c) => us.ppl.a[c.p]?.fic === 1)) for (const c of r.c) if (c.p[0] === 'f') { const f = us.ppl.a[c.p]?.fic === 1; c.q = f ? 1 : -1; c.m = f ? 60 : -60; }
  }
  t.diagnostic(`${id}: ${all.size} jelölt személy, ${seen} róluk szóló bejegyzés a motor naplójában, legfeljebb ${max} eredménysor`); assert.ok(kids > 0 && seen > 0 && max > 0, `${kids} ${seen} ${max}`); assert.deepEqual(validate(w), []);
  // a tár erős ritkítása után is: a naplóban szereplő lakó személye vagy megmarad, vagy a sor más jelből jelölhető
  const st = countyCols().st[S.o.host]; for (let k = 0; k < 700; k++) create(w, { st, party: us.env.top[k % 2], key: 'tomeg' + k }); for (const p of Object.values(us.ppl.a)) if (p.of === undefined) p.seen = w.day - 900; assert.ok(prune(w) > 100); assert.deepEqual(bare(w, all), []);
});

test('botrány: felnőtt lakót elérhet, a bejegyzés vétséget nem nevez meg és jelölhető; a modul leírása mindkét szereposztásnál tartalmazza; kiskorúnál az ellenőrző jelez', () => {
  const w = world(IDS[0]), us = w.us!, S = town(w), i = keys(S.r).find((k) => S.r[k].pid !== undefined)!, p = personOf(us, S.r[i].pid!)!; assert.ok(ageOf(S.r[i], w.day) >= ADULT); const n = us.log.e.length; scandal(w, p.id, 0.8, ['az éves esély 1,0% volt']); const L = us.log.e.slice(n); assert.equal(L.length, 1);
  assert.match(L[0].t, /^\{p0\} \(kitalált szereplő\) botrányba keveredett(?:: \{o0\})?\.$/); assert.deepEqual(L[0].a, [p.id]); assert.equal(p.fic, 1); assert.deepEqual(bare(w, new Set([p.id])), []); for (const id of IDS) assert.ok(ficAbout(id).some((x) => /botrányszabály/.test(x) && /18 év alatti/.test(x)), id);
  const kid = keys(S.r).find((k) => ageOf(S.r[k], w.day) < ADULT)!; assert.equal(person(w, S, kid), null); assert.deepEqual(validate(w), []); S.r[kid].pid = p.id; delete S.r[i].pid; assert.ok(validate(w).some((m) => /kiskorú lakónak személye van/.test(m)));
});
