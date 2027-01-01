/**
 * Fejlesztői kapocs az Egyesült Államok részletes modelljéhez: csak a `tools/build.mjs --usdev` kapcsolóval készült oldalban van benne, a kiadási buildben nincs (tests/usa-ui.test.ts ellenőrzi).
 * `window.__usDev`: `init()` felépíti a modellt a futó világban, `step(napok)` megállítja az alkalmazás óráját, és naponta lépteti a modellt a mérőkörnyezet módján (a világ többi része áll), `exec(parancs)` a `usExec`-nek adja tovább,
 * `map` a térkép vászna, `at(kulcs)` egy kirajzolt egység vagy település helye képpontban (kattintáshoz).
 */
import type { App } from './app.ts';
import type { UsCommand } from '../usa/types.ts';
import { initUs, usExec } from '../usa/index.ts';
import { labStep } from '../usa/lab.ts';
import { supported } from '../usa/start.ts';
import { refresh } from '../usa/view.ts';
import { anchors, type UsMap } from '../ui/usmap.ts';

export function installUsDev(a: App, map: UsMap): void {
  const world = (): NonNullable<App['w']> => { if (!a.w) throw new Error('nincs futó világ'); return a.w; }, done = (): void => { a.onScreen(); a.redraw(); };
  (window as unknown as Record<string, unknown>).__usDev = {
    init: (): boolean => { const w = world(); if (w.us) return true; if (!supported(w.day)) throw new Error('a részletes modell kezdőnapja 2027. január 1.; a futó világ napja nem az'); initUs(w); done(); return true; },
    step: (days: number): number => { const w = world(); if (!w.us) throw new Error('előbb init()'); a.setSpeed(0); for (let i = 0; i < days; i++) labStep(w); done(); return w.day; },
    exec: (c: UsCommand): string | null => { const w = world(), r = usExec(w, c); if (r === null) refresh(w); done(); return r; },
    map,
    at: (key: string): [number, number] | null => {
      const s = map.scene, b = map.cv.getBoundingClientRect(); if (!s) return null; let x = NaN, y = NaN, u = s.S.keys.indexOf(key); if (u >= 0) { const q = anchors(s.S); x = q[2 * u]; y = q[2 * u + 1]; } else if (s.P && (u = s.P.keys.indexOf(key)) >= 0) { x = s.P.x[u]; y = s.P.y[u]; }
      return x === x ? [b.x + map.W / 2 + (x - map.view.x) * map.view.k, b.y + map.H / 2 + (y - map.view.y) * map.view.k] : null;
    },
  };
}
