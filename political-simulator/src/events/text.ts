/** Kontextusfüggő szövegalkotás: változatválasztás ismétléskerüléssel, helyhatározók, előzményre hivatkozás. */
import type { Actor, IssueId, Nation, News, Region, World } from '../world/types.ts';
import { Rng, hashString } from '../core/rng.ts';
import { rag, the, cap } from '../i18n/hungarian.ts';
import { fmtDate, ymd } from '../core/calendar.ts';
import { ISSUES } from '../gov/policies.ts';

/** A nemrég használt fordulatok elkerülése: a legrégebben (vagy soha nem) látott változat nyer. */
export function say(n: Nation, r: Rng, variants: string[]): string {
  let best = variants[0], score = -Infinity;
  for (const v of variants) {
    const k = hashString(v.slice(0, 48).replace(/\d+/g, '#')), at = n.used.lastIndexOf(k);
    const s = (at < 0 ? 1e6 : n.used.length - at) + r.f() * 40;
    if (s > score) { score = s; best = v; }
  }
  n.used.push(hashString(best.slice(0, 48).replace(/\d+/g, '#')));
  return best;
}
export const region = (n: Nation, id: string | undefined): Region => n.regions.find((x) => x.id === id) ?? n.regions[0];
export const at = (r: Region): string => (r.name === 'Budapest' ? 'Budapesten' : /vármegye$/.test(r.name) ? r.name.slice(0, -1) + 'ében' : r.name + ' térségében');
export const from = (r: Region): string => (r.name === 'Budapest' ? 'budapesti' : /vármegye$/.test(r.name) ? r.name.replace(/ vármegye$/, '').replace(/^(.)/, (c) => c.toLowerCase()).split('-').map((x) => x.toLowerCase()).join('-') + (/[iy]$/.test(r.name.replace(/ vármegye$/, '')) ? '' : 'i') + ' vármegyei' : r.name + ' térségi');
export const who = (a: Actor | undefined): string => a?.name ?? 'a felelős vezető';
export const titled = (a: Actor | undefined): string => (a ? `${a.name} ${a.role}` : 'a kormány');

/** Egy témához kapcsolódó korábbi fontos esemény a világ történetéből. */
export function precedent(w: World, issue: IssueId | undefined, topic?: string, maxAge = 900): News | null {
  let best: News | null = null, bs = 0;
  for (let i = w.nation.news.length - 1; i >= 0; i--) {
    const x = w.nation.news[i], age = w.day - x.day; if (age > maxAge) break;
    if (age < 3 || (topic && x.topic !== topic) || (issue && x.data?.issue !== issue)) continue;
    const s = x.w * (1 - age / (maxAge * 1.3)); if (s > bs && x.w >= 0.45) { bs = s; best = x; }
  }
  return best;
}
export function backRef(w: World, r: Rng, issue: IssueId | undefined, topic?: string): { text: string; id?: string } {
  const p = precedent(w, issue, topic); if (!p) return { text: '' };
  const d = w.day - p.day, when = d < 45 ? 'néhány hete' : d < 330 ? `${ymd(p.day).y === ymd(w.day).y ? 'idén' : 'tavaly'} ${rag(monthName(p.day), 'ban')}` : fmtDate(p.day);
  const t = p.title.replace(/[.!?]$/, '');
  return { id: p.id, text: say(w.nation, r, [`Előzmény: „${t}” (${when}).`, `Az ügy nem előzmény nélküli: ${when} már ez volt a hír: „${t}”.`, `Sokan felidézik: „${t}” – ${when}.`]) };
}
const monthName = (d: number): string => ['január', 'február', 'március', 'április', 'május', 'június', 'július', 'augusztus', 'szeptember', 'október', 'november', 'december'][ymd(d).m - 1];
export const issueName = (i: IssueId): string => ISSUES[i];
export { rag, the, cap };
