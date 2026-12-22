import { type ReactNode, useCallback, useEffect, useId, useRef, useState } from 'react';
import { ApiError } from '../api';
import { problem, useT } from '../i18n';
import { Signal, useSignal, waking } from '../store';
import type { Perspective, Work } from '../types';
import { PERSPECTIVES } from '../types';
import { Icon } from './Icon';
import { Rosette } from './Rosette';

// ---------------------------------------------------------------- words that pass by

interface Toast { id: number; text: string; act?: { label: string; run: () => void } }
const toasts = new Signal<Toast[]>([]);
let next = 1;
export function say(text: string, act?: Toast['act']) {
  const t = { id: next++, text, act };
  toasts.set([...toasts.value.slice(-2), t]);
  setTimeout(() => toasts.set(toasts.value.filter(x => x.id !== t.id)), act ? 8000 : 4500);
}
export function Toasts() {
  const l = useSignal(toasts);
  return <div className="toasts" role="status" aria-live="polite">{l.map(t => <div key={t.id} className="toast"><span>{t.text}</span>{t.act && <button className="linkish" onClick={() => { t.act!.run(); toasts.set(toasts.value.filter(x => x.id !== t.id)); }}>{t.act.label}</button>}</div>)}</div>;
}

/** Runs something that can fail; the person hears why, and the button waits meanwhile. */
export function useAct(): [boolean, (f: () => Promise<unknown>) => Promise<boolean>, string | null] {
  const t = useT();
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const run = useCallback(async (f: () => Promise<unknown>) => {
    setBusy(true); setError(null);
    try { await f(); return true; }
    catch (e) { if (!(e instanceof ApiError)) console.error(e); const m = problem(t, e); setError(m); say(m); return false; }
    finally { setBusy(false); }
  }, [t]);
  return [busy, run, error];
}

/** Loads something once per [key]; null while it is on the way. */
export function useLoad<T>(load: (signal: AbortSignal) => Promise<T>, key: string): { data: T | null; error: ApiError | null; again: () => void } {
  const [state, set] = useState<{ key: string; data: T | null; error: ApiError | null }>({ key, data: null, error: null });
  const [round, again] = useState(0);
  const f = useRef(load); f.current = load;
  useEffect(() => {
    const c = new AbortController();
    f.current(c.signal).then(data => { if (!c.signal.aborted) set({ key, data, error: null }); }, e => { if (!c.signal.aborted) set(s => ({ key, data: s.key === key ? s.data : null, error: e instanceof ApiError ? e : new ApiError(0, 'unknown') })); });
    return () => c.abort();
  }, [key, round]);
  return { data: state.key === key ? state.data : null, error: state.key === key ? state.error : null, again: useCallback(() => again(n => n + 1), []) };
}

// ---------------------------------------------------------------- small parts

/** [patient]: the very first request, which may have to wake a sleeping server; says so once it takes long. */
export function Busy({ patient }: { patient?: boolean }) {
  const t = useT(), up = useSignal(waking), [long, setLong] = useState(false);
  useEffect(() => { if (!patient) return; const f = setTimeout(() => setLong(true), 3500); return () => clearTimeout(f); }, [patient]);
  const say = up || long;
  return <div className="busy" role="status"><span className="spin"><Rosette lights={[.9, .9, .9, .9]} size={46} /></span>{say ? <p className="soft">{t.net.waking}</p> : <span className="sr">{t.g.loading}</span>}</div>;
}
export function Trouble({ error, again }: { error: ApiError; again?: () => void }) {
  const t = useT();
  return <div className="empty"><p>{problem(t, error)}</p>{again && <button className="btn" onClick={again}>{t.g.retry}</button>}</div>;
}
export const Empty = ({ title, children, lights = [0, 0, 0, 0] }: { title: string; children?: ReactNode; lights?: number[] }) => <div className="empty"><Rosette lights={lights} size={64} /><strong>{title}</strong>{children}</div>;

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}
export function Check({ label, hint, value, onChange }: { label: ReactNode; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  return <label className="check"><input type="checkbox" checked={value} onChange={e => onChange(e.target.checked)} /><span>{label}{hint && <small>{hint}</small>}</span></label>;
}
/** A choice of a few words, all in sight. */
export function Pills<T extends string | number>({ label, options, value, onChange, hidden }: { label: string; options: [T, ReactNode, string?][]; value: T | null; onChange: (v: T) => void; hidden?: boolean }) {
  const id = useId();
  return (
    <div className="field" role="group" aria-labelledby={id}><span id={id} className={hidden ? 'sr' : undefined}>{label}</span>
      <div className="pills">{options.map(([v, name, cls]) => <button key={v} type="button" className={'pill ' + (cls ?? '')} aria-pressed={v === value} onClick={() => onChange(v)}>{cls && <i className="dot" />}{name}</button>)}</div>
    </div>
  );
}
export function Tabs<T extends string>({ label, tabs, value, onChange }: { label: string; tabs: [T, ReactNode, string?][]; value: T; onChange: (v: T) => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.querySelector<HTMLElement>('[aria-selected=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [value]);
  const step = (e: React.KeyboardEvent, i: number) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const n = (i + d + tabs.length) % tabs.length;
    onChange(tabs[n][0]); (box.current?.children[n] as HTMLElement).focus();
  };
  return <div className="tabs" role="tablist" aria-label={label} ref={box}>{tabs.map(([v, name, cls], i) => <button key={v} role="tab" type="button" className={cls} aria-selected={v === value} tabIndex={v === value ? 0 : -1} onClick={() => onChange(v)} onKeyDown={e => step(e, i)}>{name}</button>)}</div>;
}

export function Dialog({ title, onClose, children, footer, wide, onSubmit }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean; onSubmit?: () => void }) {
  const t = useT(), ref = useRef<HTMLDialogElement>(null), id = useId();
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  const body = <><div className="body">{children}</div>{footer && <footer>{footer}</footer>}</>;
  return (
    <dialog ref={ref} className={wide ? 'wide' : undefined} aria-labelledby={id} onCancel={e => { if (e.target === e.currentTarget) { e.preventDefault(); onClose(); } }}>
      <header><h2 id={id}>{title}</h2><button className="ib" type="button" aria-label={t.g.close} onClick={onClose}><Icon name="close" /></button></header>
      {onSubmit ? <form style={{ display: 'contents' }} onSubmit={e => { e.preventDefault(); onSubmit(); }}>{body}</form> : body}
    </dialog>
  );
}

/** Asks before something is gone for good. */
export function Sure({ title, text, act, onYes, onClose }: { title: string; text: string; act: string; onYes: () => Promise<unknown>; onClose: () => void }) {
  const t = useT(), [busy, run] = useAct();
  return <Dialog title={title} onClose={onClose} footer={<><button className="btn plain" type="button" onClick={onClose}>{t.g.cancel}</button><button className="btn bad" type="button" disabled={busy} onClick={async () => { if (await run(onYes)) onClose(); }}>{act}</button></>}><p>{text}</p></Dialog>;
}

export const PTag = ({ p, name }: { p: Perspective; name: string }) => <span className={'tag ' + p}><Icon name={p} size={17} />{name}</span>;
export const Dot = ({ p }: { p: Perspective }) => <i className={'dot ' + p} aria-hidden="true" />;

/** The author in small letters, the title in the engraved face, the movement in its italics. */
export function WorkName({ work, big, by = true }: { work: Pick<Work, 'composer' | 'title' | 'movement' | 'catalogue'>; big?: boolean; by?: boolean }) {
  return <span style={{ display: 'block', minWidth: 0 }}>{by && work.composer && <span className="small soft" style={{ display: 'block' }}>{work.composer}</span>}<span className={'work-name' + (big ? ' big' : '')} style={{ display: 'block' }}>{work.title}{work.movement && <>{' '}<em className="mov">{work.movement}</em></>}</span></span>;
}
export const LightsText = (t: ReturnType<typeof useT>, l: number[]) => PERSPECTIVES.map((p, i) => `${t.p[p]} ${Math.round((l[i] ?? 0) * 100)}%`).join(', ');

export async function copy(text: string, done: string) { try { await navigator.clipboard.writeText(text); say(done); } catch { /* the text stands there to be selected */ } }
export const parseNumber = (s: string) => { const n = Number(s.replace(',', '.')); return s.trim() && Number.isFinite(n) ? n : null; };
export const mb = (n: number) => n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} kB` : `${(n / 1024 / 1024).toFixed(1)} MB`;
