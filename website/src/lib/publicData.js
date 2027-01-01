'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * What an address of the public API answers, and a way to ask it again: [answer, again].
 * The answer is undefined while it is on its way and null when it did not come.
 */
function usePublicAnswer(e) {
  let [t, r] = useState(null);
  let s = useRef(null);
  useEffect(() => {
    if (!e) {
      return;
    }
    let t = null;
    let said = null;
    let n = async (anew) => {
      if (anew === true) said = null;
      t?.abort();
      let n = new AbortController();
      t = n;
      try {
        let t = await fetch(e, {
          cache: 'no-store',
          signal: n.signal,
        });
        if (!t.ok) {
          throw Error('Public data unavailable');
        }
        let a = await t.text();
        // The same answer again (asked anew when the tab comes back) changes nothing on the page.
        if (!n.signal.aborted && a !== said) {
          said = a;
          r({
            path: e,
            data: JSON.parse(a),
          });
        }
      } catch {
        // An answer already on the page is worth more than a refresh that failed: it stays.
        if (!n.signal.aborted) {
          r((before) => (before && before.path === e && before.data ? before : { path: e, data: null }));
        }
      }
    };
    s.current = n;
    n();
    let a = () => {
      if (!document.hidden) {
        n();
      }
    };
    window.addEventListener('focus', a);
    window.addEventListener('pageshow', a);
    document.addEventListener('visibilitychange', a);
    return () => {
      s.current = null;
      t?.abort();
      window.removeEventListener('focus', a);
      window.removeEventListener('pageshow', a);
      document.removeEventListener('visibilitychange', a);
    };
  }, [e]);
  let again = useCallback(() => {
    if (s.current) {
      r(null);
      s.current(true);
    }
  }, []);
  return [t && t.path === e ? t.data : undefined, again];
}
function usePublicData(e) {
  return usePublicAnswer(e)[0];
}
function usePhotos(e) {
  return usePublicData('/api/media/photos?placement=' + e);
}
function useRepertoire() {
  return usePublicData('/api/repertoire');
}
/** The repertoire with a way to ask for it again: [answer, again]. */
function useRepertoireAnswer() {
  return usePublicAnswer('/api/repertoire');
}

export { useRepertoire };
export { useRepertoireAnswer };
export { usePublicData };
export { usePublicAnswer };
export { usePhotos };
