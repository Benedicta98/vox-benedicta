/** Tévéműsorok és beszéd: a szöveg a világ állapotából jön, nem ismétel, és nem árulja el előre az eredményt. */
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { newGame, type NewGame } from '../src/game/newgame.ts'; import { tick } from '../src/game/tick.ts';
import { analysisProgram, breakingProgram, debateProgram, houseProgram, interviewProgram, newsProgram, NightDesk, pressProgram, type Program, tickerOf } from '../src/tv/rundown.ts';
import { mouthAt, silent, synth, voiceOf } from '../src/audio/speech.ts';
import type { World } from '../src/world/types.ts';
const go = (o: Partial<NewGame>, days: number): World => { const w = newGame({ seed: 'adas', mode: 'observer', country: 'HUN', scenario: 'hu-2026-12', ...o } as NewGame); for (let i = 0; i < days; i++) tick(w); return w; };
const sane = (p: Program): void => { assert.ok(p.lines.length > 1, p.title); for (const l of p.lines) { assert.ok(l.text.length > 1); assert.ok(!/undefined|NaN|null|\[object|\s{2,}|\.\./.test(l.text), `${p.title}: ${l.text}`); assert.ok(p.cast[l.who], p.title); for (const m of l.text.matchAll(/munkanélküliség\S* (\d+)/g)) assert.ok(+m[1] < 45, `${p.title}: ${l.text}`); } };

test('minden műsortípus hibátlan szöveget ad négy országban', () => {
  for (const country of ['HUN', 'FRA', 'USA', 'JPN']) { const w = go({ country, seed: 'm' + country }, 260), n = w.nation, lead = n.actors[n.parties[0].leader], big = [...n.news].sort((a, b) => b.w - a.w)[0]; for (const p of [newsProgram(w), breakingProgram(w, big), debateProgram(w), interviewProgram(w, lead), pressProgram(w, lead, big), analysisProgram(w), ...n.bills.slice(-2).map((b) => houseProgram(w, b))]) sane(p); }
});
test('húsz egymást követő híradó nem ugyanaz a szöveg', () => {
  const w = go({}, 60), all: string[] = []; let same = 0; for (let i = 0; i < 20; i++) { const P = newsProgram(w, all); sane(P); const t = P.lines.map((l) => l.text).filter((x) => x.length > 45); for (const x of t) { if (all.includes(x)) same++; all.push(x); } for (let d = 0; d < 7; d++) tick(w); }
  assert.ok(same / all.length < 0.08, `ismétlődő hosszú mondatok: ${same}/${all.length}`);
});
test('a választási éjszaka nem ismétel, és a futószalag nem árulja el az eredményt', () => {
  for (const seed of ['ej1', 'ej2', 'ej3']) { const w = newGame({ seed, mode: 'observer', country: 'HUN', scenario: 'hu-2026-01' } as NewGame), day = w.countries.HUN.nextElection; while (w.day <= day) tick(w); const e = w.nation.elections.filter((x) => x.kind === 'parliament').at(-1)!; assert.ok(e.simulated); const D = new NightDesk(w, e), seen: string[] = []; let t = 0; for (let i = 0; i < 120; i++) { const l = D.next(Math.min(1, t)); if (!l) break; seen.push(l.text); assert.ok(!/undefined|NaN/.test(l.text), l.text); t += (l.text.length / 14 + 0.6) / 150; }
    assert.ok(seen.length > 12); assert.equal(new Set(seen).size, seen.length); const names = w.nation.news.filter((x) => x.day >= e.day).map((x) => x.title); for (const x of tickerOf(w, 9, e.day)) assert.ok(!names.includes(x), x); }
});
test('a választási éjszaka töltelékmondatai valós személyről semmit nem állítanak, és a neve alatt nem jelenik meg idézetkártya', () => {
  const w = newGame({ seed: 'ej-tolt', mode: 'observer', country: 'HUN', scenario: 'hu-2026-01' } as NewGame), day = w.countries.HUN.nextElection; while (w.day <= day) tick(w);
  const e = w.nation.elections.filter((x) => x.kind === 'parliament').at(-1)!, D = new NightDesk(w, e), F = D as unknown as { filler(c: number, counted: number): { text: string; g?: { k: string; name?: string } } };
  const real = Object.values(w.nation.actors).filter((a) => a.q).map((a) => a.name); assert.ok(real.length > 5, 'a kiinduló világban vannak valós személyek');
  let party = 0; for (let i = 0; i < 40; i++) { const l = F.filler(0.05 + i * 0.01, 0.05 + i * 0.01); if (/vágott neki a választásnak/.test(l.text)) party++;
    assert.ok(!/képernyő előtt ül/.test(l.text), l.text);
    if (l.g?.k === 'quote') assert.ok(!real.includes(l.g.name ?? ''), `idézetkártya valós személy neve alatt: ${l.g.name}`);
    /* pártról szóló töltelékmondatban valós személy neve nem szerepel */ if (/vágott neki a választásnak/.test(l.text)) for (const nm of real) assert.ok(!l.text.includes(nm), `${nm}: ${l.text}`); }
  assert.ok(party >= 2, `pártról szóló töltelékmondatok: ${party}`);
});
test('a választási éjszaka teljes műsorában valós személy nem szólal meg, nincs idézetkártya, és a neve csak tényközlésben áll', () => {
  const w = newGame({ seed: 'ej-valos', mode: 'observer', country: 'HUN', scenario: 'hu-2026-01' } as NewGame), day = w.countries.HUN.nextElection; while (w.day <= day) tick(w);
  const e = w.nation.elections.filter((x) => x.kind === 'parliament').at(-1)!, D = new NightDesk(w, e), real = Object.values(w.nation.actors).filter((a) => a.q).map((a) => a.name), headlines = w.nation.news.map((x) => x.title); let t = 0, n = 0;
  for (const c of [...D.prog.cast, D.winner()]) if (c) assert.ok(!real.includes(c.name), c.name);
  for (let i = 0; i < 120; i++) { const l = D.next(Math.min(1, t)); if (!l) break; n++; t += 0.004; assert.notEqual(l.g?.k, 'quote'); if (l.lower) assert.ok(!real.includes(l.lower[0]), l.lower[0]);
    /* megengedett: a leköszönő kormány megnevezése és a kampányhírek címe; eredmény-, reakció- vagy jellemzésmondatban nem állhat */
    if (!l.text.startsWith('A választásig hivatalban lévő kormány:') && !headlines.some((h) => h.length > 8 && l.text.includes(h.slice(0, 20)))) for (const nm of real) assert.ok(!l.text.includes(nm), `${nm}: ${l.text}`); }
  assert.ok(n > 30);
});
test('beszédszintézis: véges, nem torzít, a száj a hanggal együtt mozog', () => {
  const s = synth('Jó estét kívánok! A kormánypártok többsége tizenkét fő.', voiceOf(7, 1, 44)); let mx = 0, e = 0; for (const x of s.pcm) { assert.ok(Number.isFinite(x)); mx = Math.max(mx, Math.abs(x)); e += x * x; } assert.ok(mx <= 1 && mx > 0.15); assert.ok(Math.sqrt(e / s.pcm.length) > 0.02); assert.ok(s.dur > 2 && s.dur < 9); assert.ok(Math.abs(s.pcm.length / s.rate - s.dur) < 0.6);
  const o = new Float32Array(4); let open = 0; for (let t = 0; t < s.dur; t += 0.05) { mouthAt(s, t, o); open = Math.max(open, o[0]); } assert.ok(open > 0.3); const q = silent('Jó estét kívánok!'); assert.ok(q.dur > 0.6 && q.dur < 4);
});
