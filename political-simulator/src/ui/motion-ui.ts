/** A mozgás és a szövegméret beállításának érvényesítése a felületen. A rajzolás hívja; csak változáskor nyúl a laphoz. */
import type { App } from '../app/app.ts';
import { getMotion, motionLevel, setMotion } from '../app/motion.ts';
import { setTextScale, textScale } from './layout.ts';

let wired = false;
export function applyComfort(a: App): void {
  if (typeof document === 'undefined') return;
  if (!wired) {
    wired = true;
    /* „automatikus” szinten a rendszer beállításának változása újratöltés nélkül is érvényesül */
    if (typeof matchMedia === 'function') matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => { setMotion(getMotion()); a.redraw(); });
  }
  const p = a.settings.text ?? 100;
  if (Math.round(textScale() * 100) !== p || !document.documentElement.style.getPropertyValue('--ts')) setTextScale(p);
  if (document.documentElement.dataset.motion !== motionLevel()) setMotion(getMotion());
}
