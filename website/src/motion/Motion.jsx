'use client';
import { useEffect, useLayoutEffect, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { eye, moving, setMoving, start, watch } from './state';
import { toolkit } from './toolkit';
import { ui } from '@/i18n';
import { findPlace } from '@/i18n/place';

/** What rises into place when it comes into sight. Only what lies below the window when the page opens; nothing waits without scripts. */
const RISING = [
  '.section-title',
  '.eyebrow',
  '.ap-overline',
  '.section-kicker',
  '.ap-section h2',
  '.ap-section h3',
  '.ap-composition-section h2',
  '.ap-prose',
  '.ap-callout > a',
  '.ap-accordions details',
  '.ap-interest-list li',
  '.ap-storm-feature',
  '.ap-storm-lead',
  '.rep-row',
  '.pg-print',
  '.ed-article-row',
  '.ed-project-row',
  '.ed-demo-copy > p',
  '.ed-lede',
  '.ed-metadata',
  '.ed-features li',
  '.lab-demo-screen',
  '.edu-door',
  '.edu-topics li',
  '.edu-principle > *',
  '.edu-text',
  '.edu-shot',
  '.edu-model',
  '.edu-steps li',
  '.bio-timeline-list > li',
  '.bio-prose p',
  '.bio-visit-body > *',
  '.bio-contact-list > *',
  '.bio-person',
  '.archive-links',
  '.footer-inner > *',
  '[data-rise]',
].join(',');

function rise() {
  if (!moving() || !('IntersectionObserver' in window)) return () => {};
  const seen = new IntersectionObserver(
    (entries) => {
      let n = 0;
      for (const e of entries.sort(
        (a, b) => a.boundingClientRect.top - b.boundingClientRect.top || a.boundingClientRect.left - b.boundingClientRect.left,
      )) {
        if (!e.isIntersecting && e.boundingClientRect.top > 0) continue;
        e.target.style.setProperty('--n', Math.min(n++, 8));
        e.target.setAttribute('data-risen', 'in');
        seen.unobserve(e.target);
      }
    },
    { threshold: 0.01 },
  );
  const met = new WeakSet();
  const find = () => {
    for (const el of document.querySelectorAll(RISING)) {
      if (met.has(el)) continue;
      met.add(el);
      // What asks to be unveiled (data-reveal) is the toolkit's; it would only rise twice.
      if (el.hasAttribute('data-reveal') || el.closest('[data-still]') || el.parentElement.closest('[data-risen="wait"]')) continue;
      if (el.getBoundingClientRect().top < innerHeight * 0.95) continue;
      el.setAttribute('data-risen', 'wait');
      seen.observe(el);
    }
  };
  let asked = 0;
  const later = new MutationObserver(() => {
    asked ||= requestAnimationFrame(() => {
      asked = 0;
      find();
    });
  });
  find();
  later.observe(document.body, { childList: true, subtree: true });
  return () => {
    later.disconnect();
    seen.disconnect();
    cancelAnimationFrame(asked);
    for (const el of document.querySelectorAll('[data-risen="wait"]')) el.removeAttribute('data-risen');
  };
}

/** The new page's name reaches the tab only after the passage between the two pages; until then the old one stays there. */
function keepTitle() {
  let name = document.title;
  let held = null;
  const look = () => {
    const own = document.querySelector('head > title:not([data-held])');
    if (own) {
      name = own.textContent || name;
      held?.remove();
      held = null;
    } else if (!held) {
      held = document.createElement('title');
      held.setAttribute('data-held', '');
      held.textContent = name;
      document.head.append(held);
    }
  };
  const seen = new MutationObserver(look);
  seen.observe(document.head, { childList: true });
  return () => {
    seen.disconnect();
    held?.remove();
  };
}

/**
 * Rest or movement is written on <html> before the first paint (BOOT in ./state). A change of language renders the
 * frame of the document anew and the attribute is gone: it is put back, from the visitor's own choice or else the
 * system's setting, before anything asks whether things may move. Without it a visitor at rest would be moved again.
 */
function keepChoice() {
  const html = document.documentElement;
  if (html.dataset.motion) return;
  let own = null;
  try {
    own = localStorage.getItem('motion');
  } catch {}
  html.dataset.motion = own || (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'off' : 'on');
}

const useMoving = () => useSyncExternalStore(watch, moving, () => true);

/** The behaviour every page shares: things rise into sight, the toolkit answers pointer and scrolling, the header knows the way. */
export default function Motion() {
  const path = usePathname();
  const on = useMoving();
  useLayoutEffect(keepChoice, [path]);
  useEffect(() => rise(), [path, on]);
  useEffect(() => toolkit(), [path, on]);
  useEffect(() => findPlace(), [path]);
  useEffect(keepTitle, []);
  useEffect(() => {
    // The lines feel every change of page.
    eye.wind = Math.max(eye.wind, 0.7);
  }, [path]);
  useEffect(() => {
    start();
    const html = document.documentElement;
    let last = scrollY;
    let asked = 0;
    const measure = () => {
      asked = 0;
      const y = scrollY;
      const room = html.scrollHeight - innerHeight;
      html.style.setProperty('--read', room > 40 ? Math.min(1, y / room).toFixed(4) : 0);
      html.toggleAttribute('data-scrolled', y > 40);
      if (Math.abs(y - last) > 6) {
        html.toggleAttribute('data-away', y > last && y > innerHeight * 0.5);
        last = y;
      }
    };
    const scroll = () => (asked ||= requestAnimationFrame(measure));
    measure();
    addEventListener('scroll', scroll, { passive: true });
    addEventListener('resize', scroll);
    return () => {
      removeEventListener('scroll', scroll);
      removeEventListener('resize', scroll);
    };
  }, []);
  return null;
}

/** Switches every movement of the site on or off; the choice is remembered on this device. */
export function MotionSwitch({ lang, className = '' }) {
  const on = useMoving();
  const t = ui(lang).motion;
  return (
    <button type="button" className={`motion-switch ${className}`} aria-pressed={on} onClick={() => setMoving(!on)} title={t.hint}>
      <svg viewBox="0 0 28 12" width="28" height="12" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden="true">
        <path className="wave" d="M0 6C3.5 6 3.5 1 7 1s3.5 10 7 10 3.5-10 7-10 3.5 5 7 5" />
        <path className="rest" d="M0 6h28" />
      </svg>
      <span>{t.label}</span>
      <span className="switch-state" aria-hidden="true">
        {on ? t.on : t.off}
      </span>
    </button>
  );
}
