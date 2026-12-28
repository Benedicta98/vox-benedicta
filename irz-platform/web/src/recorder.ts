import { useCallback, useEffect, useRef, useState } from 'react';

export interface Take { blob: Blob; url: string; name: string; seconds: number }
const KINDS: [string, string][] = [['audio/webm;codecs=opus', 'weba'], ['audio/mp4', 'm4a'], ['audio/ogg;codecs=opus', 'ogg']];

/** Records from the microphone, untouched: speech filters would swallow half of the music. */
export function useRecorder() {
  const [on, setOn] = useState(false), [take, setTake] = useState<Take | null>(null), [seconds, setSeconds] = useState(0), [refused, setRefused] = useState(false);
  const now = useRef<{ r: MediaRecorder; s: MediaStream; t: number; from: number } | null>(null);
  const stop = useCallback(() => { const n = now.current; if (n && n.r.state !== 'inactive') n.r.stop(); }, []);
  const clear = useCallback(() => setTake(t => { if (t) URL.revokeObjectURL(t.url); return null; }), []);
  const start = useCallback(async () => {
    if (now.current) return;
    clear(); setRefused(false); setSeconds(0);
    let s: MediaStream;
    try { s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); } catch { setRefused(true); return; }
    const [mime, ext] = KINDS.find(([m]) => MediaRecorder.isTypeSupported(m)) ?? ['', 'weba'];
    const r = new MediaRecorder(s, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 128_000 }), parts: Blob[] = [], from = Date.now();
    const t = window.setInterval(() => setSeconds(Math.round((Date.now() - from) / 1000)), 500);
    now.current = { r, s, t, from };
    r.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
    r.onstop = () => { clearInterval(t); s.getTracks().forEach(x => x.stop()); now.current = null; setOn(false); const blob = new Blob(parts, { type: r.mimeType || 'audio/webm' }); if (blob.size) setTake({ blob, url: URL.createObjectURL(blob), name: 'felvetel.' + ext, seconds: Math.round((Date.now() - from) / 1000) }); };
    r.start(1000); setOn(true);
  }, [clear]);
  useEffect(() => () => { const n = now.current; if (n) { clearInterval(n.t); n.s.getTracks().forEach(x => x.stop()); } }, []);
  return { on, take, seconds, refused, start, stop, clear, able: typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices };
}
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/**
 * Whole seconds that have passed while [on], counted on from [from]. Always read off the wall clock and never added up
 * tick by tick: a page that is slow, in the background or asleep with the phone's screen loses nothing.
 */
export function useStopwatch(on: boolean, from = 0): number {
  const [seconds, setSeconds] = useState(Math.floor(from)), sum = useRef(from);
  useEffect(() => {
    if (!on) return;
    const since = Date.now(), before = sum.current;
    const read = () => { sum.current = Math.max(sum.current, before + (Date.now() - since) / 1000); setSeconds(Math.floor(sum.current)); };
    const id = setInterval(read, 250);
    return () => { clearInterval(id); read(); };
  }, [on]);
  return seconds;
}
