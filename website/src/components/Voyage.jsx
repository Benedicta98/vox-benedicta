'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import Scene from '@/motion/Scene';
import { device, eye, moving, onFrame, watch } from '@/motion/state';
import { say, ui } from '@/i18n';

const ACTS = ['facade', 'pipes', 'console'];
/** Where each act stands still in the journey (0–1): its picture is taken there too (public/voyage, scripts/voyage-pictures.cjs). */
const AT = [0.14, 0.5, 0.94];
/** Where one act gives way to the next: the camera is between two pipes, then just out of them again. styles/voyage.css has the same two numbers. */
const CUT = [0.37, 0.715];
/** While the journey is within these, the words of an act stand. Between them the camera travels, and the page says nothing. */
const SAY = [
  [0.05, 0.25],
  [0.425, 0.635],
  [0.84, 0.985],
];
/** A frame later than this (24 a second) is a slow one; this many milliseconds of them, and the scene becomes plainer. */
const LATE = 42;
const PATIENCE = 3800;
const clamp = (x) => Math.min(1, Math.max(0, x));
const nextFrame = () => new Promise((done) => requestAnimationFrame(done));

/**
 * Can this device draw the scene at all? Asked before anything is fetched: a second version of WebGL, float pictures
 * to draw into, and a real graphics card behind it (a browser that draws in software would show one frame every two
 * seconds). The context made for the question is given back at once.
 */
let capable = null;
function canDraw() {
  if (capable !== null) return capable;
  capable = false;
  try {
    if (!window.WebGL2RenderingContext) return false;
    const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
    if (!gl) return false;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String((info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || '');
    const float = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    capable = float && !/swiftshader|llvmpipe|software|basic render/i.test(name);
  } catch {}
  return capable;
}

/**
 * A journey into the instrument: the front of the organ, in between its pipes, down to the console. It is told three
 * times over. Without scripts, or with motion switched off, it is three pictures with their words, set like a printed
 * spread. With motion it is one window that stays while the visitor scrolls, and the pictures pass into each other.
 * And where the device can draw it, the pictures give way to the organ itself, in three dimensions, with a camera
 * that follows the scrolling (src/organ3d, loaded only then). The pictures are photographs of that scene at the three
 * places where it rests, so the organ takes over from its own likeness.
 *
 * The scene costs a visitor nothing until it is wanted and nothing while it cannot be seen: it is fetched after the
 * first sign of life (a scroll, a pointer, a key), built in small pieces, timed on a few unseen frames before it is
 * shown, and drawn only while the window is really on it.
 */
export default function Voyage({ lang }) {
  const t = ui(lang).scene.voyage;
  const section = useRef(null);
  const pin = useRef(null);
  const canvas = useRef(null);
  const [act, setAct] = useState(0);
  const [said, setSaid] = useState(-1);
  const [loading, setLoading] = useState(false);
  const [live, setLive] = useState(false);
  /** A canvas whose graphics context was taken away is of no use to a second try: each try gets its own. */
  const [take, setTake] = useState(0);
  /** Brings an act to where it rests: for the three marks, and for whoever reaches the words with the keyboard. */
  const go = useRef(() => {});

  useEffect(() => {
    const el = section.current;
    const box = pin.current;
    const html = document.documentElement;
    let journey = null; // the scene that is drawn
    let pending = null; // a scene that is being built or timed: end() and the cleanup must reach it too
    let wanted = false; // the scene is being fetched or built
    let spent = false; // this device has shown that it cannot: no further try
    let losses = 0; // how often the graphics context was taken away
    let gone = false;
    let near = false;
    let stirred = scrollY > 0; // the visitor has done something: before that nothing is fetched
    let stop = null;
    let shown = 0;
    let saying = -1;
    let last = -1;
    let before = 0; // when the last frame was drawn; 0: after a pause
    let drawing = false; // the scene was drawn in the last frame of the clock
    let probing = false; // unseen frames are being timed: the stage rests, and the device is not judged by them
    let late = 0; // milliseconds of slow frames, lately
    let heavy = 0; // frames that held the page for a quarter of a second
    let calm = 0; // frames for which the speed is not judged: a plainer scene is being built, or has just come
    let quality = 'high';
    let asked = 0;
    let inSight = false; // the window is (or was, when last looked) on the journey
    let still = -1; // with motion off: the act whose picture is in the middle of the window
    let on = moving();
    /** The device draws the site's own stage without trouble, the visitor wants movement, and has not asked to save data. */
    const able = () => moving() && device.tier > 0 && html.hasAttribute('data-gl') && !navigator.connection?.saveData;
    /** A first guess: phones get the plain scene, tablets and small laptops the middle one, everything else the full
     * one. The unseen frames then say whether the guess holds. */
    const wish = () => {
      const touch = matchMedia('(pointer: coarse)').matches;
      if (device.tier < 2 || (touch && Math.min(innerWidth, innerHeight) < 600)) return 'low';
      return touch || (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4 ? 'medium' : 'high';
    };
    const where = () => {
      const r = el.getBoundingClientRect();
      const room = r.height - box.clientHeight;
      return { to: room > 0 ? clamp(-r.top / room) : 0, covered: r.top <= 0 && r.bottom >= innerHeight };
    };
    const tell = (q) => {
      if (Math.abs(q - last) > 0.0002) el.style.setProperty('--p', (last = q).toFixed(4));
      const a = q < CUT[0] ? 0 : q < CUT[1] ? 1 : 2;
      if (a !== shown) setAct((shown = a));
      const s = SAY.findIndex(([from, to]) => q >= from && q <= to);
      if (s !== saying) setSaid((saying = s));
    };
    const place = (i, behavior) => {
      const r = el.getBoundingClientRect();
      const room = r.height - box.clientHeight;
      if (room > 0) scrollTo({ top: r.top + scrollY + room * AT[i], behavior });
    };
    go.current = (i) => moving() && place(i, 'smooth');
    const size = () => (journey || pending)?.resize(box.clientWidth, box.clientHeight, devicePixelRatio || 1);
    const end = () => {
      pending?.dispose();
      pending = null;
      journey?.dispose();
      journey = null;
      drawing = probing = false;
      late = heavy = calm = 0;
      device.held = false;
      if (!gone) setLive(false);
    };
    /** Three frames nobody sees, each waited for until the graphics card has really drawn it: the middle one counts. */
    async function timed(made) {
      const ms = [];
      probing = true;
      try {
        for (let i = 0; i < 3 && pending === made; i++) {
          await nextFrame();
          if (pending !== made) break;
          device.held = true;
          made.setProgress(where().to);
          ms.push(made.probe());
        }
        await nextFrame();
      } finally {
        probing = false;
        if (!drawing) device.held = false;
      }
      return ms.length === 3 ? ms.sort((a, b) => a - b)[1] : Infinity;
    }
    async function begin() {
      if (wanted || journey || gone || spent || !stirred || !able()) return;
      // A tier fixed by hand (for machines without a graphics card) is not second-guessed, here or inside the scene.
      if (!device.fixed && !canDraw()) return void (spent = true);
      wanted = true;
      setLoading(true);
      let made = null;
      try {
        const { createOrganJourney } = await import('@/organ3d');
        if (gone || !able()) return;
        quality = wish();
        made = pending = createOrganJourney(canvas.current, {
          quality,
          steady: device.fixed,
          software: device.fixed,
          onLost() {
            // The graphics context was taken away (a phone does that to a tab left in the background): the pictures
            // again, and one more try on a new canvas; a second loss is the last.
            end();
            if (++losses > 1) spent = true;
            else if (!gone) setTake((n) => n + 1);
          },
        });
        made.resize(box.clientWidth, box.clientHeight, devicePixelRatio || 1);
        made.setProgress(where().to);
        await made.ready;
        if (pending !== made) return; // given up meanwhile (end() has disposed of it)
        if (!able()) return end();
        if (!device.fixed) {
          // Before anything is shown: is it fast enough here? If not, one step plainer and asked again; and if the
          // plainest is too slow, the pictures stay.
          for (;;) {
            const ms = await timed(made);
            if (pending !== made) return;
            if (ms <= (quality === 'low' ? 50 : 33)) break;
            if (quality === 'low') throw new Error(`too slow for this device (${Math.round(ms)} ms a frame)`);
            quality = quality === 'high' ? 'medium' : 'low';
            if (!(await made.setQuality(quality))) {
              if (pending !== made) return;
              throw new Error('the plainer scene could not be built');
            }
            if (pending !== made) return;
          }
        }
        pending = null;
        journey = made;
        // The first frame is drawn where the visitor is, and only then do the pictures let go.
        size();
        journey.setProgress(where().to);
        journey.frame(performance.now() / 1000, 1e3);
        journey.rest();
        before = 0;
        drawing = false;
        setLive(true);
      } catch (e) {
        // A device that cannot: the pictures stay, and nobody is told about it. (A context taken away while the
        // scene was being built is a loss like any other: one more try, on a new canvas.)
        console.warn('voyage', e);
        if (pending === made) pending = null;
        made?.dispose();
        if (/context lost/i.test(e?.message) && ++losses <= 1 && !gone) setTake((n) => n + 1);
        else spent = true;
        end();
      } finally {
        wanted = false;
        if (!gone) setLoading(false);
      }
    }
    const frame = (time) => {
      const { to, covered } = where();
      // The words and the pictures follow the page at once; the camera has weight and follows a little behind (the scene sees to that).
      tell(to);
      inSight = covered;
      if (!journey) {
        // The stage may not have been ready when the section first came near: ask again now and then.
        if (++asked % 40 === 0) begin();
        return;
      }
      // At both ends the window is the page's own darkness, and before it is filled the section is only on its way:
      // nothing of the scene can be seen then, and nothing is drawn.
      const seen = covered && to > 0 && to < 1;
      // While the organ fills the window, the stage behind it rests and the device is not judged by these frames.
      device.held = seen || probing;
      journey.setProgress(to);
      if (!seen) {
        if (drawing) journey.rest();
        drawing = false;
        before = 0;
        return;
      }
      const now = performance.now();
      const took = before ? now - before : 0;
      before = now;
      journey.setPointer(eye.x, eye.y);
      try {
        // After a pause the camera is where the page is; otherwise it moves by the time that has really passed
        // (the clock's own step is capped, and a camera in slow motion would show one act under the words of another).
        journey.frame(time, drawing ? Math.min(took / 1000, 0.5) : 1e3);
      } catch (e) {
        // An error in the scene must not stop the clock of the whole site.
        console.warn('voyage', e);
        spent = true;
        return end();
      }
      drawing = true;
      if (device.fixed) return;
      // A frame that holds the page itself for a quarter of a second, six times: this is no device for the scene.
      if (calm !== Infinity && performance.now() - now > 250 && ++heavy >= 6) {
        spent = true;
        return end();
      }
      if (calm > 0) return void calm--;
      // The scene lowers its own resolution first. Still too slow for too long (or as low as it goes, and not
      // smooth): one step plainer; and at the plainest, the pictures again.
      const load = journey.load();
      const slow = took > LATE || (load.floored && load.period > 0 && load.avg > Math.max(24, load.period * 1.4));
      late = slow ? late + Math.max(took, 16) : Math.max(0, late - 2 * Math.max(took, 16));
      if (late > PATIENCE) {
        late = 0;
        if (quality === 'low') {
          spent = true;
          return end();
        }
        quality = quality === 'high' ? 'medium' : 'low';
        // While the plainer scene is built the frames are slow for that reason, and it must be seen before it is judged.
        calm = Infinity;
        const held = journey;
        held.setQuality(quality).then(() => {
          if (journey === held) calm = 60;
        });
      }
    };
    const pause = () => {
      before = 0;
      drawing = false;
      journey?.rest();
    };
    const run = () => {
      stop?.();
      stop = null;
      pause();
      // Nothing is drawn while the section is far away, while motion is off, or while the menu lies over the page.
      if (!near || !moving() || html.hasAttribute('data-menu')) return void (device.held = false);
      stop = onFrame(frame);
    };
    const seen = new IntersectionObserver(
      (entries) => {
        // (several crossings may arrive together: the newest is the truth)
        near = entries[entries.length - 1].isIntersecting;
        if (near) begin();
        run();
      },
      { rootMargin: '60% 0px' },
    );
    seen.observe(el);
    /** The first sign of life: only now is the scene worth fetching. */
    const signs = ['scroll', 'pointermove', 'pointerdown', 'keydown', 'touchstart', 'wheel'];
    const stir = () => {
      stirred = true;
      for (const s of signs) removeEventListener(s, stir);
      if (near) begin();
    };
    if (!stirred) for (const s of signs) addEventListener(s, stir, { passive: true });
    /** With motion off the journey is a spread on the page: which of its pictures is in the middle of the window? */
    const spread = () => {
      if (moving()) return;
      const mid = innerHeight / 2;
      still = [...el.querySelectorAll('.voyage-act')].findIndex((li) => {
        const r = li.getBoundingClientRect();
        return r.top <= mid && r.bottom >= mid;
      });
    };
    addEventListener('scroll', spread, { passive: true });
    const changed = () => {
      const was = on;
      on = moving();
      if (was !== on) {
        // The section is 480 windows tall with motion and a third of that without: whoever switches in the middle
        // of it is brought to the same act in the other telling, not dropped into the next section.
        if (!on && inSight) el.querySelectorAll('.voyage-act')[shown]?.scrollIntoView({ block: 'center', behavior: 'instant' });
        else if (on && still >= 0) place(still, 'instant');
        inSight = false;
        spread();
      }
      if (!able()) end();
      else if (near) begin();
      run();
    };
    const unwatch = watch(changed);
    const menu = new MutationObserver(run);
    menu.observe(html, { attributes: true, attributeFilter: ['data-menu'] });
    // A tab that comes back from the background has not been slow: the time away is a pause.
    document.addEventListener('visibilitychange', pause);
    // A window resized, a phone turned, an address bar that comes and goes: the scene is told, and the page is read again.
    const fit = new ResizeObserver(() => {
      size();
      tell(where().to);
    });
    fit.observe(box);
    tell(where().to);
    spread();
    return () => {
      gone = true;
      seen.disconnect();
      menu.disconnect();
      fit.disconnect();
      unwatch();
      for (const s of signs) removeEventListener(s, stir);
      removeEventListener('scroll', spread);
      document.removeEventListener('visibilitychange', pause);
      stop?.();
      end();
    };
  }, []);

  return (
    <section className="voyage" id="organ" ref={section} data-act={act} data-live={live ? '' : undefined} aria-label={t.label}>
      <Scene form="margin" glow={0} />
      <div className="voyage-pin" ref={pin}>
        {/* Once the organ itself is on show the pictures are gone, and the canvas speaks for the act in their place. */}
        <canvas
          className="voyage-canvas"
          ref={canvas}
          key={take}
          role={live ? 'img' : undefined}
          aria-label={live ? t[ACTS[act]].alt : undefined}
          aria-hidden={live ? undefined : 'true'}
        />
        <ol className="voyage-acts">
          {ACTS.map((id, i) => (
            <li className="voyage-act" data-on={said === i ? '' : undefined} key={id}>
              <picture>
                <source media="(max-aspect-ratio: 4/5)" srcSet={`/voyage/${id}-p.webp`} width="1000" height="1250" />
                <img src={`/voyage/${id}.webp`} alt={t[id].alt} width="1600" height="900" loading="lazy" decoding="async" />
              </picture>
              {/* Words reached with the keyboard bring their act with them: nobody reads a sentence that is not there. */}
              <div className="voyage-words site-width" onFocus={() => said !== i && go.current(i)}>
                <p className="eyebrow">
                  <i aria-hidden="true" />
                  {say(t.step, { n: i + 1, total: ACTS.length })}
                </p>
                <h2>{t[id].title}</h2>
                <p className="voyage-text">{t[id].text}</p>
                {i === ACTS.length - 1 && (
                  <Link prefetch={false} className="text-link" href={`/${lang}/music`}>
                    {t.onward} <ArrowUpRight size={16} aria-hidden="true" />
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ol>
        {/* Three marks: where in the journey one is, and for a hand a way to each of its resting places. The words
            themselves are the way for everybody else, so these stay out of the reading order, and a mark that was
            clicked does not keep the focus inside what is hidden from it. */}
        <div className="voyage-marks" aria-hidden="true">
          {ACTS.map((id, i) => (
            <button
              type="button"
              tabIndex={-1}
              data-on={act === i ? '' : undefined}
              onClick={(e) => {
                go.current(i);
                e.currentTarget.blur();
              }}
              key={id}
            >
              <i />
            </button>
          ))}
        </div>
        {/* For the eye only: a screen reader is not told of a picture that is being made ready out of sight. */}
        <p className="voyage-loading" aria-hidden="true">
          {loading ? t.loading : ''}
        </p>
      </div>
    </section>
  );
}

export { AT };
