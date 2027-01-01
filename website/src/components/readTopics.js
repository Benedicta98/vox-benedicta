'use client';
import { useEffect, useSyncExternalStore } from 'react';

/**
 * Which topics of the journal the visitor has opened. Kept on this device only (localStorage), never sent anywhere,
 * and the visitor can wipe it from the journal. The journal, the map of ideas and the topic pages read it to show
 * how far somebody has come.
 */
const KEY = 'kb-read-topics';
const NONE = [];
const listeners = new Set();
let known = null;

function load() {
  if (known) return known;
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) || '[]');
    known = Array.isArray(kept) ? kept.filter((slug) => typeof slug === 'string').slice(0, 200) : [];
  } catch {
    known = [];
  }
  return known;
}
function keep(next) {
  known = next;
  try {
    if (next.length) localStorage.setItem(KEY, JSON.stringify(next));
    else localStorage.removeItem(KEY);
  } catch {
    // Without storage it is remembered for this visit only.
  }
  listeners.forEach((f) => f());
}
const watch = (f) => {
  listeners.add(f);
  return () => listeners.delete(f);
};

/** The slugs opened so far. Empty while the page is built, so that everybody gets the same page first. */
export const useReadTopics = () => useSyncExternalStore(watch, load, () => NONE);
export const forgetReadTopics = () => keep([]);

/** Put on a topic's page: whoever stays on it for a moment has opened it. */
export function ReadMark({ slug }) {
  useEffect(() => {
    const timer = setTimeout(() => {
      const read = load();
      if (!read.includes(slug)) keep([...read, slug]);
    }, 1200);
    return () => clearTimeout(timer);
  }, [slug]);
  return null;
}
