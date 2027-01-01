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
    let n = async () => {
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
        let a = await t.json();
        if (!n.signal.aborted) {
          r({
            path: e,
            data: a,
          });
        }
      } catch {
        if (!n.signal.aborted) {
          r({
            path: e,
            data: null,
          });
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
      s.current();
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
