/** Hosszú havi sorok összevonása a rajzhoz: éves átlag, mellette az év legkisebb és legnagyobb havi értéke. Semmit nem simít és nem pótol. */
import { dayOf, ymd } from '../core/calendar.ts';

/** egy hónap átlagos hossza napban: a havi sorok lépésköze a tengelyen */
export const MON = 30.4375;
/**
 * Az i. pont napja. A havi minták mindig a hónap elsején készülnek (world/series.ts), ezért elsején kezdődő havi sornál a naptár szerinti nap áll itt,
 * nem az átlagos hónaphosszal számolt: az egy-két nappal eltérne, és a januári minta az előző évhez kerülhetne.
 */
export function pointDay(from: number, i: number, step: number): number {
  const t = ymd(from); if (step !== MON || t.d !== 1 || !Number.isInteger(i)) return Math.round(from + i * step);
  const m = t.y * 12 + t.m - 1 + i; return dayOf(Math.floor(m / 12), (((m % 12) + 12) % 12) + 1, 1);
}

export interface YearPoint { y: number; /** hányadik havi pont körül van a közepe (a sor indexében) */ at: number; avg: number; lo: number; hi: number; /** ennyi havi adat van az évben */ n: number }
/** Ennél több pontot a diagram már éves átlagként rajzol (25 évnyi havi adat). */
export const LONG = 300;
/** A sor évekre bontva; `from` az első pont napja, `step` a pontok távolsága napban. A hiányzó értékek kimaradnak, üres évnél nincs pont. */
export function yearly(v: readonly (number | null | undefined)[], from: number, step: number): YearPoint[] {
  const out: YearPoint[] = []; let c: YearPoint | null = null, s = 0, p = 0;
  const close = (): void => { if (c) { c.avg = s / c.n; c.at = p / c.n; out.push(c); } };
  for (let i = 0; i < v.length; i++) {
    const x = v[i]; if (typeof x !== 'number' || !Number.isFinite(x)) continue;
    const y = ymd(pointDay(from, i, step)).y;
    if (!c || c.y !== y) { close(); c = { y, at: 0, avg: 0, lo: x, hi: x, n: 0 }; s = 0; p = 0; }
    c.n++; s += x; p += i; if (x < c.lo) c.lo = x; if (x > c.hi) c.hi = x;
  }
  close(); return out;
}
/** Kerek évek a tengelyre: legfeljebb `max` felirat, 1, 2, 5, 10, 20 vagy 25 éves lépésben. */
export function yearTicks(from: number, to: number, max = 6): number[] {
  const y0 = ymd(from).y, y1 = ymd(to).y, n = y1 - y0, step = [1, 2, 5, 10, 20, 25, 50, 100].find((s) => n / s <= max) ?? 100, out: number[] = [];
  for (let y = Math.ceil((y0 + 0.001) / step) * step; y <= y1; y += step) if (dayOf(y, 1, 1) > from) out.push(y);
  return out;
}
/** Ennyi függőleges jelölés fölött a jelek rövid rovátkák a tengelyen, hogy ne adjanak kerítést. */
export const FENCE = 12;
