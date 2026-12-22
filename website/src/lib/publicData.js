'use client';
import { useEffect, useState } from 'react';

function usePublicData(e) {
  let [t, r] = useState(null);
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
      t?.abort();
      window.removeEventListener('focus', a);
      window.removeEventListener('pageshow', a);
      document.removeEventListener('visibilitychange', a);
    };
  }, [e]);
  if (t && t.path === e) {
    return t.data;
  } else {
    return undefined;
  }
}
function usePhotos(e) {
  return usePublicData('/api/media/photos?placement=' + e);
}
function useRepertoire() {
  return usePublicData('/api/repertoire');
}

export { useRepertoire };
export { usePublicData };
export { usePhotos };
