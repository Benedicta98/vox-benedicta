import { createStage } from './gl';
import { device, eye, moving, onFrame, watch } from './state';

/** Every section with something to show, in the order of the page: { section, img, name, kind, x, y, form, lift, glow }. */
const cast = new Set();
let director = null;
export function enter(part) {
  cast.add(part);
  director?.changed();
  return () => {
    cast.delete(part);
    director?.left(part);
  };
}

const READING = { form: 'margin', y: 0 };
const PIXELS = [0.7e6, 1.1e6, 2.6e6];
const clamp = (x) => Math.min(1, Math.max(0, x));
/** How bright the lines are: full in their own scene, less and less as the text that follows comes up, and quiet in the margin. */
const light = (part, narrow) => (part ? 0.12 + 0.88 * smooth(0.3, 0.9, part.cover) * part.reach * part.glow : narrow ? 0.24 : 0.42);
const smooth = (a, b, x) => {
  const u = clamp((x - a) / (b - a));
  return u * u * (3 - 2 * u);
};

/** Decides, frame by frame, what the canvas shows: the pictures of the sections in sight, and which form the lines take. */
export function direct(canvas) {
  const html = document.documentElement;
  let stage = null;
  let textures = new Map();
  let ghosts = [];
  let from = { form: 'staff', y: 0 };
  let to = from;
  let next = null;
  let step = 1;
  let glow = 0;
  let lead = null;
  let clock = 0;
  let stop = null;
  let asked = 0;
  let w = 0;
  let h = 0;

  const build = () => {
    try {
      stage = createStage(canvas);
    } catch (e) {
      console.warn('The stage stays dark:', e);
      stage = null;
    }
    textures = new Map();
    size();
  };
  const size = () => {
    if (!stage) return;
    w = innerWidth;
    h = canvas.clientHeight || innerHeight;
    stage.size(w, h, Math.min(devicePixelRatio || 1, 2, Math.sqrt(PIXELS[device.tier] / (w * h))));
  };

  const load = async (src, small) => {
    const entry = { ready: false, used: performance.now() };
    textures.set(src, entry);
    const owner = stage;
    try {
      const blob = await (await fetch(src)).blob();
      const picture = await createImageBitmap(blob);
      if (stage !== owner || !stage) return;
      Object.assign(entry, { t: stage.texture(picture), w: picture.width, h: picture.height, ready: true });
      picture.close();
      if (!small) again();
    } catch {
      entry.failed = true;
    }
  };
  const need = (src, small) => {
    if (!src) return null;
    if (!textures.has(src)) void load(src, small);
    const e = textures.get(src);
    e.used = performance.now();
    return e;
  };
  const tidy = () => {
    const most = innerWidth < 800 ? 8 : 12;
    if (textures.size <= most) return;
    const [src, old] = [...textures].filter(([, e]) => e.ready && performance.now() - e.used > 4000).sort((a, b) => a[1].used - b[1].used)[0] ?? [];
    if (!src) return;
    stage.forget(old.t);
    textures.delete(src);
  };

  function draw(time, dt) {
    // Covered by something that fills the window: nothing of this canvas can be seen, so nothing is drawn.
    if (!stage || !w || device.held) return;
    const still = !moving();
    const seen = [];
    let best = null;
    let waiting = false;
    for (const part of cast) {
      const r = part.section.getBoundingClientRect();
      // What was drawn counts only for the frame it was drawn in: a part that has left the window leaves no picture
      // behind when its page is left later.
      part.last = null;
      if (!r.height) continue;
      part.cover = (Math.min(r.bottom, h) - Math.max(r.top, 0)) / Math.min(h, r.height);
      if (part.img && device.tier > 0 && r.top < h * 2 && r.bottom > -h * 0.5) {
        const src = part.img.currentSrc;
        const pic = src && part.img.complete ? need(src) : null;
        const deep = part.depth ? need(part.depth(src), true) : null;
        if (r.top < h && r.bottom > 0) {
          if (pic?.failed) waiting = false;
          else if (!pic?.ready || (deep && !deep.ready && !deep.failed)) waiting = true;
          else {
            // The same picture arriving again (a chapter opened from its own scene on the home page) carries on from
            // where its fading copy stands, so it does not dip to dark on the way.
            part.life = still ? 1 : Math.min(1, (part.life ?? ghosts.find((g) => g.src === src)?.show ?? 0) + dt / 1.5);
            const top = r.top;
            const show = part.life * (still ? 1 : smooth(0, 0.3, (Math.min(r.bottom, h) - Math.max(top, 0)) / Math.min(h, r.height)));
            seen.push(
              (part.last = {
                src,
                kind: part.kind,
                pic: pic.t,
                deep: deep?.ready ? deep.t : null,
                w: pic.w,
                h: pic.h,
                x: w / h > 0.8 ? part.x : part.px,
                y: part.y,
                // A portrait on a narrow window: so small that its head ends where the words begin (Scene.jsx),
                // and never more than four fifths of the height, or the sides of the head would be cut.
                span: part.head && part.free > 0 && w / h <= 0.8 ? Math.min(0.8, part.free / part.head / h) : 1,
                part: /-p\.webp$/.test(src) ? part.part : undefined,
                top,
                bottom: r.bottom,
                show,
                zoom: 1.02 + 0.05 * (1 - part.life) + 0.04 * clamp(-top / h),
                slide: still ? 0 : (0.02 * (top + r.bottom - h)) / (h + r.height),
              }),
            );
          }
        }
      }
      // Lines that lie outside their own scene would only cross out the text before or after it.
      const line = (0.5 - part.lift / 2) * h;
      part.reach = smooth(0, 0.22 * h, r.bottom - line) * smooth(0, 0.14 * h, line - r.top);
      if (part.reach > 0.05 && part.cover > (part === lead ? 0.44 : 0.5) && (!best || part.cover > best.cover + 0.05)) best = part;
    }
    lead = best;
    const wish = best ? { form: best.form, y: best.lift } : READING;
    if (wish.form !== to.form || wish.y !== to.y) next = wish;
    else next = null;
    if (still) {
      if (next) from = to = next;
      next = null;
      step = 1;
      glow = light(best, w < 800);
      ghosts = [];
    } else {
      step = Math.min(1, step + dt / (next ? 1.1 : 2.1));
      if (next && step >= 1) {
        from = to;
        to = next;
        next = null;
        step = 0;
      }
      glow += (light(best, w < 800) - glow) * (1 - Math.exp(-dt * 1.5));
    }
    stage.clear();
    ghosts = ghosts.filter((g) => {
      if (seen.some((s) => s.src === g.src)) return false;
      g.show = Math.max(0, g.show - dt / 0.8);
      if (g.show) stage.picture(g, time, eye);
      return g.show > 0;
    });
    for (const s of seen) stage.picture(s, time, eye);
    stage.lines(
      { from, to, step, glow, dust: still ? 0 : [0, 0.45, 1][device.tier], sound: eye.sound },
      time,
      dt,
      still ? { ...eye, px: -1, py: -1, x: 0, y: 0, wind: 0 } : eye,
    );
    // The pictures of the page itself step back as soon as the stage can show them.
    if (!waiting) html.toggleAttribute('data-gl', device.tier > 0);
    tidy();
  }

  /** Standing still there is no clock: one drawing whenever something has changed. */
  const again = () => {
    if (moving() || asked) return;
    asked = requestAnimationFrame(() => {
      asked = 0;
      draw(11, 0);
    });
  };
  const run = () => {
    stop?.();
    stop = moving() ? onFrame((_, dt) => draw((clock += dt), dt)) : null;
    size();
    again();
  };
  const resize = () => {
    size();
    again();
  };
  const lost = (e) => {
    e.preventDefault();
    stage = null;
    html.removeAttribute('data-gl');
  };
  const back = () => {
    build();
    again();
  };
  build();
  if (!stage) return null;
  addEventListener('resize', resize);
  addEventListener('scroll', again, { passive: true });
  canvas.addEventListener('webglcontextlost', lost);
  canvas.addEventListener('webglcontextrestored', back);
  const unwatch = watch(run);
  run();
  director = {
    changed: again,
    left(part) {
      if (part.last && part.last.show > 0.05 && part.last.bottom > 0 && part.last.top < h) ghosts.push({ ...part.last });
      eye.wind = Math.max(eye.wind, 0.8);
    },
    stop() {
      director = null;
      stop?.();
      unwatch();
      removeEventListener('resize', resize);
      removeEventListener('scroll', again);
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', back);
      html.removeAttribute('data-gl');
    },
  };
  return director;
}
