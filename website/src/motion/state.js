/**
 * What everything that moves has in common: whether it may move, how much the device can take, one clock for
 * all, where the visitor looks, and how loud the music is.
 */
const root = () => document.documentElement;
const listeners = new Set();
const changed = () => listeners.forEach((f) => f());

/** Runs before the first paint (app/[lang]/layout.jsx): the visitor's own choice, otherwise the system's setting. */
export const BOOT = `(function(d){var s;try{s=localStorage.getItem('motion')}catch(e){}d.dataset.motion=s||(matchMedia('(prefers-reduced-motion: reduce)').matches?'off':'on')})(document.documentElement)`;

export const watch = (f) => {
  listeners.add(f);
  return () => listeners.delete(f);
};
export const moving = () => root().dataset.motion !== 'off';
export function setMoving(on) {
  root().dataset.motion = on ? 'on' : 'off';
  try {
    localStorage.setItem('motion', on ? 'on' : 'off');
  } catch {}
  changed();
}

/** 2: everything · 1: fewer pixels, fewer pictures at once · 0: the lines only. Found out from the frames themselves.
 * held: the stage is covered and rests (components/Voyage.jsx). */
export const device = { tier: 2, fixed: false, held: false };
const slow = { since: 0, frames: 0, warm: 0 };
function judge(gap) {
  // The first second belongs to loading; a gap of a quarter second is a hidden tab, not a slow device.
  // While something else has the whole window (the organ in three dimensions), its frames are not this stage's to judge.
  if (device.fixed || device.held || gap > 0.25 || ++slow.warm < 50) return;
  slow.since += gap;
  if (++slow.frames < 80) return;
  if (slow.since / slow.frames > 1 / 42 && device.tier > 0) {
    device.tier--;
    slow.warm = 20;
    changed();
  }
  slow.since = slow.frames = 0;
}

const jobs = new Set();
let frame = 0;
let last = 0;
function tick(now) {
  const gap = (now - last) / 1000;
  last = now;
  judge(gap);
  sense(Math.min(gap, 0.05));
  for (const job of jobs) job(now / 1000, Math.min(gap, 0.05));
  frame = jobs.size && !document.hidden ? requestAnimationFrame(tick) : 0;
}
function wake() {
  if (frame || !jobs.size || document.hidden) return;
  last = performance.now();
  frame = requestAnimationFrame(tick);
}
/** One loop for all; a job gets the time and the step in seconds. Returns how to stop. */
export function onFrame(job) {
  jobs.add(job);
  wake();
  return () => jobs.delete(job);
}

/** Where the eye is: the pointer, the tilt of the phone, or, without either, a slow wandering. All of it softened. */
export const eye = { x: 0, y: 0, px: -1, py: -1, scroll: 0, wind: 0, still: 0, sound: 0 };
const aim = { x: 0, y: 0, tilt: false, at: 0 };
export const sound = { read: () => 0 };
function sense(dt) {
  const now = performance.now() / 1000;
  const wander = now - aim.at > 5 ? 1 : 0;
  const tx = wander ? Math.sin(now * 0.21) * 0.55 : aim.x;
  const ty = wander ? Math.sin(now * 0.17 + 1) * 0.4 : aim.y;
  const ease = 1 - Math.exp(-dt * (wander ? 0.7 : 3));
  eye.x += (tx - eye.x) * ease;
  eye.y += (ty - eye.y) * ease;
  const y = window.scrollY;
  const speed = Math.min(Math.abs(y - eye.scroll) / Math.max(dt, 0.008) / 2600, 1);
  eye.scroll = y;
  eye.wind += (speed - eye.wind) * (1 - Math.exp(-dt * (speed > eye.wind ? 9 : 1.6)));
  eye.still = speed > 0.01 || now - aim.at < 3 ? 0 : eye.still + dt;
  eye.sound += (sound.read() - eye.sound) * (1 - Math.exp(-dt * 10));
}

let started = false;
/** Once, when the first page is there. */
export function start() {
  if (started) return;
  started = true;
  try {
    // For looking at the site on machines without a graphics card.
    const tier = localStorage.getItem('tier');
    if (tier) Object.assign(device, { tier: +tier, fixed: true });
  } catch {}
  eye.scroll = window.scrollY;
  const look = (e) => {
    aim.x = (e.clientX / innerWidth) * 2 - 1;
    aim.y = (e.clientY / innerHeight) * 2 - 1;
    aim.at = performance.now() / 1000;
    eye.px = e.clientX;
    eye.py = e.clientY;
  };
  addEventListener('pointermove', look, { passive: true });
  addEventListener('pointerdown', look, { passive: true });
  if (matchMedia('(pointer: coarse)').matches && typeof DeviceOrientationEvent !== 'undefined' && !DeviceOrientationEvent.requestPermission) {
    let rest = null;
    addEventListener('deviceorientation', (e) => {
      if (e.beta === null || e.gamma === null) return;
      // However the phone is held is straight ahead; it forgets slowly, so a new position becomes the new middle.
      rest ??= { b: e.beta, g: e.gamma };
      rest.b += (e.beta - rest.b) * 0.01;
      rest.g += (e.gamma - rest.g) * 0.01;
      const x = Math.max(-1, Math.min(1, (e.gamma - rest.g) / 22));
      const y = Math.max(-1, Math.min(1, (e.beta - rest.b) / 22));
      if (Math.hypot(x - aim.x, y - aim.y) < 0.02) return;
      Object.assign(aim, { x, y, at: performance.now() / 1000 });
    });
  }
  document.addEventListener('visibilitychange', wake);
}
