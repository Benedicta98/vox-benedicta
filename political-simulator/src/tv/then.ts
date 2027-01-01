/**
 * Egy múltbeli nap állapota a műsoroknak: ki kormányzott, ki vezetett egy pártot, mennyi ideje. Csak azt adja vissza, amit az állapot
 * tárol (krónika, lezárt kormányok, hivatalban lévő kormány); ami nincs meg, ott `null` áll, és a műsor az állítást elhagyja.
 */
import { actor } from '../game/context.ts';
import { num } from '../i18n/hungarian.ts';
import type { Actor, Party, PartyId, World } from '../world/types.ts';
import { govList, type GovYear, pmNames } from '../world/chronicle.ts';

/** Ennél régebbi választás adásában a mai adatok (gazdaság, fő ügyek, népesség) már nem az akkori állapotot írják le. */
export const STALE = 31;
export interface GovThen { no: number; /** a kabinet eddigi kormányfői a megadott napig, időrendben */ pms: string[]; /** a kezdőnapon már hivatalban volt, a kezdete nincs betöltve: a `since` a kezdőnap, a `days` a legkisebb lehetséges idő */ seed?: true; since: number; /** ennyi napja volt hivatalban a megadott napon */ days: number; /** rövid pártnevek */ parties: string[]; ids: PartyId[] }

/** A kormányfők neve egymás után, kimondva: „Magyar Péter, majd Nemesi Ernő”. Írásban, táblán: pmLabel. */
export const pmSpoken = (l: string[]): string => l.join(', majd ');
/** A kabinet kormányfői időrendben, a hivatalba lépésük napjával. Ha a krónikából kiolvasott sor nem a tárolt kormányfővel végződik (krónika nélküli régi mentés), csak a tárolt név biztos. */
export const holdersOf = (g: GovYear): { name: string; since: number }[] => (g.pms.at(-1)?.name === g.pm ? g.pms.filter((x) => x.name) : g.pm ? [{ name: g.pm, since: g.since }] : []);
/** A kabinet megnevezése a táblákon: minden kormányfője, a hivatalba lépés sorrendjében. */
export const pmLabel = (g: GovYear): string => pmNames({ pms: holdersOf(g) });

/** A megadott napon hivatalban lévő kormány; a napon megalakuló új kormány még nem számít. `null`: nincs ilyen kormány az állapotban. */
export function govAt(w: World, day: number): GovThen | null {
  const g = govList(w).filter((x) => x.since < day && (x.until === null || x.until >= day)).at(-1); if (!g) return null;
  const n = w.nation, cur = n.government, pms = holdersOf(g).filter((x) => x.since < day).map((x) => x.name); if (!pms.length) return null;
  const parties = g.parties.map((p) => p.short), ids = g.until === null && cur ? cur.parties : parties.map((s) => n.parties.find((p) => p.short === s)?.id).filter((x): x is PartyId => !!x);
  return { no: g.no, pms, ...(g.seed ? { seed: true as const } : {}), since: g.since, days: day - g.since, parties, ids };
}
/**
 * A párt elnöke a megadott napon: a mai elnöktől visszafelé, a krónika elnökváltásain át. `undefined`, ha az állapot nem őrzi, vagy a személy adatlapja már törlődött.
 * Csak a személyt megnevező bejegyzés elnökváltás: a párt irányváltása ugyanilyen fajtájú (`leader`), de nincs szereplője.
 */
export function leaderAt(w: World, p: Party, day: number): Actor | undefined {
  const n = w.nation; if (!n.chron?.length && w.day - day > STALE) return undefined; // krónika nélküli régi mentés: csak a mai elnök ismert
  const E = (n.chron ?? []).filter((c) => c.party === p.id && c.actors?.length && (c.kind === 'leader' || c.kind === 'founded' || c.kind === 'split')), next = E.find((c) => c.day > day);
  if (!next) return actor(n, p.leader); // a megadott nap óta nem volt váltás
  return next.kind === 'leader' ? actor(n, next.actors![1] ?? E.filter((c) => c.day <= day).at(-1)?.actors![0]) : undefined; // a későbbi alapítás előtt a párt még nem létezett
}
/** Időtartam a mondat két alakjában: „3,9 évet töltött hivatalban” és „3,9 éve van hivatalban”. Egy év alatt hónapban, egy hónap alatt napban. `least`: a kezdete nincs betöltve, a szám csak alsó határ. */
export function spanOf(days: number, least = false): { took: string; ago: string } {
  const d = Math.max(0, Math.round(days)), m = Math.round(d / 30.4375), y = num(d / 365.25, 1).replace(/,0$/, ''), [k, t, a] = d >= 350 ? [y, 'évet', 'éve'] : m >= 1 ? [String(m), 'hónapot', 'hónapja'] : [String(d), 'napot', 'napja'], min = least ? 'legalább ' : '';
  return { took: `${min}${k} ${t}`, ago: `${min}${k} ${a}` };
}
