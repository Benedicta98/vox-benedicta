/** Az adás képe fölé rajzolt ábra: teljes képernyőn, vagy a földgömbös betét mellett, illetve alatt külön táblán. */
import { calm, still } from '../app/motion.ts';
import type { Broadcast } from './director.ts';
import type { Rect } from './framing.ts';
import { BG, type Ctx } from './gfx.ts';
import { draw, fullFrame } from './gfx-draw.ts';

/** ennyi ideig látszik csak a repülés, mielőtt az ábra megjelenik (mp) */
const ARRIVE = 1.4, ALONE = 3.4;
/** A betét táblájának helye CSS-képpontban; null, ha a gömb mellett nincs olvasható hely: ilyenkor az ábra a repülés után teljes képernyőre vált. */
export function filmCard(w: number, h: number, hud: { top: number; bottom: number; lower: number; ts: number }): Rect | null {
  const top = hud.top + 8, end = h - hud.bottom - hud.lower - 10; if (w / h > 1.15) { const cw = Math.min(w * 0.44, 560 * hud.ts), ch = Math.min(end - top, cw * 0.95); return ch > 170 * hud.ts && cw > 240 * hud.ts ? { x: w - cw - 14, y: top + (end - top - ch) / 2, w: cw, h: ch } : null; }
  const y = Math.max(top + (end - top) * 0.46, end - w * 0.72), ch = end - y; return ch > 170 * hud.ts ? { x: 12, y, w: w - 24, h: ch } : null;
}
export function overlay(x: Ctx, W: number, H: number, k: number, B: Broadcast): void {
  if (!B.g) return; const ins = { top: B.hud.top * k, bottom: B.hud.bottom * k };
  if (!B.geo) { if (B.full) fullFrame(x, W, H, B.g, B.gT, B.liveInfo(), ins, k, B.hud.ts); return; }
  const c = filmCard(W / k, H / k, B.hud), wait = still() ? 0 : c ? ARRIVE : ALONE, t = B.gT - wait; if (t < 0) return;
  if (!c) { if (!still() || B.lineT > ALONE) fullFrame(x, W, H, B.g, t, B.liveInfo(), ins, k, B.hud.ts); return; }
  const p = 12 * k; x.globalAlpha = (still() ? 1 : Math.min(1, t / (calm() ? 0.12 : 0.35))) * 0.9; x.fillStyle = BG; x.fillRect(c.x * k, c.y * k, c.w * k, c.h * k); x.globalAlpha = 1; draw(x, c.x * k + p, c.y * k + p, c.w * k - 2 * p, c.h * k - 2 * p, B.g, t, B.liveInfo(), 11.5 * k * B.hud.ts);
}
