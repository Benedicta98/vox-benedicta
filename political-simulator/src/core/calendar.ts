/** Naptár egész napsorszámmal (1970-01-01 = 0), időzónák nélkül. */
export interface Ymd { y: number; m: number; d: number }

export function dayOf(y: number, m: number, d: number): number {
  const a = y - (m <= 2 ? 1 : 0), era = Math.floor(a / 400), yoe = a - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  return era * 146097 + yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy - 719468;
}
export function ymd(day: number): Ymd {
  const z = day + 719468, era = Math.floor(z / 146097), doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100)), mp = Math.floor((5 * doy + 2) / 153);
  const m = mp + (mp < 10 ? 3 : -9);
  return { y: yoe + era * 400 + (m <= 2 ? 1 : 0), m, d: doy - Math.floor((153 * mp + 2) / 5) + 1 };
}
/** 0 = vasárnap */
export const weekday = (day: number): number => (((day + 4) % 7) + 7) % 7;
export const parseDay = (s: string): number => { const [y, m, d] = s.split('-').map(Number); return dayOf(y, m, d); };
export const iso = (day: number): string => { const t = ymd(day); return `${t.y}-${String(t.m).padStart(2, '0')}-${String(t.d).padStart(2, '0')}`; };
export const HU_MONTHS = ['január', 'február', 'március', 'április', 'május', 'június', 'július', 'augusztus', 'szeptember', 'október', 'november', 'december'];
export const EN_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const HU_DAYS = ['vasárnap', 'hétfő', 'kedd', 'szerda', 'csütörtök', 'péntek', 'szombat'];
export const EN_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export function fmtDate(day: number, lang = 'hu', short = false): string {
  const t = ymd(day);
  if (lang === 'en') return `${t.d} ${short ? EN_MONTHS[t.m - 1].slice(0, 3) : EN_MONTHS[t.m - 1]} ${t.y}`;
  return short ? `${t.y}. ${String(t.m).padStart(2, '0')}. ${String(t.d).padStart(2, '0')}.` : `${t.y}. ${HU_MONTHS[t.m - 1]} ${t.d}.`;
}
/** Az év egy adott hónapjának n-edik vasárnapja. */
export function nthSunday(y: number, m: number, n: number): number {
  const first = dayOf(y, m, 1);
  return first + ((7 - weekday(first)) % 7) + (n - 1) * 7;
}
