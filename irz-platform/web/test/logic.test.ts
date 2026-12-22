import { describe, expect, it } from 'vitest';
import { en } from '../src/i18n/en';
import { hu } from '../src/i18n/hu';
import { DIMENSIONS, KINDS, PERSPECTIVES, ROLE_PERSPECTIVE, ROLES } from '../src/types';
import { pick } from '../src/ui/Bars';
import { frame, layout } from '../src/ui/map';
import { weeksOf } from '../src/ui/Weeks';

/** Every path of a dictionary with the kind of value that stands there. */
function shape(o: unknown, at = ''): string[] {
  if (Array.isArray(o)) return [`${at}[${o.length}]`];
  if (o && typeof o === 'object') return Object.entries(o).flatMap(([k, v]) => shape(v, `${at}.${k}`));
  return [`${at}:${typeof o}${typeof o === 'function' ? o.length : ''}`];
}

describe('the two languages', () => {
  it('say the same things', () => expect(shape(en).sort()).toEqual(shape(hu).sort()));
  it('have a name for everything the server can send', () => {
    for (const t of [hu, en]) {
      for (const p of PERSPECTIVES) expect(t.p[p]).toBeTruthy();
      for (const k of Object.values(KINDS).flat()) { expect(t.kind[k], k).toBeTruthy(); expect(t.kindHow[k], k).toBeTruthy(); }
      for (const r of ROLES) { expect(t.role[r]).toBeTruthy(); expect(r in ROLE_PERSPECTIVE).toBe(true); }
      for (const d of Object.values(DIMENSIONS).flat()) expect(JSON.stringify(t), d).toContain(`"${d}":`);
    }
  });
  it('leave no text empty', () => {
    const empty = (o: unknown): boolean => typeof o === 'string' ? !o.trim() : !!o && typeof o === 'object' && Object.entries(o).some(([k, v]) => k === 'stage' ? empty((v as string[]).slice(1)) : empty(v)); // stage 0 is "not yet" and has no name
    expect(empty(hu)).toBe(false); expect(empty(en)).toBe(false);
  });
});

describe('the map', () => {
  const works = Array.from({ length: 40 }, (_, i) => ({ id: i + 1, lights: i % 3 ? [((i * 7) % 10) / 10, ((i * 3) % 10) / 10, 0, 0.2] as [number, number, number, number] : [0, 0, 0, 0] as [number, number, number, number] }));
  it('keeps the works apart', () => {
    const s = layout(works);
    for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length; j++) expect(Math.hypot((s[i].x - s[j].x) * .7, s[i].y - s[j].y)).toBeGreaterThan(100);
  });
  it('stands still when nothing changed', () => expect(layout(works)).toEqual(layout(works)));
  it('pulls a work towards what was explored in it', () => {
    const [s] = layout([{ id: 1, lights: [0.9, 0, 0, 0] }]);
    expect(s.x).toBeLessThan(-80); expect(Math.abs(s.y)).toBeLessThan(80);
  });
  it('shows every work at first', () => {
    const s = layout(works);
    for (const a of [0.6, 1.7]) { const f = frame(s, a); for (const p of s) { expect(Math.abs(p.x - f.x)).toBeLessThan(f.w / 2); expect(Math.abs(p.y - f.y)).toBeLessThan(f.w / a / 2); } }
  });
});

describe('choosing a place', () => {
  it('takes a bar, then stretches to another, then starts anew', () => {
    const one = pick(null, 4); expect(one).toEqual({ from: 4, to: 4 });
    const two = pick(one, 9); expect(two).toEqual({ from: 4, to: 9 });
    expect(pick(two, 2)).toEqual({ from: 2, to: 2 });
    expect(pick(one, 1)).toEqual({ from: 1, to: 4 });
    expect(pick(one, 4)).toBeNull();
  });
});

describe('the weeks', () => {
  it('begin on Monday and hold every minute once', () => {
    const today = 20_809; // 22 December 2026, a Tuesday
    const day = (d: number, m: number[]) => ({ day: d, minutes: m.reduce((a, b) => a + b, 0) + 3, entries: 1, by: m });
    const w = weeksOf([day(today, [10, 0, 0, 5]), day(today - 1, [20, 0, 0, 0]), day(today - 2, [0, 7, 0, 0])], today);
    expect(w).toHaveLength(12);
    expect(w.at(-1)).toEqual({ start: today - 1, minutes: 41, by: [30, 0, 0, 5], other: 6 });
    expect(w.at(-2)).toEqual({ start: today - 8, minutes: 10, by: [0, 7, 0, 0], other: 3 });
  });
});
