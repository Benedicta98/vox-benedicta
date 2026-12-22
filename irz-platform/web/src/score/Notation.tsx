import { type MouseEvent, useEffect, useRef, useState } from 'react';
import type { OpenSheetMusicDisplay } from 'opensheetmusicdisplay';
import { type ApiError, send } from '../api';
import type { Place } from '../ui/Bars';
import { Busy, Trouble } from '../ui/kit';

interface Box { x: number; w: number; y: number; b: number }

/** Every bar's place on the page in CSS pixels, from the top of its system to the bottom. */
function boxesOf(osmd: OpenSheetMusicDisplay, dx: number, dy: number): (Box | null)[] {
  const unit = 10 * osmd.zoom;
  return osmd.GraphicSheet.MeasureList.map(staves => {
    let box: Box | null = null;
    for (const m of staves) {
      if (!m?.PositionAndShape || !m.ParentStaffLine) continue;
      const p = m.PositionAndShape.AbsolutePosition, top = p.y * unit, bottom = (p.y + 4) * unit;
      if (!box) box = { x: p.x * unit + dx, w: m.PositionAndShape.Size.width * unit, y: top, b: bottom };
      else { box.y = Math.min(box.y, top); box.b = Math.max(box.b, bottom); }
    }
    return box && { ...box, y: box.y + dy - 14, b: box.b + dy + 14 };
  });
}

/** A MusicXML score, drawn on the device and marked by bars; the same bar stays in view when the level changes. */
export function Notation({ id, zoom, dark, place, here, onTap }: { id: number; zoom: number; dark: boolean; place: Place | null; here: number | null; onTap: (bar: number) => void }) {
  const paper = useRef<HTMLDivElement>(null), host = useRef<HTMLDivElement>(null), osmd = useRef<OpenSheetMusicDisplay | null>(null);
  const [boxes, setBoxes] = useState<(Box | null)[]>([]), [error, setError] = useState<ApiError | null>(null), [round, again] = useState(0), [width, setWidth] = useState(0), [ready, setReady] = useState(0);
  const focus = useRef<number>(0); focus.current = here ?? place?.from ?? focus.current;

  useEffect(() => { let t = 0; const o = new ResizeObserver(([e]) => { const w = Math.round(e.contentRect.width); clearTimeout(t); t = window.setTimeout(() => setWidth(w), 120); }); o.observe(paper.current!); return () => { o.disconnect(); clearTimeout(t); }; }, []);
  useEffect(() => {
    let alive = true;
    setError(null); setBoxes([]); osmd.current = null;
    (async () => {
      const [{ OpenSheetMusicDisplay }, xml] = await Promise.all([import('opensheetmusicdisplay'), send('GET', `/materials/${id}/xml`).then(r => r.text())]);
      if (!alive) return;
      const ink = dark ? '#dfe6f0' : '#16202f';
      host.current!.innerHTML = '';
      const o = new OpenSheetMusicDisplay(host.current!, { autoResize: false, backend: 'svg', drawTitle: false, drawSubtitle: false, drawComposer: false, drawLyricist: false, drawCredits: false, drawPartNames: false, drawPartAbbreviations: false, drawMeasureNumbers: true, drawingParameters: 'compacttight', autoBeam: !xml.includes('<beam'), autoGenerateMultipleRestMeasuresFromRestMeasures: false, followCursor: false, defaultColorMusic: ink, defaultColorNotehead: ink, defaultColorStem: ink, defaultColorRest: ink, defaultColorLabel: ink, defaultColorTitle: ink });
      o.EngravingRules.PageLeftMargin = 2; o.EngravingRules.PageRightMargin = 1;
      await o.load(xml.replace(/^[\uFEFF\s]+/, ''));
      if (!alive) return;
      osmd.current = o; setReady(n => n + 1);
    })().catch(async e => { if (!alive) return; const { ApiError } = await import('../api'); console.error(e); setError(e instanceof ApiError ? e : new ApiError(0, 'score_unreadable')); });
    return () => { alive = false; };
  }, [id, dark, round]);

  useEffect(() => {
    const o = osmd.current;
    if (!o || !width) return;
    o.zoom = zoom; o.render();
    const b = boxesOf(o, host.current!.offsetLeft, host.current!.offsetTop);
    setBoxes(b);
    reveal(b, focus.current, false, true);
  }, [ready, zoom, width]);

  const reveal = (b: (Box | null)[], bar: number, smooth: boolean, always = false) => {
    const x = b[bar], desk = paper.current?.closest('.desk');
    if (!x || !desk) return;
    const top = desk.scrollTop, h = desk.clientHeight;
    if (!always && x.y >= top - 2 && x.b < top + h * 0.74) return;
    desk.scrollTo({ top: Math.max(0, x.y - h * 0.12), behavior: smooth ? 'smooth' : 'auto' });
  };
  useEffect(() => { if (here !== null) reveal(boxes, here, true); }, [here, boxes]);
  useEffect(() => { if (place) reveal(boxes, place.from, true); }, [place?.from]); // eslint-disable-line

  const tap = (e: MouseEvent) => {
    const r = paper.current!.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    let best = -1, near = 60;
    boxes.forEach((b, i) => { if (!b || x < b.x || x > b.x + b.w) return; const d = y < b.y ? b.y - y : y > b.b ? y - b.b : 0; if (d < near) { near = d; best = i; } });
    if (best >= 0) onTap(best);
  };
  const runs: Box[] = [];
  if (place) for (let i = place.from; i <= place.to; i++) { const b = boxes[i], last = runs.at(-1); if (!b) continue; if (last && Math.abs(last.y - b.y) < 2 && b.x >= last.x) { last.w = b.x + b.w - last.x; last.b = Math.max(last.b, b.b); } else runs.push({ ...b }); }
  const now = here !== null ? boxes[here] : null;
  return (
    <div className="score" ref={paper} onClick={tap} style={{ color: dark ? '#dfe6f0' : undefined }}>
      {runs.map((b, i) => <div key={i} className="mark range" style={{ left: b.x, top: b.y, width: b.w, height: b.b - b.y }} />)}
      {now && <div className="mark here" style={{ left: now.x, top: now.y, width: now.w, height: now.b - now.y }} />}
      <div className="osmd" ref={host} />
      {error ? <Trouble error={error} again={() => again(n => n + 1)} /> : !boxes.length && <Busy />}
    </div>
  );
}
