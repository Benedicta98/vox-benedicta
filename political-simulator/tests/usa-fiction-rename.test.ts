/**
 * A nevek nem hatnak a szimulációra, a teljes motorral sem (terv: D 11.4; lead.md L9.1): ugyanaz a mag és megye, de a szereposztás minden személy-, család- és cégneve felcserélve vagy más szövegre cserélve.
 * Tíz éven át minden hónap elején a teljes amerikai állapot lenyomata azonos, ha a neveket mindkét világban üresre vesszük. A próba egyik szereposztás nevét és kulcsát sem ismeri.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { dayOf, iso, ymd } from '../src/core/calendar.ts';
import { initUs, usLoad, validate } from '../src/usa/index.ts';
import { labStep } from '../src/usa/lab.ts';
import { setStrict } from '../src/usa/guard.ts';
import type { UsPerson, UsState } from '../src/usa/types.ts';
import { keys } from '../src/usa/util.ts';
import { isRealName } from '../src/usa/realkeys.ts';
import { countyCols } from '../src/usa/data.ts';
import { ageOf, type FicState } from '../src/usa/fiction-types.ts';
import { FICTIONS } from '../src/usa/fiction-data.ts';
import { districts, enterRace } from '../src/usa/fiction-bridge.ts';
import { before, monthsTo, openLive, openPre, openTown, preMonth } from '../src/usa/fiction.ts';

setStrict(true);
const YEARS = 10; let base = '';
function built(id: string, firms: Set<string>, edit?: (S: FicState) => void): World {
  if (!base) { const w = newGame({ seed: 'nevcsere', mode: 'observer', country: 'HUN' }); initUs(w); base = JSON.stringify(w); } const w = JSON.parse(base) as World; w.us!.seed = 'nevcsere/' + id; usLoad(w);
  const S = openTown(w, { id }); edit?.(S); const note = (): void => { for (const b in S.b) firms.add(S.b[b].n); }; note(); const p = before(w, S); openPre(w, p); for (const d of monthsTo(S.an, w.day)) { preMonth(w, p, d, d === w.day); note(); } openLive(w, S); return w;
}
/** Új nevek: a személynevek hét hellyel eltolva, minden harmadik helyen más szöveg; a családnevek megfordított sorrendben; a cégek neve sorszám. */
function rename(S: FicState): void {
  const I = keys(S.r), N = I.map((i) => S.r[i].n), H = keys(S.h), F = H.map((h) => S.h[h].n); I.forEach((i, k) => { S.r[i].n = k % 3 ? N[(k + 7) % N.length] : `Minta${String.fromCharCode(97 + (k % 26))} Névadó${'abcdef'[k % 6]}${'xyz'[k % 3]}${'uvw'[Math.floor(k / 26)]}`; });
  H.forEach((h, k) => { S.h[h].n = F[F.length - 1 - k]; }); keys(S.b).forEach((b, k) => { S.b[b].n = `Vállalkozás ${k + 1}`; });
  const L = I.map((i) => S.r[i].n); assert.equal(new Set(L).size, L.length); assert.ok(I.every((i, k) => S.r[i].n !== N[k] && !isRealName(S.r[i].n)));
}
/** Az állapot üres nevekkel. A cégek neve a krónika szövegében is szerepel: `firms` a futás során előfordult összes. */
function bare(us: UsState, firms: Set<string>): unknown {
  const S = us.x!.fiction!, none = <X extends { n: string }>(o: Record<string, X>): Record<string, X> => { const q: Record<string, X> = {}; for (const k in o) q[k] = { ...o[k], n: '' }; return q; }; for (const b in S.b) firms.add(S.b[b].n);
  const L = [...firms].sort((a, b) => b.length - a.length || (a < b ? -1 : 1)), wipe = (t: string): string => { for (const n of L) if (t.includes(n)) t = t.split(n).join(''); return t; };
  const a: Record<string, UsPerson> = {}; for (const i in us.ppl.a) { const p = us.ppl.a[i]; a[i] = p.fic ? { ...p, n: '' } : p; }
  const fic = { ...S, r: none(S.r), h: none(S.h), b: none(S.b), a: S.a.map((o) => ({ ...o, n: '' })), L: S.L.map((l) => ({ ...l, t: wipe(l.t), why: l.why.map(wipe) })) }, o = { ...us, ppl: { ...us.ppl, a }, el: { ...us.el, res: us.el.res.map((x) => (x.fic ? { ...x, wn: '' } : x)) }, x: { ...us.x, fiction: fic } };
  return o;
}
const print = (x: unknown): string => createHash('sha1').update(JSON.stringify(x)).digest('hex');
/** Az első eltérő mező útja (csak hibánál számolódik). */
function where(a: unknown, b: unknown, at = 'us'): string {
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return `${at}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`; const x = a as Record<string, unknown>, y = b as Record<string, unknown>;
  for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) if (JSON.stringify(x[k]) !== JSON.stringify(y[k])) return where(x[k], y[k], at + '.' + k); return at + ': a kulcsok sorrendje';
}

for (const id of keys(FICTIONS)) test(`${YEARS} év a teljes motorral átnevezett szereposztással: havonta azonos lenyomat (${id})`, () => {
  const A = new Set<string>(), B = new Set<string>(), w = built(id, A), v = built(id, B, rename), S = w.us!.x!.fiction!, T1 = v.us!.x!.fiction!, end = dayOf(ymd(w.day).y + YEARS, ymd(w.day).m, 2); assert.notEqual(keys(S.r).map((i) => S.r[i].n).join(), keys(T1.r).map((i) => T1.r[i].n).join());
  const same = (): void => { const x = bare(w.us!, A), y = bare(v.us!, B); if (print(x) !== print(y)) assert.fail(`${id}, ${iso(w.day)}: ${where(x, y)}`); }; same(); let n = 1, ran = 0; const run = dayOf(ymd(w.day).y + 1, 1, 4);
  while (w.day < end) {
    labStep(w); labStep(v); if (ymd(w.day).d === 1) { same(); n++; }
    // hogy a motor versenyeinek személyhez kötött sorsolásai biztosan szerephez jussanak: a legfiatalabb választható lakók mindkét világban a település képviselőházi helyéért indulnak
    if (w.day === run) for (const x of [w, v]) { const Z = x.us!.x!.fiction!, of = `H:${x.us!.st[countyCols().st[Z.o.host]].id}-${districts(x, Z).cd}`, C = keys(Z.r).filter((i) => ageOf(Z.r[i], x.day) >= 26).slice(-12); for (const i of C) if (enterRace(x, Z, i, of) === null) ran++; }
  }
  assert.ok(ran >= 4, 'volt motorbeli jelöltség');
  assert.ok(n >= 12 * YEARS); assert.deepEqual(validate(v), []); const p = Object.values(w.us!.ppl.a).filter((x) => x.fic); assert.ok(p.length > 10 && p.every((x) => /^~c:fic\/n\d+$/.test(x.lk ?? '')), 'név nélküli kulcs');
});
