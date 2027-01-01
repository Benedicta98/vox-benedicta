/**
 * Múltbeli évek színezése: az országok színeit egy réteg egy évéből számolja, a régi és az új szín között rövid átmenettel. Az átmenet csak a
 * képernyőn lévő szín mozgása, nem köztes adat: az évszám a váltás pillanatában az új évre ugrik. A célfelület bármi lehet, ami országszíneket fogad
 * (földgömb: Globe.paint, síktérkép: FlatMap.paint). A mozgás-beállítást követi: visszafogottnál rövid, kikapcsolva ugrás.
 */
import type { World } from '../world/types.ts';
import { calm, still } from '../app/motion.ts';
import { type C3, type MapLayer, NODATA } from './registry.ts';

export type Colors = Map<string, C3>;
export interface Target { /** `mid`: egy átmenet közbenső képe; utána mindig jön egy végső */ paint(of: (country: string) => C3 | null, mid?: boolean): void }
/** az összes ország színe; az adat nélküli ország a „nincs adat” színt kapja */
export function colorsAt(w: World, l: MapLayer, y: number): Colors { const o: Colors = new Map(); for (const id of Object.keys(w.countries)) o.set(id, l.value(w, id, y)?.color ?? NODATA); return o; }
export const mix = (a: C3, b: C3, t: number): C3 => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t)) as C3;

export class Painter {
  private cur: Colors = new Map(); private from: Colors = new Map(); private to: Colors = new Map(); private t0 = 0; private ms = 0; private raf = 0; private last = 0;
  /** hány kirajzolás történt (ellenőrzéshez) */ paints = 0;
  private target: () => Target | null;
  constructor(target: () => Target | null) { this.target = target; }
  /** új célszínek; `room`: ennyi ideje van az átmenetnek (lejátszáskor a következő évig tartó idő) */
  set(c: Colors, room = 420): void {
    cancelAnimationFrame(this.raf); this.raf = 0; this.ms = still() || !this.cur.size ? 0 : Math.min(calm() ? 120 : 420, room * 0.8); this.from = this.cur; this.to = c;
    if (this.ms < 50) { this.show(1); return; } this.t0 = performance.now(); this.last = 0; this.raf = requestAnimationFrame(this.step);
  }
  private step = (now: number): void => {
    const k = Math.min(1, (now - this.t0) / this.ms); if (k >= 1 || now - this.last > 30) { this.last = now; this.show(k * k * (3 - 2 * k)); } this.raf = k < 1 ? requestAnimationFrame(this.step) : 0;
  };
  private show(k: number): void {
    if (k >= 1) this.cur = this.to; else { const o: Colors = new Map(); for (const [id, b] of this.to) { const a = this.from.get(id); o.set(id, a && a !== b ? mix(a, b, k) : b); } this.cur = o; } this.repaint(k < 1);
  }
  /** a mostani színek újbóli kirajzolása (új célfelület, elveszett kép) */
  repaint(mid = false): void { const T = this.target(); if (!T) return; this.paints++; const c = this.cur; T.paint((id) => c.get(id) ?? null, mid); }
  stop(): void { cancelAnimationFrame(this.raf); this.raf = 0; if (this.to.size) this.cur = this.to; }
}
