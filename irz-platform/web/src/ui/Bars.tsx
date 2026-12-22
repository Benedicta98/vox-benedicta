import { useMemo } from 'react';
import { useT } from '../i18n';
import type { Section, Work } from '../types';

export interface Place { from: number; to: number }
/** The chosen place of every work, remembered while the app is open. */
const places = new Map<number, Place | null>();
export const placeOf = (work: number) => places.get(work) ?? null;
export const keepPlace = (work: number, p: Place | null) => { places.set(work, p); };

/** Tap a bar, then another: the range between them. Tap inside a finished range: begin anew. */
export function pick(now: Place | null, bar: number): Place | null {
  if (!now) return { from: bar, to: bar };
  if (now.from !== now.to) return { from: bar, to: bar };
  if (bar === now.from) return null;
  return { from: Math.min(now.from, bar), to: Math.max(now.from, bar) };
}
export const placeText = (t: ReturnType<typeof useT>, from: number | null, to: number | null) => from === null ? '' : t.n.place(from + 1, (to ?? from) + 1);

/** Every bar of the work, coloured by how well the hands know it; grouped by its named parts. */
export function Bars({ work, sections, place, onPlace, plain }: { work: Work; sections: Section[]; place: Place | null; onPlace: (p: Place | null) => void; plain?: boolean }) {
  const t = useT();
  const runs = useMemo(() => {
    const cuts = [...new Set([0, ...sections.map(s => s.startBar), work.totalBars])].filter(c => c <= work.totalBars).sort((a, b) => a - b);
    return cuts.slice(0, -1).map((from, i) => ({ from, to: cuts[i + 1] - 1, name: sections.find(s => s.startBar === from)?.name ?? '' }));
  }, [sections, work.totalBars]);
  const wide = work.totalBars > 240;
  const key = (e: React.KeyboardEvent) => {
    const d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 8, ArrowUp: -8 }[e.key];
    if (!d) { if (e.key === 'Escape') onPlace(null); return; }
    e.preventDefault();
    const at = place ?? { from: 0, to: 0 }, clamp = (n: number) => Math.max(0, Math.min(work.totalBars - 1, n));
    if (e.shiftKey) { const to = clamp(at.to + d); onPlace({ from: Math.min(at.from, to), to: Math.max(at.from, to) }); } else { const b = clamp((place ? at.from : -d) + d); onPlace({ from: b, to: b }); }
  };
  return (
    <div className={'bars' + (plain ? ' plain' : '')} style={{ ['--n' as string]: wide ? 24 : 16 }} role="group" tabIndex={0} onKeyDown={key} aria-label={`${t.work.place} ${place ? placeText(t, place.from, place.to) : t.work.whole}`}>
      {runs.map(r => (
        <div key={r.from} className="stack s" style={{ gap: 5 }}>
          {r.name && <button type="button" className="small strong" style={{ justifySelf: 'start', minHeight: 24 }} onClick={() => onPlace({ from: r.from, to: r.to })}>{r.name} <span className="soft num" style={{ fontWeight: 500 }}>{r.from + 1}–{r.to + 1}</span></button>}
          <div className="run">
            {Array.from({ length: r.to - r.from + 1 }, (_, i) => r.from + i).map(b => (
              <b key={b} data-s={work.bars[b] ?? '0'} className={place && b >= place.from && b <= place.to ? 'on' : undefined} title={`${b + 1}. ${t.barState[Number(work.bars[b] ?? 0)]}`} onClick={() => onPlace(pick(place, b))}>{(b === r.from || (b + 1) % (wide ? 8 : 4) === 0) && !(wide && b === r.from && (b + 1) % 8 > 6) ? b + 1 : ''}</b>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
export function BarsLegend() {
  const t = useT();
  return <div className="legend">{t.barState.map((s, i) => <span key={s}><i style={{ background: i ? `color-mix(in srgb, var(--play) ${[0, 28, 52, 78, 100][i]}%, var(--well))` : 'var(--well)', border: i ? 0 : '1px solid var(--line-2)' }} />{s}</span>)}</div>;
}

/** From–to in numbers, for forms. Empty means the whole work. */
export function PlaceFields({ total, from, to, onChange }: { total: number; from: number | null; to: number | null; onChange: (from: number | null, to: number | null) => void }) {
  const t = useT(), num = (s: string) => { const n = parseInt(s, 10); return Number.isFinite(n) ? Math.max(1, Math.min(total, n)) - 1 : null; };
  return (
    <div className="row" role="group" aria-label={t.g.bars}>
      <input type="number" inputMode="numeric" min={1} max={total} aria-label={`${t.g.bar} ${t.g.from}`} placeholder="1" value={from === null ? '' : from + 1} onChange={e => { const f = num(e.target.value); onChange(f, f === null ? null : Math.max(f, to ?? f)); }} />
      <span>–</span>
      <input type="number" inputMode="numeric" min={1} max={total} aria-label={`${t.g.bar} ${t.g.to}`} placeholder={String(total)} value={to === null ? '' : to + 1} onChange={e => { const x = num(e.target.value); onChange(from ?? (x === null ? null : 0), x); }} />
      <span className="soft small">{t.g.bars}</span>
    </div>
  );
}
