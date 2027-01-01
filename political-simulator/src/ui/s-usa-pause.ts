/** A megállások szövege amerikai játszmában: a szövetségi választási nap összefoglalója a részletes modell eredményéből. Tiszta függvény; a doboz megjelenítése a shell.ts-ben van. */
import type { World } from '../world/types.ts';
import type { Pause } from '../game/tick.ts';
import { cycles, nameT, playerView, type SeatCount } from '../usa/view.ts';
import { num, pct } from '../i18n/hungarian.ts';
import { fmtDate } from '../core/calendar.ts';
import { capital, say } from './s-usa-cmd.ts';

export interface UsPause { title: string; body: string; /** választási megállásnál: semleges szöveg, amely nem árulja el az eredményt. A doboz ezt mutatja, ha a választási éjszaka megnyitható; az eredmény összefoglalója (`body`) egy kattintásra marad. */ tease?: string; /** rövid változat keskeny képernyőre, ahol a színpad alacsony */ brief?: { title: string; body: string; tease?: string }; /** a választás éve, ha a megállás oka választás */ y?: number; /** a játékos pályáját érinti: a doboz a „Saját pálya” fülre vezet */ me?: 1 }
const seats = (l: readonly SeatCount[]): string => l.filter((x) => x.n > 0).map((x) => `${nameT(x.p)} ${num(x.n, 0)}`).join(', ');
/** A játékos pályájának aznapi eseménye: a pálya lezárulása, vagy az új kérdések a saját címükkel; `null`, ha aznap egyik sem volt. */
function careerPause(w: World, day: number): UsPause | null {
  const P = playerView(w), end = w.player?.us?.end; if (!P) return null; if (end) return end.d === day ? { title: 'A pálya lezárult', body: `${say(w, P.log.at(-1)?.t ?? '')} A világ tovább halad; új, kitalált szereplővel a Saját pálya fülön folytathatod.`, me: 1 } : null;
  const N = P.pend.filter((x) => x.d === day), x = N[0]; if (!x) return null; const def = x.opts.find((o) => o.k === x.def), rest = P.pend.length - 1, due = `A válasz határideje: ${fmtDate(x.due)}` /* a dátum maga is pontra végződik */;
  return { title: say(w, x.t), body: `${due} Válasz nélkül ez érvényesül: ${say(w, def?.hu ?? '')}.${rest > 0 ? ` Összesen ${num(P.pend.length, 0)} kérdés vár döntésre.` : ''}`, brief: { title: capital(say(w, x.t)), body: `${due}${rest > 0 ? ` Összesen ${num(P.pend.length, 0)} kérdés vár.` : ''}` }, me: 1 };
}
/** A játékos versenyének állása a szavazás napján: a saját aránya és a verseny szakasza; `null`, ha aznap nem ő volt a szavazólapon. */
function myRace(w: World, day: number): string | null {
  const r = playerView(w)?.race, c = r?.day === day ? r.c.find((x) => x.h.me) : undefined; if (!r || !c || c.g?.v == null) return null; const end = r.stg === 'done' ? (c.through ? 'megnyerted a választást' : 'alulmaradtál') : r.stgHu; return `A te versenyed (${r.title}): a szavazatok ${pct(c.g.v)}-a, ${end}.`;
}
/** `day`: a megállás napja. Ha a naphoz nincs lezárt szövetségi választás, a szöveg semleges. */
export function usPause(w: World, why: Exclude<Pause, null>, day: number): UsPause {
  const me = careerPause(w, day); if (why === 'election') { const e0 = electionPause(w, day), own = myRace(w, day), e: UsPause = own ? { ...e0, body: `${own} ${e0.body}`, ...(e0.brief ? { brief: { title: e0.brief.title, body: own } } : {}), me: 1 } : e0; const f: UsPause = me ? { ...e, body: `${e.body} A saját pályádon is van teendő: ${me.title}.`, me: 1 } : e; if (f.y === undefined) return f; const more = `${own ? ' A saját versenyed eredménye is megvan.' : ''}${me ? ` A saját pályádon is van teendő: ${me.title}.` : ''}`; return { ...f, tease: `${TEASE}${more}`, ...(f.brief ? { brief: { ...f.brief, tease: `${TEASE_BRIEF}${more}` } } : {}) }; }
  return me ?? { title: 'Új döntési helyzet', body: 'A játszma a döntésedre vár.' };
}
/** A választási megállás semleges szövege: az eredményt a választási éjszaka mutatja be, a doboz nem árulja el előre. */
const TEASE = 'Lezárult a szavazás, a szimuláció előzetes eredménye megvan. A választási éjszakán egységenként nézheted végig, vagy azonnal megnyithatod az eredményeket.', TEASE_BRIEF = 'Lezárult a szavazás. Nézd végig a választási éjszakán, vagy nyisd meg az eredményeket.';
const LEAD = 'Lezárult a szavazás, a szimuláció előzetes eredménye megvan.';
/** Az eredmény összefoglalója a semleges szöveg alá: a bevezető mondat nélkül, hogy ne ismétlődjön. */
export const pauseSum = (x: { body: string }): string => (x.body.startsWith(LEAD + ' ') ? x.body.slice(LEAD.length + 1) : x.body);
function electionPause(w: World, day: number): UsPause {
  const c = cycles(w).sim.find((x) => x.d === day && (x.k === 'pres' || x.k === 'mid')); if (!c) return { title: 'Szövetségi választás az Egyesült Államokban', body: 'Lezárult a szavazás. Az eredmények a Választások fülön olvashatók.' };
  const pres = c.k === 'pres', out: string[] = [LEAD];
  if (pres) out.push(c.win ? `Az elnökválasztás győztese: ${nameT(c.win)}${c.win.tag ? ` (${c.win.tag} személy)` : ''}.` : 'Az elnökválasztásnak a választás napján még nincs győztese.');
  if (pres && c.ev) out.push(`Elektorok: ${seats(c.ev)}.`); if (c.h) out.push(`Képviselőház: ${seats(c.h)}.`); if (c.s) out.push(`Szenátus: ${seats(c.s)}.`);
  const few = (l: readonly SeatCount[]): string => l.filter((x) => x.n > 0).map((x) => `${x.p.s} ${num(x.n, 0)}`).join(', ');
  const brief = { title: pres ? `Elnökválasztás, ${c.y}` : `Félidős választás, ${c.y}`, body: pres && c.win ? `Szimulált, előzetes eredmény: ${nameT(c.win)}${c.win.tag ? ` (${c.win.tag} személy)` : ''} győzött. Elektorok: ${few(c.ev ?? [])}.` : `Szimulált, előzetes eredmény. Képviselőház: ${few(c.h ?? [])}. Szenátus: ${few(c.s ?? [])}.` };
  return { brief, title: pres ? `${c.y}. évi elnökválasztás és kongresszusi választás` : `${c.y}. évi félidős kongresszusi választás`, body: out.join(' '), y: c.y };
}
