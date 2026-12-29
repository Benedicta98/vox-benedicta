/** Megjelenítési segédek, amelyek az alkalmazás állapotát is ismerik: hivatkozások személyekre és intézményekre, idősorok, szerepek. */
import { DOC, h, tag, yearFig, type Child, type V, type YSer } from './kit.ts';
import { liveInsts } from '../sim/core.ts';
import { headOf, MAJOR_HU, NPD, PATH, PROG_HU, RANKS } from '../sim/dims.ts';
import { VICE_HU } from '../sim/gov.ts';
import type { App } from './app.ts';
import type { Inst, MWorld, P } from '../sim/types.ts';

/** Hivatkozás egy szereplőre: a név a személyi lapot nyitja. */
export const who = (a: App, id: string | null | undefined, o: { tag?: boolean } = {}): Child => { const p = a.m!.people[id ?? '']; if (!p) return '–'; return [h('button', { type: 'button', class: 'pl', onclick: () => a.open('person', p.id) }, p.name), p.you ? tag('te', 'you') : o.tag && p.q ? DOC() : null]; };
export const instBtn = (a: App, id: string | null | undefined, short = false): Child => { const i = a.m!.insts[id ?? '']; if (!i) return '–'; return h('button', { type: 'button', class: 'pl', onclick: () => { a.watch(i.id); a.go('overview'); a.view = i.id; } }, short ? i.short : i.name); };
export const yfig = (a: App, key: string, title: Child, years: number[], sers: YSer[], o: Parameters<typeof yearFig>[5] = {}): V => { const [open, toggle] = a.fig(key); return yearFig(open, toggle, title, years, sers, o); };
export const OFFICE_HU: Record<string, string> = { rector: 'rektor', vice: 'rektorhelyettes', dean: 'dékán', head: 'tanszékvezető' };
/** A szereplő jelenlegi helyzete egy sorban (a szimuláció állapota). */
export function roleText(m: MWorld, p: P): string {
  const i = m.insts[p.inst ?? ''];
  if (p.kind === 'teacher' && p.t) return [p.t.office ? (p.t.office === 'vice' ? VICE_HU[p.t.of ?? '']?.toLowerCase() ?? 'rektorhelyettes' : p.t.office === 'rector' ? headOf(i) : OFFICE_HU[p.t.office]) : null, RANKS[p.t.rank] ?? 'oktató', MAJOR_HU[p.major], i?.short].filter(Boolean).join(', ');
  if (p.kind === 'student' && p.s) return `hallgató, ${PROG_HU[p.s.prog]} ${p.s.year}. évfolyam, ${MAJOR_HU[p.major]}${i ? ', ' + i.short : ''}`;
  if (p.kind === 'alum' && p.a) return `${PATH[p.a.path]?.name.toLowerCase() ?? 'végzett'} (${MAJOR_HU[p.major]})`;
  return p.end ? p.end[1] : 'már nem szerepel a szimulációban';
}
/** A működő intézmények átlagos pedagógiai profilja: viszonyítási alap a sávokon. */
export function worldMean(m: MWorld): number[] { const L = liveInsts(m), v = new Array(NPD).fill(0); for (const i of L) for (let k = 0; k < NPD; k++) v[k] += i.pos[k] / L.length; return v; }
export const ser = (i: Inst, k: string): number[] => i.ser[k] ?? [];
export const mean = (l: number[]): number => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0);
