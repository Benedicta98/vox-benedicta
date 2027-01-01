'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { format, say, tr } from '@/i18n';
import { useReadTopics } from '@/components/readTopics';

const WORDS = {
  eyebrow: tr('Gondolattérkép', 'Map of ideas'),
  heading: tr('Ahol a kérdések összeérnek', 'Where the questions meet'),
  hint: tr(
    '{topics} téma, {links} kapcsolat. A vonalak azt mutatják, melyik kérdés melyikhez vezet tovább',
    '{topics} topics, {links} connections. The lines show which question leads on to which',
  ),
  // Only a pointer can rest on a star; under a finger the same star simply opens.
  rest: tr(': állj meg egy csillagon, és kivilágosodnak a szomszédai', ': rest on a star and its neighbours light up'),
  keys: tr('A nyílbillentyűkkel csillagról csillagra léphetsz.', 'The arrow keys take you from star to star.'),
  joined: tr('Kapcsolódik hozzá: {list}.', 'Connected to: {list}.'),
  read: tr('Már megnyitottad.', 'You have opened this one.'),
  ringed: tr('A gyűrűs csillagokat már megnyitottad.', 'The ringed stars are topics you have already opened.'),
};
/* A line ends a little before its star, as on a chart of the sky. */
const CLEAR = 9;
const radius = (links) => 2.4 + links * 0.62;

/**
 * The ten topics as a constellation: a star for each, a line wherever one names the other among its related topics
 * (ideaMapLayout.js says where they stand). It is a list of links that happens to be laid out as a sky: a screen
 * reader and the Tab key get the list, the pointer and the arrow keys get the map. In a narrow window the same list
 * stands in a column, and the lines become arcs beside it.
 */
export default function IdeaMap({ lang, base, map, items }) {
  const [active, setActive] = useState(null);
  const field = useRef(null);
  // The star the keyboard stands on stays lit when the pointer has looked at another one and gone.
  const held = useRef(null);
  // Its question is said at the foot of the map, which stays in the window with it (the head may be far above).
  const [keyed, setKeyed] = useState(null);
  const read = useReadTopics();
  const { stars, lines, row, width, height } = map;
  const lit = active === null ? null : new Set([active, ...stars[active].near]);
  const where = [];
  row.forEach((i, r) => (where[i] = r));

  useEffect(() => {
    // The stars come out one after the other when the map is first seen; whoever wants no motion sees them at once.
    const el = field.current;
    if (!('IntersectionObserver' in window) || el.getBoundingClientRect().top < innerHeight * 0.9) return;
    el.setAttribute('data-sky', 'wait');
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        el.setAttribute('data-sky', 'in');
        seen.disconnect();
      },
      { threshold: 0.2 },
    );
    seen.observe(el);
    return () => {
      seen.disconnect();
      el.removeAttribute('data-sky');
    };
  }, []);

  /** The arrow keys walk the sky: to the nearest star that lies in that direction. In a column they step up and down. */
  const walk = (e, i) => {
    const way = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key];
    if (!way || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const links = field.current.querySelectorAll('a');
    let next = null;
    if (getComputedStyle(field.current).getPropertyValue('--column').trim() === '1') {
      next = way[1] ? row[where[i] + way[1]] : undefined;
    } else {
      let best = Infinity;
      stars.forEach((s, j) => {
        const along = (s.x - stars[i].x) * way[0] + (s.y - stars[i].y) * way[1];
        const across = Math.abs((s.x - stars[i].x) * way[1]) + Math.abs((s.y - stars[i].y) * way[0]);
        // Only what lies ahead, and rather straight ahead than far to the side.
        if (j === i || along <= 0 || across > along * 2.2) return;
        const far = along + across * 1.8;
        if (far < best) {
          best = far;
          next = j;
        }
      });
    }
    if (next === undefined || next === null) return;
    e.preventDefault();
    links[where[next]]?.focus();
  };

  const shown = active === null || active === keyed ? null : items[active];
  return (
    <section className="ed-map">
      <div className="ed-map-head">
        <div>
          <p className="eyebrow">{WORDS.eyebrow[lang]}</p>
          <h2 id="idea-map" className="section-title">
            {WORDS.heading[lang]}
          </h2>
        </div>
        {/* What the star under the pointer asks; for the keyboard it is said at the foot. The same words are in its link,
            so a screen reader needs no second telling. */}
        <div className="ed-map-caption" aria-hidden="true">
          {shown ? (
            <div key={active}>
              <span className="ed-type">{shown.theme}</span>
              <p>{shown.body}</p>
            </div>
          ) : (
            <p className="ed-map-hint">
              {say(WORDS.hint[lang], { topics: stars.length, links: lines.length })}
              <span className="ed-map-rest">{WORDS.rest[lang]}</span>
              {'.'}
              {stars.some((star) => read.includes(star.slug)) && ` ${WORDS.ringed[lang]}`}
            </p>
          )}
        </div>
      </div>
      <nav
        className="ed-map-field"
        aria-labelledby="idea-map"
        ref={field}
        data-active={active === null ? undefined : ''}
        style={{ '--rows': stars.length, '--ratio': `${width} / ${height}` }}
      >
        <svg className="ed-map-sky" viewBox={`0 0 ${width} ${height}`} aria-hidden="true" focusable="false">
          {lines.map(([a, b], n) => {
            const dx = stars[b].x - stars[a].x;
            const dy = stars[b].y - stars[a].y;
            const d = Math.hypot(dx, dy) || 1;
            const from = radius(stars[a].links) + CLEAR;
            const to = radius(stars[b].links) + CLEAR;
            return (
              <line
                key={`${a}-${b}`}
                x1={(stars[a].x + (dx / d) * from).toFixed(1)}
                y1={(stars[a].y + (dy / d) * from).toFixed(1)}
                x2={(stars[b].x - (dx / d) * to).toFixed(1)}
                y2={(stars[b].y - (dy / d) * to).toFixed(1)}
                data-lit={active === a || active === b ? '' : undefined}
                style={{ '--n': n }}
              />
            );
          })}
        </svg>
        <svg className="ed-map-thread" viewBox={`0 0 64 ${stars.length * 72}`} aria-hidden="true" focusable="false">
          {lines.map(([a, b]) => {
            const [top, bottom] = [where[a], where[b]].sort((x, y) => x - y);
            const reach = Math.min(40, 7 + (bottom - top) * 8);
            return (
              <path
                key={`${a}-${b}`}
                d={`M44 ${top * 72 + 36}A${reach} ${((bottom - top) * 72) / 2} 0 0 0 44 ${bottom * 72 + 36}`}
                data-lit={active === a || active === b ? '' : undefined}
              />
            );
          })}
        </svg>
        <ul>
          {row.map((i, r) => {
            const star = stars[i];
            const item = items[i];
            const seen = read.includes(star.slug);
            return (
              <li
                key={star.slug}
                data-place={star.place}
                data-lit={lit?.has(i) ? (i === active ? 'self' : 'near') : undefined}
                data-read={seen ? '' : undefined}
                style={{ '--x': star.x, '--y': star.y, '--h': height, '--wide': star.wide, '--star': radius(star.links).toFixed(2), '--n': r }}
              >
                <Link
                  href={`${base}/${star.slug}`}
                  onPointerEnter={(e) => e.pointerType === 'mouse' && setActive(i)}
                  onPointerLeave={() => setActive((now) => (now === i ? held.current : now))}
                  onFocus={(e) => {
                    held.current = i;
                    setActive(i);
                    // Only a focus that is shown (the keyboard's) is answered at the foot.
                    if (e.currentTarget.matches(':focus-visible')) setKeyed(i);
                  }}
                  onBlur={() => {
                    held.current = null;
                    setKeyed(null);
                    setActive((now) => (now === i ? null : now));
                  }}
                  onKeyDown={(e) => walk(e, i)}
                >
                  <i className="ed-map-star" aria-hidden="true" />
                  <span className="ed-map-name">{item.title}</span>
                  <span className="ed-map-theme">{item.theme}</span>
                  <span className="ed-sr">
                    {`${item.lead} ${say(WORDS.joined[lang], {
                      list: format.list(
                        lang,
                        star.near.map((j) => items[j].title),
                      ),
                    })}${seen ? ` ${WORDS.read[lang]}` : ''}`}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      {/* The foot: it stands at the lower edge of the window for as long as its own place is still below it. */}
      <div className="ed-map-foot" aria-hidden="true">
        {keyed !== null && (
          <div>
            <p className="ed-map-asked" key={keyed}>
              <span className="ed-type">{items[keyed].theme}</span>
              {items[keyed].body}
            </p>
            <p className="ed-map-keys">{WORDS.keys[lang]}</p>
          </div>
        )}
      </div>
    </section>
  );
}
