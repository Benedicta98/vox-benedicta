import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { ApiError, fileUrl, get, put } from '../api';
import { ROOT } from '../route';
import { useT } from '../i18n';
import type { Place } from '../ui/Bars';
import { placeText } from '../ui/Bars';
import { Busy, say, Trouble, useAct } from '../ui/kit';

interface Anchor { bar: number; value: number }

/** Pages of a PDF, each drawn when it comes near. A bar can be tied to a page, so the score opens where the work is. */
export function Pdf({ id, zoom, place, mine, foot }: { id: number; zoom: number; place: Place | null; mine: boolean; foot: HTMLElement | null }) {
  const t = useT(), [doc, setDoc] = useState<PDFDocumentProxy | null>(null), [error, setError] = useState<ApiError | null>(null), [anchors, setAnchors] = useState<Anchor[]>([]), [page, setPage] = useState(1), [round, again] = useState(0), box = useRef<HTMLDivElement>(null), [width, setWidth] = useState(0), [busy, run] = useAct();
  useEffect(() => { const o = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width))); o.observe(box.current!); return () => o.disconnect(); }, []);
  useEffect(() => {
    let alive = true, task: { destroy(): Promise<void> } | null = null;
    (async () => {
      const pdf = await import('pdfjs-dist');
      pdf.GlobalWorkerOptions.workerSrc = worker;
      const [marks] = await Promise.all([get<Anchor[]>(`/materials/${id}/anchors`).catch(() => [] as Anchor[])]);
      const loading = pdf.getDocument({ url: fileUrl(`/materials/${id}/file`), withCredentials: true, disableRange: true, disableStream: true, wasmUrl: ROOT + '/pdf/wasm/', cMapUrl: ROOT + '/pdf/cmaps/', standardFontDataUrl: ROOT + '/pdf/standard_fonts/' });
      task = loading;
      const d = await loading.promise;
      if (alive) { setAnchors(marks); setDoc(d); }
    })().catch(e => { if (alive) { console.error(e); setError(new ApiError(0, navigator.onLine ? 'score_unreadable' : 'offline')); } });
    return () => { alive = false; void task?.destroy(); };
  }, [id, round]);
  // The nearest page tied to a bar at or before the chosen one.
  const goal = place ? anchors.filter(a => a.bar <= place.from).sort((a, b) => b.bar - a.bar)[0]?.value : undefined;
  useEffect(() => { if (doc && goal && width) requestAnimationFrame(() => box.current?.querySelector(`[data-page="${goal}"]`)?.scrollIntoView({ block: 'start' })); }, [doc, goal, width > 0]); // eslint-disable-line
  const here = anchors.some(a => place && a.bar === place.from && a.value === page);
  return (
    <div ref={box}>
      {error ? <Trouble error={error} again={() => { setError(null); again(n => n + 1); }} /> : !doc ? <Busy /> : <div className="pages">{Array.from({ length: doc.numPages }, (_, i) => <Page key={i + '/' + id} doc={doc} n={i + 1} width={Math.min(width - 16, 1000) * zoom} onNear={setPage} />)}</div>}
      {doc && place && mine && doc.numPages > 1 && foot && createPortal(<div className="player"><span className="small grow">{t.mat.pageHint}</span><button className="btn s" disabled={busy || here} onClick={() => run(async () => { await put(`/materials/${id}/anchors`, { bar: place.from, value: page }); setAnchors(a => [...a.filter(x => x.bar !== place.from), { bar: place.from, value: page }]); say(t.g.saved); })}>{t.mat.pageAt}: {placeText(t, place.from, place.from)}, {page}/{doc.numPages}</button></div>, foot)}
    </div>
  );
}

function Page({ doc, n, width, onNear }: { doc: PDFDocumentProxy; n: number; width: number; onNear: (n: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null), [near, setNear] = useState(n < 3), [ratio, setRatio] = useState(1.414);
  useEffect(() => {
    const a = new IntersectionObserver(([e]) => { if (e.isIntersecting) setNear(true); }, { root: ref.current!.closest('.desk'), rootMargin: '900px' });
    const b = new IntersectionObserver(([e]) => { if (e.isIntersecting) onNear(n); }, { root: ref.current!.closest('.desk'), rootMargin: '-25% 0px -65%' });
    a.observe(ref.current!); b.observe(ref.current!);
    return () => { a.disconnect(); b.disconnect(); };
  }, [n, onNear]);
  useEffect(() => {
    if (!near || width < 50) return;
    let task: { cancel(): void; promise: Promise<void> } | null = null, alive = true;
    void doc.getPage(n).then(p => {
      if (!alive) return;
      const one = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: width / one.width * Math.min(devicePixelRatio, 2.5) }), c = ref.current!;
      setRatio(one.height / one.width); c.width = v.width; c.height = v.height;
      task = p.render({ canvas: c, viewport: v }); task.promise.catch(() => {});
    });
    return () => { alive = false; task?.cancel(); };
  }, [doc, n, near, width]);
  return <canvas ref={ref} data-page={n} role="img" aria-label={`${n} / ${doc.numPages}`} style={{ width, height: width * ratio, maxWidth: 'none' }} />;
}
