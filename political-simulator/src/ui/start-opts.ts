/**
 * A kezdőképernyő vázlata (`Draft`) és a belőle készülő indítási beállítás (`NewGame`). Tiszta függvények, kép- és megjelenítésfüggőség nélkül: Node-ból is tesztelhetők (tests/usa-ui-modes.test.ts).
 * Itt dől el az is, mikor kínálható az Egyesült Államok részletes modellje (`usOffer`), és be van-e kapcsolva (`usOn`).
 */
import type { IssueId, Mode } from '../world/types.ts';
import type { NewGame } from '../game/newgame.ts';
import { SCENARIOS } from '../institutions/modules/hungary.ts';
import { HIST_SCENARIOS } from '../institutions/modules/hu-history.ts';
import { supported } from '../usa/index.ts';
import { startDays } from '../usa/start.ts';
import { fmtDate, parseDay } from '../core/calendar.ts';

export interface Draft { mode: Mode; country: string; scenario: string; seed: string; name: string; sex: 0 | 1; age: number; look: number; focus: 'orator' | 'organiser' | 'expert' | 'diplomat'; issue: IssueId; own: boolean; party: string; pname: string; pshort: string; color: string; urban: number; pledges: { policy: string; target: number }[]; events: number; drift: number; eco: { growth: number; infl: number; unemp: number; debt: number } | null; q: string; /** helyi pálya: település, hovatartozás, kereső */ local: boolean; town: number; bloc: string; tq: string;
  /** a részletes amerikai modell kapcsolója: a játékos választása külön a játszott USA-ra (`own`) és a háttérre (`bg`); hiányzó mező: még nem választott, az alapérték érvényes */ us: { own?: boolean; bg?: boolean } }

/** A vázlat kezdőnapja: Magyarországnál a kiválasztott kezdőpont napja, más országnál 2027. január 1. (ugyanaz a szabály, mint a game/newgame.ts-ben). */
export function startDayOf(d: Pick<Draft, 'country' | 'scenario'>): number { const sc = d.country === 'HUN' ? [...SCENARIOS, ...HIST_SCENARIOS].find((s) => s.id === d.scenario) ?? SCENARIOS[0] : null; return parseDay(sc ? sc.start : '2027-01-01'); }

export const US_LATER = 'A részletes modell karrier- és homokozó-felülete a következő körben készül el; addig megfigyelőként érhető el.';
/** Kapcsolható-e a részletes amerikai modell; ha nem, `why` a játékosnak szóló ok. Játszott országként egyelőre csak megfigyelőként. */
export function usOffer(d: Pick<Draft, 'mode' | 'country' | 'scenario'>): { ok: boolean; why: string } {
  const day = startDayOf(d); if (!supported(day)) return { ok: false, why: `A részletes modell dokumentált kezdőállapota csak erre a napra készült el: ${startDays().map((s) => s.label).join(', ').replace(/\.$/, '')}. A kiválasztott kezdőpont napja ${fmtDate(day)}, ezért itt nem kapcsolható be.` };
  return d.country === 'USA' && d.mode !== 'observer' ? { ok: false, why: US_LATER } : { ok: true, why: '' };
}
/** Be van-e kapcsolva: a játékos választása, ennek hiányában a játszott Egyesült Államoknál igen, másnál nem. */
export const usOn = (d: Pick<Draft, 'mode' | 'country' | 'scenario' | 'us'>): boolean => usOffer(d).ok && (d.country === 'USA' ? d.us.own ?? true : d.us.bg ?? false);
/** A kapcsoló új állása a vázlatba. */
export const usPick = (d: Pick<Draft, 'country' | 'us'>, on: boolean): Pick<Draft, 'us'> => ({ us: d.country === 'USA' ? { ...d.us, own: on } : { ...d.us, bg: on } });

/** A vázlatból az indítási beállítás. Amerikai játszmában (`us`, a játszott ország az USA) sem karakter, sem párt nem kerül bele: a játékos ott a részletes modell parancsával lép be. */
export function toNewGame(d: Draft): NewGame {
  const us = usOn(d), none = d.mode === 'observer' || (us && d.country === 'USA');
  return { seed: d.seed, mode: d.mode, country: d.country, scenario: d.scenario, events: d.events, sandbox: d.mode === 'sandbox' ? { eco: d.eco ?? undefined, events: d.events, drift: d.drift } : undefined, character: none ? undefined : { name: d.name, sex: d.sex, age: d.age, focus: d.focus, issue: d.issue, look: d.look }, local: !none && d.local && d.country === 'HUN' && d.town >= 0 ? { town: d.town, bloc: d.bloc } : undefined, party: none ? undefined : d.own ? { name: d.pname || 'Új Lendület', short: d.pshort || (d.pname ? d.pname.slice(0, 12) : 'Lendület'), color: d.color, issue: d.issue, pledges: d.pledges, urban: d.urban } : { id: d.party }, ...(us ? { us: true } : {}) };
}
