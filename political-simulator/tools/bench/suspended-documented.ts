/**
 * Felfüggesztett alkotmányos rendek a V-Dem idősorában (1990–2025), a játék kezdőállapotának szabályával (src/polity/seed.ts: vdemSuspended), és a zárt uralomból való kilépés évi aránya.
 *   node tools/bench/suspended-documented.ts
 * Kiírja: (1) mely országokra ad a szabály felfüggesztett rendet a mostani kezdőnapon; (2) a dokumentált zárt országévek kilépési arányát a törés óta eltelt idő és az ellenzéki jogok szerint.
 */
import { newGame } from '../../src/game/newgame.ts'; import { ymd } from '../../src/core/calendar.ts';
import { I } from '../../src/polity/dims.ts'; import { SUS_NOW, SUS_WAS, SUS_YEARS, vdemSuspended } from '../../src/polity/seed.ts';
import { docPanel, indicators, VD } from './doc-panel.ts';

const w = newGame({ seed: 'mérce', mode: 'observer', country: 'HUN' }), p = (x: number): number => Math.round(100 * x);
console.log(`Kezdőnap: ${ymd(w.start).y}. Felfüggesztett rend a szabály szerint (törés éve; választások tisztasága előtte → most; ellenzéki jogok most):`);
for (const c of Object.values(w.countries)) { const s = vdemSuspended(c.id, w.start); if (!s) continue; const P = c.pol!;
  console.log(`  ${c.id} ${s.y}  ${p(s.pre[I.elect])} → ${p(P.i[I.elect])}  ellenzék ${p(P.i[I.opp])}  ${P.sus ? 'felfüggesztett rendként indul' : `más rend (${c.inst.system}): nem felfüggesztett választás, hanem választás nélküli alkotmányos forma`}`); }
const D = docPanel(), out = new Map<string, [number, number]>(), inc = (k: string, up: boolean): void => { const h = out.get(k) ?? [0, 0]; h[0]++; if (up) h[1]++; out.set(k, h); };
for (const from of [0, 18]) for (const [id, v] of Object.entries(D.countries)) { const x = indicators(id), tag = from ? '2008–2025' : '1990–2025';
  for (let t = from; t < D.n; t++) { const a = v.cls[t], b = v.cls[t + 1]; if (a == null || b == null || a < 4) continue; let k = 0; if (x[t]![I.elect] < SUS_NOW) for (let s = 1; s <= SUS_YEARS && t - s >= 0; s++) if ((x[t - s]?.[I.elect] ?? 0) >= SUS_WAS) { k = s; break; }
    const o = x[t]![I.opp], band = o < 0.18 ? 'ellenzék < 18' : o < 0.45 ? 'ellenzék 18–45' : 'ellenzék ≥ 45', g = k ? 'felfüggesztett' : 'más zárt', up = b < 4;
    inc(`${tag} ${g}, összes`, up); inc(`${tag} ${g}, ${band}`, up); if (k) inc(`${tag} felfüggesztett, ${k === 1 ? '1. év' : k <= 5 ? '2–5. év' : '6+ év'}`, up); } }
console.log(`Zárt országévek kilépése a következő évre (${VD.y0}–${VD.y1}, a játék besorolásával):`);
for (const [k, [n, u]] of [...out].sort()) console.log(`  ${k}: ${u}/${n} = ${(100 * u / n).toFixed(1).replace('.', ',')}%`);
