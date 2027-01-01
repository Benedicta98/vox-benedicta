/**
 * Fejlesztői kapocs az amerikai térképhez: csak a `tools/build.mjs --usdev` kapcsolóval készült oldalban van benne, a kiadási buildben nincs (tests/usa-ui.test.ts ellenőrzi).
 * `window.__usDev`: `map` a térkép vászna, `at(kulcs)` egy kirajzolt egység vagy település helye képpontban (kattintáshoz). A modell indítása és parancsai a valódi úton mennek: `sim.start({ …, us: true })`, `sim.us(parancs)`.
 */
import { anchors, type UsMap } from '../ui/usmap.ts';

export function installUsDev(map: UsMap): void {
  (window as unknown as Record<string, unknown>).__usDev = {
    map,
    at: (key: string): [number, number] | null => {
      const s = map.scene, b = map.cv.getBoundingClientRect(); if (!s) return null; let x = NaN, y = NaN, u = s.S.keys.indexOf(key); if (u >= 0) { const q = anchors(s.S); x = q[2 * u]; y = q[2 * u + 1]; } else if (s.P && (u = s.P.keys.indexOf(key)) >= 0) { x = s.P.x[u]; y = s.P.y[u]; }
      return x === x ? [b.x + map.W / 2 + (x - map.view.x) * map.view.k, b.y + map.H / 2 + (y - map.view.y) * map.view.k] : null;
    },
  };
}
