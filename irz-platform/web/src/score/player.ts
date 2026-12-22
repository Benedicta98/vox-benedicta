import type { Note } from '../types';

/**
 * Plays notes with a plain, warm tone made on the spot: no samples to load, works offline. It
 * schedules a little ahead of time, so tempo and loop can change while it sounds.
 */
export class Player {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private timer = 0; private i = 0; private base = 0; private at0 = 0; private run = 0;
  private notes: Note[] = []; private end = 0; private speed = 1; private loop = false;
  private tick: (ms: number) => void = () => {}; private over: () => void = () => {};

  /** Must be called from a tap: browsers allow sound only then. */
  play(notes: Note[], o: { from?: number; end: number; speed?: number; loop?: boolean; onTick?: (ms: number) => void; onEnd?: () => void }) {
    this.stop(true);
    this.ctx ??= new AudioContext();
    void this.ctx.resume();
    this.out = this.ctx.createGain(); this.out.gain.value = 0.5;
    const soft = this.ctx.createDynamicsCompressor();
    this.out.connect(soft).connect(this.ctx.destination);
    this.notes = [...notes].sort((a, b) => a.t - b.t); this.end = o.end; this.speed = o.speed ?? 1; this.loop = !!o.loop; this.tick = o.onTick ?? (() => {}); this.over = o.onEnd ?? (() => {});
    this.seek(o.from ?? 0, 0.12);
    const run = ++this.run;
    this.timer = window.setInterval(() => this.ahead(), 60);
    const frame = () => { if (run !== this.run) return; const p = this.position(); if (p >= 0) this.tick(Math.min(p, this.end)); requestAnimationFrame(frame); };
    requestAnimationFrame(frame);
    this.ahead();
  }
  private seek(ms: number, wait: number) { this.at0 = ms; this.base = this.ctx!.currentTime + wait; this.i = this.notes.findIndex(n => n.t >= ms - 1); if (this.i < 0) this.i = this.notes.length; }
  private position() { return this.at0 + (this.ctx!.currentTime - this.base) * 1000 * this.speed; }

  private ahead() {
    const c = this.ctx!, until = this.position() + 250 * this.speed;
    while (this.i < this.notes.length && this.notes[this.i].t <= until) { const n = this.notes[this.i++]; this.tone(this.base + (n.t - this.at0) / 1000 / this.speed, n.d / 1000 / this.speed, n.m); }
    if (this.position() >= this.end) { if (this.loop) this.seek(0, 0.25); else { const f = this.over; this.stop(); f(); } }
    void c;
  }
  private tone(at: number, len: number, midi: number) {
    const c = this.ctx!, f = 440 * 2 ** ((midi - 69) / 12), t = Math.max(at, c.currentTime), hold = Math.max(0.05, len * 0.94), g = c.createGain();
    const loud = 0.2 * Math.min(1.25, Math.max(0.55, (108 - midi) / 48));
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + 0.008); g.gain.exponentialRampToValueAtTime(loud * 0.45, t + 0.35); g.gain.exponentialRampToValueAtTime(loud * 0.2, t + Math.max(0.4, hold)); g.gain.setTargetAtTime(0, t + hold, 0.06);
    g.connect(this.out!);
    for (const [k, v, type] of [[1, 1, 'triangle'], [2, 0.22, 'sine'], [3, 0.08, 'sine']] as [number, number, OscillatorType][]) { const o = c.createOscillator(), a = c.createGain(); o.type = type; o.frequency.value = f * k; a.gain.value = v; o.connect(a).connect(g); o.start(t); o.stop(t + hold + 0.4); }
  }
  setSpeed(s: number) { if (this.timer) { const p = this.position(); this.speed = s; this.seekSoon(p); } else this.speed = s; }
  private seekSoon(p: number) { this.at0 = p; this.base = this.ctx!.currentTime; }
  setLoop(l: boolean) { this.loop = l; }
  stop(silent = false) {
    clearInterval(this.timer); this.timer = 0; this.run++;
    if (this.out && this.ctx) { const o = this.out; o.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03); setTimeout(() => o.disconnect(), 300); this.out = null; }
    if (!silent) this.over = () => {};
  }
  close() { this.stop(); void this.ctx?.close(); this.ctx = null; }
}
