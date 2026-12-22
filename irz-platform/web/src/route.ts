import { type AnchorHTMLAttributes, createElement, type MouseEvent } from 'react';
import { Signal, useSignal } from './store';

/** Where the app lives on its host: '' at the root, '/irz' as part of the website. Paths inside the app never contain it. */
export const ROOT = import.meta.env.BASE_URL.replace(/\/$/, '');
/** The website this app belongs to; empty when it runs on its own. */
export const SITE = import.meta.env.VITE_SITE ?? '';

export interface Place { path: string[]; query: URLSearchParams; full: string }
const inApp = () => location.pathname.slice(ROOT.length) || '/';
const here = (): Place => ({ path: inApp().split('/').filter(Boolean).map(decodeURIComponent), query: new URLSearchParams(location.search), full: inApp() + location.search });
const place = new Signal<Place>(here());
window.addEventListener('popstate', () => place.set(here()));

export const usePlace = () => useSignal(place);
export function go(to: string, replace = false) {
  if (to === place.value.full) return;
  history[replace ? 'replaceState' : 'pushState']({ inside: true }, '', ROOT + to);
  place.set(here());
  if (!replace) window.scrollTo(0, 0);
}
/** Back within the app; to [otherwise] when the page was opened directly. */
export const back = (otherwise: string) => { if (history.state?.inside) history.back(); else go(otherwise, true); };

export function A({ href, onClick, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return createElement('a', { ...rest, href: ROOT + href, onClick: (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    go(href);
  } });
}
