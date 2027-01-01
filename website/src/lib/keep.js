'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * What a visitor has chosen on a page and should find again: after a reload, from a link, and above all in the
 * other language (the language switch carries the whole address over, and the same tab keeps its drafts).
 * Both begin with `start`, as the page was built, and take up the kept value right after it appears.
 */

/**
 * State that lives in the address, as ?key=value: which recording is open, what is searched for, which filter is on.
 * Back and Forward are followed. With { steps: true } opening something (a photograph, a recording) is a step of its
 * own in the browser's history, so that Back closes it instead of leaving the page.
 */
export function useAddress(key, start = '', { steps = false } = {}) {
  const [value, set] = useState(start);
  const stepped = useRef(false);
  useEffect(() => {
    const read = () => {
      const kept = new URLSearchParams(location.search).get(key);
      if (kept === null) stepped.current = false;
      set(kept ?? start);
    };
    if (new URLSearchParams(location.search).get(key) !== null) read();
    addEventListener('popstate', read);
    return () => removeEventListener('popstate', read);
  }, [key, start]);
  const change = useCallback(
    (next) => {
      set(next);
      const q = new URLSearchParams(location.search);
      const opens = steps && q.get(key) === null && next && next !== start;
      const closes = steps && stepped.current && (!next || next === start);
      if (next && next !== start) q.set(key, next);
      else q.delete(key);
      const rest = q.toString();
      const address = location.pathname + (rest ? `?${rest}` : '') + location.hash;
      // A browser may refuse when the address is rewritten very often (a search field typed into quickly): the
      // state itself is already set, only the address lags behind until the next change.
      try {
        if (closes) {
          stepped.current = false;
          history.back();
        } else if (opens) {
          history.pushState(history.state, '', address);
          stepped.current = true;
        } else history.replaceState(history.state, '', address);
      } catch {}
    },
    [key, start, steps],
  );
  return [value, change];
}

/** State that stays in this tab until it is closed: a half-written message, the place in a demo. Never sent anywhere. */
export function useDraft(name, start) {
  const [value, set] = useState(start);
  useEffect(() => {
    try {
      const kept = sessionStorage.getItem(`draft:${name}`);
      if (kept !== null) set(JSON.parse(kept));
    } catch {}
  }, [name]);
  const change = useCallback(
    (next) => {
      set(next);
      try {
        if (next === null || next === undefined) sessionStorage.removeItem(`draft:${name}`);
        else sessionStorage.setItem(`draft:${name}`, JSON.stringify(next));
      } catch {}
    },
    [name],
  );
  return [value, change];
}
