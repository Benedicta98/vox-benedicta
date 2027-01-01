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
import { FICTIONS, castOf, ficOf } from '../usa/fiction-data.ts';
import { hostAt, hostBad } from '../usa/fiction-open.ts';
import { countyCols, stInfo } from '../usa/data.ts';
import { countyName } from '../usa/view.ts';
import { fmtDate, parseDay } from '../core/calendar.ts';

export interface Draft { mode: Mode; country: string; scenario: string; seed: string; name: string; sex: 0 | 1; age: number; look: number; focus: 'orator' | 'organiser' | 'expert' | 'diplomat'; issue: IssueId; own: boolean; party: string; pname: string; pshort: string; color: string; urban: number; pledges: { policy: string; target: number }[]; events: number; drift: number; eco: { growth: number; infl: number; unemp: number; debt: number } | null; q: string; /** helyi pálya: település, hovatartozás, kereső */ local: boolean; town: number; bloc: string; tq: string;
  /** a részletes amerikai modell kapcsolója: a játékos választása külön a játszott USA-ra (`own`) és a háttérre (`bg`); hiányzó mező: még nem választott, az alapérték érvényes */ us: { own?: boolean; bg?: boolean };
  /** a fiktív város moduljának választása: be van-e kapcsolva, melyik szereposztás, melyik befogadó megye; hiányzó mező: kikapcsolva */ fic?: FicDraft }

/** A vázlat kezdőnapja: Magyarországnál a kiválasztott kezdőpont napja, más országnál 2027. január 1. (ugyanaz a szabály, mint a game/newgame.ts-ben). */
export function startDayOf(d: Pick<Draft, 'country' | 'scenario'>): number { const sc = d.country === 'HUN' ? [...SCENARIOS, ...HIST_SCENARIOS].find((s) => s.id === d.scenario) ?? SCENARIOS[0] : null; return parseDay(sc ? sc.start : '2027-01-01'); }

export const US_ALT = 'A részletes modell mindig a 2027. január 1-jei dokumentált állapotból indul, ezért alternatív történelmi kiindulópontja nincs. Az Egyesült Államok részletes modellje valóságalapú, homokozó és megfigyelő módban választható.';
export const US_ENTRY = 'A szereplődet az Egyesült Államok képernyőjének „Saját pálya” fülén hozod létre, ezért itt a karakter és a párt lépése elmarad.';
/** Kapcsolható-e a részletes amerikai modell; ha nem, `why` a játékosnak szóló ok. Játszott országként alternatív történelemben nem, mert csak egyetlen dokumentált kezdőállapota van. */
export function usOffer(d: Pick<Draft, 'mode' | 'country' | 'scenario'>): { ok: boolean; why: string } {
  const day = startDayOf(d); if (!supported(day)) return { ok: false, why: `A részletes modell dokumentált kezdőállapota csak erre a napra készült el: ${startDays().map((s) => s.label).join(', ').replace(/\.$/, '')}. A kiválasztott kezdőpont napja ${fmtDate(day)}, ezért itt nem kapcsolható be.` };
  return d.country === 'USA' && d.mode === 'alt' ? { ok: false, why: US_ALT } : { ok: true, why: '' };
}
/** Be van-e kapcsolva: a játékos választása, ennek hiányában a játszott Egyesült Államoknál igen, másnál nem. */
export const usOn = (d: Pick<Draft, 'mode' | 'country' | 'scenario' | 'us'>): boolean => usOffer(d).ok && (d.country === 'USA' ? d.us.own ?? true : d.us.bg ?? false);
/** Játszott Egyesült Államok a részletes modellel: a játékos a modell saját képernyőjén lép be, a kezdőképernyő karakter- és pártlépése elmarad. */
export const usOwn = (d: Pick<Draft, 'mode' | 'country' | 'scenario' | 'us'>): boolean => d.country === 'USA' && usOn(d);
/** A kapcsoló új állása a vázlatba. */
export const usPick = (d: Pick<Draft, 'country' | 'us'>, on: boolean): Pick<Draft, 'us'> => ({ us: d.country === 'USA' ? { ...d.us, own: on } : { ...d.us, bg: on } });

/** A vázlatból az indítási beállítás. Amerikai játszmában (`us`, a játszott ország az USA) sem karakter, sem párt nem kerül bele: a játékos ott a részletes modell parancsával lép be. */
export function toNewGame(d: Draft): NewGame {
  const us = usOn(d), none = d.mode === 'observer' || usOwn(d);
  return { seed: d.seed, mode: d.mode, country: d.country, scenario: d.scenario, events: d.events, sandbox: d.mode === 'sandbox' ? { eco: d.eco ?? undefined, events: d.events, drift: d.drift } : undefined, character: none ? undefined : { name: d.name, sex: d.sex, age: d.age, focus: d.focus, issue: d.issue, look: d.look }, local: !none && d.local && d.country === 'HUN' && d.town >= 0 ? { town: d.town, bloc: d.bloc } : undefined, party: none ? undefined : d.own ? { name: d.pname || 'Új Lendület', short: d.pshort || (d.pname ? d.pname.slice(0, 12) : 'Lendület'), color: d.color, issue: d.issue, pledges: d.pledges, urban: d.urban } : { id: d.party }, ...(us ? { us: true } : {}), ...ficGame(d) };
}

// ---------------------------------------------------------------- fiktív város (választható modul)
/** A modul kapcsolója a vázlatban. A választott szereposztás és megye kikapcsoláskor is megmarad. */
export interface FicDraft { on?: boolean; id?: string; host?: string }
type FicIn = Pick<Draft, 'mode' | 'country' | 'scenario' | 'us' | 'fic'>;
export const FIC_NEEDS = 'A fiktív város az Egyesült Államok részletes modelljében él, ezért csak azzal együtt kapcsolható be.';
/** A választható szereposztások. */
export const FIC_IDS: readonly string[] = Object.keys(FICTIONS);
/** Kapcsolható-e a modul: bármely játszott országnál, ha a részletes amerikai modell be van kapcsolva; ha nem, `why` a játékosnak szóló ok. */
export const ficOffer = (d: FicIn): { ok: boolean; why: string } => (usOn(d) ? { ok: true, why: '' } : { ok: false, why: FIC_NEEDS });
/** Be van-e kapcsolva; alapból ki. */
export const ficOn = (d: FicIn): boolean => d.fic?.on === true && ficOffer(d).ok;
/** A kapcsoló, a szereposztás vagy a megye új állása a vázlatba; új szereposztásnál a megye az ahhoz tartozó alapértékre áll. */
export const ficPick = (d: Pick<Draft, 'fic'>, x: FicDraft): Pick<Draft, 'fic'> => ({ fic: { ...d.fic, ...(x.id !== undefined && x.id !== ficId(d) ? { host: undefined } : {}), ...x } });
/** A választott szereposztás; ismeretlen vagy hiányzó azonosítónál az első. */
export const ficId = (d: Pick<Draft, 'fic'>): string => (d.fic?.id !== undefined && FIC_IDS.includes(d.fic.id) ? d.fic.id : FIC_IDS[0]);
/** Egy szereposztás befogadó megyéi; az első az alapérték. `bad`: miért nem választható (ugyanaz a népességi szabály, amelyet az indulás ellenőriz). */
const HOSTS = new Map<string, { h: string; hu: string; bad: string | null }[]>();
export function ficHosts(id: string): { h: string; hu: string; bad: string | null }[] {
  let l = HOSTS.get(id); if (!l) { const C = castOf(id), K = countyCols(); HOSTS.set(id, (l = C.town.hosts.map((h) => { const at = hostAt(h); return { h, hu: `${countyName(at.host)}, ${stInfo(K.st[at.host]).hu}`, bad: hostBad(at.pop, C.town.pop) }; }))); } return l;
}
/** A választott megye, ha a szereposztáshoz tartozik és választható; különben az alapérték. */
export function ficHost(d: Pick<Draft, 'fic'>): string { const L = ficHosts(ficId(d)).filter((x) => x.bad === null); return (L.find((x) => x.h === d.fic?.host) ?? L[0]).h; }
/** Az indítási beállítás modulra vonatkozó része: kikapcsolva üres, így a mező sem kerül bele. */
const ficGame = (d: FicIn): Pick<NewGame, 'fic'> => (ficOn(d) ? { fic: { id: ficId(d), host: ficHost(d) } } : {});
/** A szereposztás felirata a választógombon. */
export const ficHu = (id: string): string => ficOf(id).hu;
