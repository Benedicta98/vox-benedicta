import { useEffect, useMemo, useRef, useState } from 'react';
import { patch } from '../api';
import { todayDay, useLocale, useT, when, dayOf } from '../i18n';
import { A, go } from '../route';
import { useWorld } from '../store';
import { PERSPECTIVES, type Work, type World } from '../types';
import { WorkForm, type Who } from '../ui/forms';
import { Icon } from '../ui/Icon';
import { Busy, Empty, LightsText, Trouble, useAct, WorkName } from '../ui/kit';
import { frame, layout, REACH } from '../ui/map';
import { DIRECTION, Petals, Rosette } from '../ui/Rosette';

const KEPT = 'irz-works-view';

export function Works() {
  const t = useT(), { world, error, refresh } = useWorld(), [adding, setAdding] = useState(false);
  const [view, setView] = useState<'map' | 'list'>(() => (localStorage.getItem(KEPT) as 'map' | null) ?? 'map');
  if (!world) return error ? <main><Trouble error={error} again={refresh} /></main> : <Busy />;
  const alive = world.works.filter(w => !w.archived);
  const swap = (v: 'map' | 'list') => { setView(v); localStorage.setItem(KEPT, v); };
  return (
    <main>
      <div className="pagehead"><h1 className="title">{t.works.title}</h1>
        <div className="row wrap">{alive.length > 0 && <div className="pills" role="group" aria-label={t.works.title}><button className="pill" aria-pressed={view === 'map'} onClick={() => swap('map')}>{t.works.map}</button><button className="pill" aria-pressed={view === 'list'} onClick={() => swap('list')}>{t.works.list}</button></div>}
          <button className="btn main" onClick={() => setAdding(true)}><Icon name="plus" size={19} />{t.works.add}</button></div>
      </div>
      {alive.length === 0 ? <Empty title={t.works.empty}><p>{t.works.emptyText}</p></Empty> : view === 'map' ? <div className="stack"><WorksMap world={world} works={alive} base="/mu" /><p className="small soft prose">{t.works.mapHelp}</p></div> : <WorkList works={alive} world={world} base="/mu" />}
      <Resting works={world.works.filter(w => w.archived)} refresh={refresh} />
      {adding && <WorkForm who={'me' as Who} onClose={() => setAdding(false)} done={async id => { await refresh(); go(`/mu/${id}`); }} />}
    </main>
  );
}

export function WorkList({ works, world, base }: { works: Work[]; world: World; base: string }) {
  const t = useT(), l = useLocale(), [q, setQ] = useState('');
  const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const list = works.filter(w => plain(`${w.composer} ${w.title} ${w.movement} ${w.catalogue}`).includes(plain(q))).sort((a, b) => Number(b.favorite) - Number(a.favorite) || (b.lastPracticedAt ?? b.createdAt) - (a.lastPracticedAt ?? a.createdAt));
  return (
    <div className="stack">
      {works.length > 7 && <input type="search" placeholder={t.works.find} aria-label={t.works.find} value={q} onChange={e => setQ(e.target.value)} style={{ maxWidth: 360 }} />}
      <ul className="list">{list.map(w => {
        const open = world.steps.filter(s => (s.status === 'OPEN' || s.status === 'DOING') && world.threads.some(x => x.id === s.threadId && x.workId === w.id && x.status === 'OPEN')).length;
        return <li key={w.id}><A href={`${base}/${w.id}`} className="item"><Rosette lights={w.lights} size={48} label={LightsText(t, w.lights)} /><span className="grow"><WorkName work={w} /><span className="small soft">{[t.phase[w.phase], w.lastPracticedAt ? when(l, t, Math.min(todayDay(), dayOf(w.lastPracticedAt))) : t.g.never, open > 0 && `${open} ${t.thread.step.toLowerCase()}`].filter(Boolean).join(' · ')}</span></span>{w.favorite && <Icon name="star" size={18} />}<Icon name="next" size={18} /></A></li>;
      })}</ul>
    </div>
  );
}

function Resting({ works, refresh }: { works: Work[]; refresh: () => Promise<void> }) {
  const t = useT(), [open, setOpen] = useState(false), [busy, run] = useAct();
  if (!works.length) return null;
  return <section className="stack s" style={{ marginTop: 30 }}><button className="linkish" style={{ justifySelf: 'start' }} aria-expanded={open} onClick={() => setOpen(!open)}>{t.works.archived} ({works.length})</button>
    {open && <ul className="list">{works.map(w => <li key={w.id} className="item"><Rosette lights={w.lights} size={34} /><span className="grow"><WorkName work={w} /></span><button className="btn s" disabled={busy} onClick={() => run(async () => { await patch(`/works/${w.id}`, { archived: false }); await refresh(); })}>{t.workForm.unarchive}</button></li>)}</ul>}</section>;
}

/** The repertoire as a garden seen from above. Drag, pinch, wheel or the buttons move it; Tab walks from work to work. */
export function WorksMap({ world, works, base }: { world: World; works: Work[]; base: string }) {
  const t = useT(), box = useRef<HTMLDivElement>(null), [size, setSize] = useState({ w: 800, h: 560 });
  const narrow = size.w < 480, spots = useMemo(() => layout(works, world.bridges, narrow), [works, world.bridges, narrow]), at = useMemo(() => new Map(spots.map(s => [s.id, s])), [spots]);
  const [view, setView] = useState<{ x: number; y: number; w: number } | null>(null);
  useEffect(() => { const o = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width || 800, h: e.contentRect.height || 560 })); o.observe(box.current!); return () => o.disconnect(); }, []);
  const whole = useMemo(() => frame(spots, size.w / size.h), [spots, size]), v = view ?? whole, h = v.w * size.h / size.w, unit = v.w / size.w;
  const now = useRef({ v, unit }); now.current = { v, unit };
  const zoom = (f: number, cx = 0, cy = 0) => { const { v } = now.current, w = Math.max(260, Math.min(whole.w * 2.2, v.w * f)), k = 1 - w / v.w; setView({ x: v.x + cx * k, y: v.y + cy * k, w }); };
  const fingers = useRef(new Map<number, { x: number; y: number }>()), moved = useRef(0);
  useEffect(() => {
    const el = box.current!;
    const wheel = (e: WheelEvent) => { e.preventDefault(); const r = el.getBoundingClientRect(); zoom(Math.exp(e.deltaY * 0.0014), (e.clientX - r.left - r.width / 2) * now.current.unit, (e.clientY - r.top - r.height / 2) * now.current.unit); };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [whole]); // eslint-disable-line
  const down = (e: React.PointerEvent) => { if (!fingers.current.size) moved.current = 0; fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); };
  const move = (e: React.PointerEvent) => {
    const f = fingers.current, was = f.get(e.pointerId);
    if (!was) return;
    const dx = e.clientX - was.x, dy = e.clientY - was.y;
    moved.current += Math.abs(dx) + Math.abs(dy);
    if (moved.current > 6 && e.currentTarget instanceof Element && !e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.setPointerCapture(e.pointerId);
    if (f.size === 2) { const other = [...f].find(([k]) => k !== e.pointerId)![1], a = Math.hypot(was.x - other.x, was.y - other.y), b = Math.hypot(e.clientX - other.x, e.clientY - other.y); if (a > 8 && b > 8) zoom(a / b); }
    else { const { v, unit } = now.current; setView({ ...v, x: v.x - dx * unit, y: v.y - dy * unit }); }
    f.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const up = (e: React.PointerEvent) => { fingers.current.delete(e.pointerId); };
  const label = Math.max(1, Math.min(1.7, unit * 1.05));
  return (
    <div className="map" ref={box} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={up}>
      <svg viewBox={`${v.x - v.w / 2} ${v.y - h / 2} ${v.w} ${h}`} role="group" aria-label={t.works.map}>
        {[.33, .66, 1].map(r => <circle key={r} r={26 + r * REACH} fill="none" stroke="var(--line)" strokeWidth={1.2} />)}
        {PERSPECTIVES.map(p => { const [x, y] = DIRECTION[p], r = REACH + 50, pad = 16 * unit, edge = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n)), tx = edge(x * r, v.x - v.w / 2 + pad, v.x + v.w / 2 - pad), ty = edge(y * r, v.y - h / 2 + 24 * unit, v.y + h / 2 - pad); let ly = ty + (x ? -8 * unit : 0); const mid = tx - x * 40 * unit;
          // A side's name steps above the flowers that stand on its axis.
          if (x) for (const s of [...spots].sort((a, b) => b.y - a.y)) if (Math.abs(s.x - mid) < 40 + 44 * unit && s.y - 44 < ly && s.y + 38 + 36 * label > ly - 14 * unit) ly = s.y - 46;
          return <g key={p} className={p}><line x1={x * 30} y1={y * 30} x2={x * (REACH + 26)} y2={y * (REACH + 26)} stroke="var(--c)" strokeWidth={1.4} opacity={.5} /><text className="dir" x={tx} y={ly} textAnchor={x > 0 ? 'end' : x < 0 ? 'start' : 'middle'} style={{ fontSize: 14 * unit, paintOrder: 'stroke', stroke: 'var(--paper)', strokeWidth: 5 * unit }}>{t.p[p]}</text></g>; })}
        {world.bridges.map(b => { const p = at.get(b.a), q = at.get(b.b); if (!p || !q) return null; const mx = (p.x + q.x) / 2 + (q.y - p.y) * .12, my = (p.y + q.y) / 2 - (q.x - p.x) * .12; return <path key={b.a + '-' + b.b} className="bridge" d={`M${p.x} ${p.y}Q${mx} ${my} ${q.x} ${q.y}`}><title>{b.knowledge.map(k => world.knowledge.find(x => x.id === k)?.name).filter(Boolean).join(', ')}</title></path>; })}
        {works.map(w => { const s = at.get(w.id)!; return (
          <g key={w.id} className="node" transform={`translate(${s.x} ${s.y})`} tabIndex={0} role="link" aria-label={`${w.title.length > 24 ? w.title.slice(0, 23) + '…' : w.title}${w.composer} ${w.movement}. ${LightsText(t, w.lights)}`} onClick={() => { if (moved.current < 8) go(`${base}/${w.id}`); }} onKeyDown={e => { if (e.key === 'Enter') go(`${base}/${w.id}`); }} onFocus={() => { const { v } = now.current; if (Math.abs(s.x - v.x) > v.w * .42 || Math.abs(s.y - v.y) > v.w * size.h / size.w * .4) setView({ ...v, x: s.x, y: s.y }); }}>
            <circle className="ring" r={38} /><g transform="scale(.68)"><Petals lights={w.lights} /></g>
            <text className="name" y={38 + 18 * label} textAnchor="middle" style={{ fontSize: 15 * label, paintOrder: 'stroke', stroke: 'var(--paper)', strokeWidth: 5, strokeLinejoin: 'round' }}>{w.title.length > 24 ? w.title.slice(0, 23) + '…' : w.title}</text>
            {w.composer && <text className="by" y={38 + 33 * label} textAnchor="middle" style={{ fontSize: 11.5 * label, paintOrder: 'stroke', stroke: 'var(--paper)', strokeWidth: 4, strokeLinejoin: 'round' }}>{w.composer}</text>}
          </g>); })}
      </svg>
      <div className="tools"><button className="ib" aria-label={t.works.zoomIn} onClick={() => zoom(.75)}><Icon name="plus" /></button><button className="ib" aria-label={t.works.zoomOut} onClick={() => zoom(1.33)}><Icon name="minus" /></button><button className="ib" aria-label={t.works.fit} onClick={() => setView(null)}><Icon name="fit" /></button></div>
    </div>
  );
}
