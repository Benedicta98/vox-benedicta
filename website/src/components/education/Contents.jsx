'use client';
import { useEffect, useState } from 'react';

/**
 * The contents of a long page. It knows which part is being read: the one that lies across a line a third of
 * the way down the window. The browser tells when that changes; nothing is measured while scrolling.
 */
export default function Contents({ label, items }) {
  const [at, setAt] = useState(null);
  useEffect(() => {
    if (!('IntersectionObserver' in window)) return;
    const seen = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setAt(e.target.id);
      },
      { rootMargin: '-33% 0px -66% 0px' },
    );
    for (const { id } of items) {
      const part = document.getElementById(id);
      if (part) seen.observe(part);
    }
    return () => seen.disconnect();
  }, [items]);
  return (
    <nav className="edu-toc" aria-label={label}>
      <p className="ed-type">{label}</p>
      <ol>
        {items.map((s, i) => (
          <li key={s.id}>
            <a href={`#${s.id}`} aria-current={s.id === at ? 'location' : undefined}>
              <span className="menu-number" aria-hidden="true">
                {String(i + 1).padStart(2, '0')}
              </span>
              {s.title}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
