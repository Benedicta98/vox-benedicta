/**
 * A fiktív város képernyőinek számoló része megjelenítés és képfájl nélkül (Node-ból is tesztelhető): próbaparancsok a világ másolatán, a begépelt név előzetes vizsgálata, születési nap az életkorból, a félévi ablak következő napja.
 * A lehetőségek feltételeit itt sem írjuk le újra: amit a játékos nem tehet meg, annak okát mindig a parancs elutasító szövege adja. A világot egyik függvény sem módosítja.
 */
import type { World } from '../world/types.ts';
import { dayOf, ymd } from '../core/calendar.ts';
import { resetQueue } from '../usa/hooks.ts';
import { usPlay } from '../usa/util.ts';
import { fictionExec, myWindow, type FicCommand } from '../usa/fiction-cmd.ts';
import { ENTRY_COST, castNames, typedName } from '../usa/fiction-data.ts';
import { archive, residents } from '../usa/fiction-view.ts';

// ---------------------------------------------------------------- láthatóság
/** Fut-e a világban a fiktív város modulja. */
export const ficIn = (w: World): boolean => !!w.us?.x?.fiction?.base.length;
/** Egy lakó országos személye és egy országos személy lakója, a két lap közötti ugráshoz; 18 év alatti lakónak soha nincs ilyen. A megjelenítő réteg a motor személyazonosítóját szándékosan nem adja ki. */
export const pidOf = (w: World, i: string): string | undefined => w.us?.x?.fiction?.r[i]?.pid;
export const ridOf = (w: World, pid: string): string | undefined => { const R = w.us?.x?.fiction?.r ?? {}; return Object.keys(R).find((i) => R[i].pid === pid); };
/** Választható-e saját lakó: a játszott ország az Egyesült Államok, és a játékos nem megfigyelő (ugyanez a két feltétel, amelyet a parancs végrehajtása kér). */
export const ficPlay = (w: World): boolean => ficIn(w) && usPlay(w) && w.mode !== 'observer';
/** Átírható-e a település. */
export const ficBox = (w: World): boolean => ficIn(w) && w.mode === 'sandbox';
/** Folyamatban lévő országos karrier. A motorban egyszerre egy személy lehet a játékosé: saját lakó választása elvenné a jelölést az országos szereplőtől, ezért a felület ilyenkor nem kínálja fel. */
export const ficBusy = (w: World): boolean => { const u = w.player?.us; return !!u && !u.end; };

// ---------------------------------------------------------------- próbaparancs
interface Tries { us: object; day: number; n: number; m: Map<string, string | null> }
const TRIES = new WeakMap<World, Tries>();
/**
 * Mit válaszolna a motor egy parancsra: `null` = végrehajtható, különben a magyar ok. A parancs az amerikai állapot másolatán fut; elutasított parancs után a másolat változatlan, ezért a következő próba is azt használja, sikeres után új készül.
 * Az eredmény a napig és a következő parancsig érvényes; `run`: fut az óra, ilyenkor egy hónapon belül a korábbi válasz is megfelel (a gomb megnyomásakor úgyis a motor dönt).
 */
export function tryFic(w: World, c: FicCommand, run = false): string | null {
  let t = TRIES.get(w); const fresh = !!t && t.us === w.us && t.n === w.commands.length && (t.day === w.day || (run && Math.floor(t.day / 30) === Math.floor(w.day / 30)));
  if (!t || !fresh) TRIES.set(w, (t = { us: w.us!, day: w.day, n: w.commands.length, m: new Map() }));
  const k = JSON.stringify(c), had = t.m.get(k); if (had !== undefined) return had; const v = COPY.get(t) ?? copyOf(w); let r: string | null; try { r = fictionExec(v, c); } catch (e) { r = (e as Error).message; COPY.delete(t); resetQueue(); t.m.set(k, r); return r; }
  if (r === null) COPY.delete(t); else COPY.set(t, v); resetQueue(); t.m.set(k, r); return r;
}
const COPY = new WeakMap<Tries, World>();
/* A másolat azt választja le, amit egy amerikai parancs írhat: az amerikai állapotot, a véletlenfolyamokat, a játékos adatait és az Egyesült Államok országsorát (ugyanaz a kör, mint a career.ts saját próbájában). */
const copyOf = (w: World): World => ({ ...w, us: structuredClone(w.us), rng: structuredClone(w.rng), player: w.player ? structuredClone(w.player) : w.player, countries: w.countries.USA ? { ...w.countries, USA: structuredClone(w.countries.USA) } : w.countries });

// ---------------------------------------------------------------- név, életkor, időpontok
/** A begépelt név előzetes vizsgálata, mielőtt a parancs elindulna: valós személy, a modulból kizárt név vagy foglalt lakónév. `null`: a névvel szemben itt nincs kifogás (a teljes próba a parancsé). */
export function nameWhy(w: World, text: string): string | null {
  const S = w.us?.x?.fiction, n = text.trim(); if (!S || !n) return null; const hit = typedName(S.id, n, [...castNames(S.id), ...(residents(w)?.rows ?? []).map((r) => r.who.n), ...(archive(w)?.rows ?? []).map((r) => r.who.n)]);
  return hit === 'real' ? 'Ez a név egy valós személyé; másik név kell.' : hit === 'out' ? 'Ez a név ebben a modulban nem adható; másik név kell.' : hit === 'res' ? 'Ez a név egy lakóé; másik név kell.' : null;
}
/** Születésnap a kívánt betöltött életkorhoz: a mostani hónap elseje, így az életkor a mai napon biztosan betöltött. */
export const birthOf = (w: World, age: number): number => { const t = ymd(w.day); return dayOf(t.y - age, t.m, 1); };
/** A következő félévi ablak első napja; 0, ha nincs saját lakó. */
export function nextWindow(w: World): number { const W = myWindow(w); if (!W) return 0; const t = ymd(W.from), m = t.m + 6; return dayOf(t.y + (m > 12 ? 1 : 0), ((m - 1) % 12) + 1, 1); }
/** A legkisebb saját tőke ágazatonként, ezer dollár: a belépési költség fele (fiction-cmd.ts; a teszt a parancs elutasító szövegével veti össze). */
export const minCapital = (s: number): number => ENTRY_COST[s] / 2;
