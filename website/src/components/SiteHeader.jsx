'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowUpRight, ChevronDown, Menu, X } from 'lucide-react';
import { pageNames, chapters } from '../lib/chapters';
import { MotionSwitch } from '@/motion/Motion';
import { doors, DoorLink } from './education/Doors';
import { name, ui } from '@/i18n';
import { keepPlace } from '@/i18n/place';

function Monogram({ lang }) {
  return (
    <span className="identity" aria-hidden="true">
      <svg className="monogram" viewBox="0 0 52 43" fill="none">
        <path d="M4 3h12M9 3v36M4 39h12M9 25 31 3m-7 0h12M16 19l17 20m-7 0h13" />
        <path d="M26 4h9c13 0 14 15 2 17 16 0 15 18 0 18h-4M30 7v11m0 7v5" />
      </svg>
      <span>{name(lang).toUpperCase()}</span>
    </span>
  );
}
function SiteHeader({ lang }) {
  let t = usePathname()?.replace(/\/$/, '') || '/';
  let [s, o] = useState(false);
  let [l, u] = useState(false);
  let [d, v] = useState(false);
  let k = useRef(null);
  let b = useRef(null);
  let j = useRef(null);
  let g = useRef(null);
  let words = ui(lang);
  let router = useRouter();
  useEffect(() => {
    o(false);
    u(false);
    v(false);
  }, [t]);
  useEffect(() => {
    // Behind the open programme the page stands still.
    document.documentElement.toggleAttribute('data-menu', l);
    return () => document.documentElement.removeAttribute('data-menu');
  }, [l]);
  useEffect(() => {
    if (s || l || d) {
      document.addEventListener('pointerdown', e);
      document.addEventListener('keydown', t);
      return () => {
        document.removeEventListener('pointerdown', e);
        document.removeEventListener('keydown', t);
      };
    }
    function e(e) {
      if (!k.current?.contains(e.target)) {
        o(false);
        u(false);
        v(false);
      }
    }
    function t(e) {
      if (e.key === 'Escape') {
        (l ? j : d ? g : b).current?.focus();
        o(false);
        u(false);
        v(false);
      }
    }
  }, [s, l, d]);
  let x = () => {
    o(false);
    u(false);
    v(false);
  };
  return (
    <header
      className={`site-header ${s || d ? 'is-busy' : ''} ${l ? 'menu-showing' : ''}`}
      ref={k}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          x();
        }
      }}
    >
      <div className="header-inner site-width">
        <Link prefetch={false} href={`/${lang}`} className="brand-link" aria-label={`${name(lang)} – ${words.nav.homeOf}`} onClick={x}>
          <Monogram lang={lang} />
        </Link>
        <nav className="desktop-nav" aria-label={words.nav.main}>
          <div className="universe-nav">
            <button
              type="button"
              className={`nav-item ${s ? 'is-open' : ''}`}
              ref={b}
              onClick={() => (x(), o(!s))}
              aria-expanded={s}
              aria-controls="chapter-menu"
            >
              {pageNames[lang].home}
              <ChevronDown size={12} />
            </button>
            {s && (
              <div id="chapter-menu" className="chapter-menu">
                {chapters.map((t, n) => (
                  <Link prefetch={false} href={`/${lang}/${t.id}`} onClick={x} key={t.id}>
                    <span className="menu-number">0{n + 1}</span>
                    <span>
                      {t.title[lang]}
                      <small>{t[lang]}</small>
                    </span>
                    <ArrowUpRight size={15} />
                  </Link>
                ))}
                <Link prefetch={false} href={`/${lang}#universe`} className="menu-overview" onClick={x}>
                  {words.nav.allChapters}
                  <span aria-hidden="true">↗</span>
                </Link>
              </div>
            )}
          </div>
          {['about', 'concerts', 'gallery', 'videos', 'contact'].map((n) => (
            <Link prefetch={false} className="nav-item" href={`/${lang}/${n}`} aria-current={t === `/${lang}/${n}` ? 'page' : undefined} key={n}>
              {pageNames[lang][n]}
            </Link>
          ))}
        </nav>
        <div className="header-end">
          <MotionSwitch lang={lang} className="header-motion" />
          <div className="irz-nav">
            <button
              type="button"
              className={`irz-button ${d ? 'is-open' : ''}`}
              ref={g}
              onClick={() => (x(), v(!d))}
              aria-expanded={d}
              aria-controls="irz-menu"
            >
              <span>
                IRZ<span className="irz-word"> · {words.nav.signIn}</span>
              </span>
              <ChevronDown size={12} aria-hidden="true" />
            </button>
            {d && (
              <div id="irz-menu" className="chapter-menu irz-menu">
                {doors(lang).map((door) => (
                  <DoorLink door={door} key={door.id} onClick={x}>
                    <door.Icon size={17} strokeWidth={1.4} aria-hidden="true" />
                    <span>{door.name}</span>
                  </DoorLink>
                ))}
                <Link prefetch={false} href={`/${lang}/education/irz`} className="menu-overview" onClick={x}>
                  {words.nav.whatIsIrz}
                  <span aria-hidden="true">↗</span>
                </Link>
              </div>
            )}
          </div>
          <div className="languages" role="group" aria-label={words.language.choose}>
            {['hu', 'en'].map((n, s) => (
              <span key={n}>
                {s === 1 && (
                  <span className="lang-separator" aria-hidden="true">
                    /
                  </span>
                )}
                <Link
                  prefetch={false}
                  scroll={false}
                  className={lang === n ? 'active' : ''}
                  lang={n}
                  hrefLang={n}
                  href={(t || '/hu').replace(/^\/(hu|en)(?=\/|$)/, `/${n}`)}
                  aria-label={n === 'hu' ? 'HU – Magyar' : 'EN – English'}
                  aria-current={n === lang ? 'true' : undefined}
                  onClick={(e) => {
                    // The same page in the other language, with everything the address says (what is open, what
                    // is searched for) and at the same place: see i18n/place.js. A new tab is the visitor's own choice.
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
                    e.preventDefault();
                    if (n === lang) return;
                    keepPlace();
                    router.push((t || '/hu').replace(/^\/(hu|en)(?=\/|$)/, `/${n}`) + '/' + location.search + location.hash, { scroll: false });
                  }}
                >
                  {n.toUpperCase()}
                </Link>
              </span>
            ))}
          </div>
          <button
            type="button"
            className="mobile-toggle"
            ref={j}
            aria-expanded={l}
            aria-controls="mobile-nav"
            aria-label={l ? words.nav.closeMenu : words.nav.openMenu}
            onClick={() => (x(), u(!l))}
          >
            {l ? <X /> : <Menu />}
          </button>
        </div>
      </div>
      {l && (
        <nav id="mobile-nav" className="mobile-nav" aria-label={words.nav.menu}>
          <Link prefetch={false} className="mobile-overview" href={`/${lang}#universe`} onClick={x}>
            {pageNames[lang].home}
            <ArrowUpRight size={16} />
          </Link>
          <div className="mobile-chapters">
            {chapters.map((t, n) => (
              <Link prefetch={false} href={`/${lang}/${t.id}`} onClick={x} style={{ '--n': n }} key={t.id}>
                <small>0{n + 1}</small>
                {t.title[lang]}
              </Link>
            ))}
          </div>
          <div className="mobile-pages">
            {['about', 'concerts', 'gallery', 'videos', 'contact'].map((t, n) => (
              <Link prefetch={false} href={`/${lang}/${t}`} onClick={x} style={{ '--n': n + 5 }} key={t}>
                {pageNames[lang][t]}
              </Link>
            ))}
          </div>
          <MotionSwitch lang={lang} />
        </nav>
      )}
    </header>
  );
}

export default SiteHeader;
