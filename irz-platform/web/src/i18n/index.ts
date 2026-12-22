import { session, useSignal } from '../store';
import { ApiError } from '../api';
import { en } from './en';
import { hu, type Dict } from './hu';

export type { Dict };
const KEPT = 'irz-locale';
export type Locale = 'hu' | 'en';
/** Before signing in: what was chosen last on this device, else the browser's language. */
export const doorLocale = (): Locale => (localStorage.getItem(KEPT) as Locale | null) ?? (navigator.language.startsWith('hu') ? 'hu' : 'en');
export const keepLocale = (l: Locale) => localStorage.setItem(KEPT, l);
export const dict = (l: Locale): Dict => (l === 'en' ? en : hu);

export function useLocale(): Locale { const s = useSignal(session); return s?.user?.prefs.locale ?? doorLocale(); }
export const useT = (): Dict => dict(useLocale());

export const DAY = 86_400_000;
/** Today as the calendar on this device sees it, in days since 1970. */
export const todayDay = () => { const d = new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY); };
export const dayOf = (ms: number) => { const d = new Date(ms); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY); };

export function date(l: Locale, day: number, long = false): string {
  const year = new Date(day * DAY).getUTCFullYear() !== new Date().getFullYear();
  return new Intl.DateTimeFormat(l, { timeZone: 'UTC', month: long ? 'long' : 'short', day: 'numeric', ...(long ? { weekday: 'long' } : {}), ...(year ? { year: 'numeric' } : {}) }).format(day * DAY);
}
export function when(l: Locale, t: Dict, day: number): string {
  const ago = todayDay() - day;
  return ago === 0 ? t.g.today : ago === 1 ? t.g.yesterday : ago > 1 && ago < 7 ? t.n.daysAgo(ago) : date(l, day);
}
export const moment = (l: Locale, t: Dict, ms: number) => `${when(l, t, dayOf(ms))}, ${new Intl.DateTimeFormat(l, { hour: '2-digit', minute: '2-digit' }).format(ms)}`;
export const problem = (t: Dict, e: unknown): string => e instanceof ApiError ? (t.err[e.code] ?? t.err.unknown) : t.err.unknown;
