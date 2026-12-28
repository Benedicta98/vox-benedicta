/** A kitűzött választások napja. Ugyanazokból a szabályokból számol, amelyek szerint a játék a választásokat megtartja (game/tick.ts), ezért a naptár és a szimuláció nem térhet el egymástól. */
import type { World } from '../world/types.ts';
import { ymd } from '../core/calendar.ts';
import { sundayIn } from './election.ts';
import { localElectionDay } from '../local/rules.ts';
import { headVoteDay } from '../institutions/rules.ts';

export interface Upcoming { kind: 'parliament' | 'ep' | 'local' | 'president' | 'upper'; day: number; /** az államfőt ki választja */ by?: 'people' | 'parliament'; /** elnöki rendszerben az általános választás az elnökről is dönt */ withHead?: boolean }

/** A következő választások időrendben. Az előrehozott választás a parlamenti dátumot a játék közben módosíthatja. */
export function upcoming(w: World): Upcoming[] {
  const n = w.nation, c = w.countries[n.id], spec = c.inst, out: Upcoming[] = []; if (!spec.lower.elected || n.electoral.kind === 'none') return out;
  const y0 = ymd(w.day).y, pres = spec.system === 'presidential';
  out.push({ kind: 'parliament', day: c.nextElection, ...(pres && n.president.until - c.nextElection < 270 ? { withHead: true } : {}) });
  if (n.id === 'HUN' || c.orgs.includes('EU')) for (let y = y0; y < y0 + 6; y++) { const d = sundayIn(y, 6, 2); if (y % 5 === 4 && d > w.day && d !== c.nextElection) { out.push({ kind: 'ep', day: d }); break; } }
  if (n.id === 'HUN') { for (let y = y0; y < y0 + 6; y++) { const d = localElectionDay(y); if (d !== null && d > w.day && d !== c.nextElection) { out.push({ kind: 'local', day: d }); break; } } }
  else if (!spec.rules) for (let y = y0; y < y0 + 5; y++) { const d = Math.floor(Date.UTC(y, 8, 20) / 864e5); if ((y + n.id.charCodeAt(0)) % 4 === 0 && d > w.day) { out.push({ kind: 'local', day: d }); break; } }
  // országmodul: az államfőválasztás a megbízatás vége előtt, a szabály szerinti napon van (második forduló, ha kell); a saját naptárú felsőházi választás külön sor
  const R = spec.rules, e = c.headElect;
  if (R && n.id !== 'HUN') { if (!pres && R.head.by !== 'hereditary' && n.president.until < w.day + 20000 && !(e && e.told)) out.push({ kind: 'president', day: e ? Math.max(e.day2, w.day + 1) : headVoteDay(R, n.president.until, w.day + 1), by: spec.head.by === 'parliament' ? 'parliament' : 'people' }); if (c.upper?.next && c.upper.next > w.day) out.push({ kind: 'upper', day: c.upper.next }); }
  else if (!pres && (spec.head.by === 'people' || spec.head.by === 'parliament') && n.president.until < w.day + 20000) out.push({ kind: 'president', day: Math.max(n.president.until, w.day + 1), by: spec.head.by });
  return out.sort((a, b) => a.day - b.day);
}
