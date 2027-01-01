/** A megállások szövege amerikai játszmában: a szövetségi választási nap összefoglalója a részletes modell eredményéből. Tiszta függvény; a doboz megjelenítése a shell.ts-ben van. */
import type { World } from '../world/types.ts';
import type { Pause } from '../game/tick.ts';
import { cycles, nameT, type SeatCount } from '../usa/view.ts';
import { num } from '../i18n/hungarian.ts';

export interface UsPause { title: string; body: string; /** rövid változat keskeny képernyőre, ahol a színpad alacsony */ brief?: { title: string; body: string }; /** a választás éve, ha a megállás oka választás */ y?: number }
const seats = (l: readonly SeatCount[]): string => l.filter((x) => x.n > 0).map((x) => `${nameT(x.p)} ${num(x.n, 0)}`).join(', ');
/** `day`: a megállás napja. Ha a naphoz nincs lezárt szövetségi választás, a szöveg semleges. */
export function usPause(w: World, why: Exclude<Pause, null>, day: number): UsPause {
  if (why !== 'election') return { title: 'Új döntési helyzet', body: 'A játszma a döntésedre vár.' };
  const c = cycles(w).sim.find((x) => x.d === day && (x.k === 'pres' || x.k === 'mid')); if (!c) return { title: 'Szövetségi választás az Egyesült Államokban', body: 'Lezárult a szavazás. Az eredmények a Választások fülön olvashatók.' };
  const pres = c.k === 'pres', out: string[] = ['Lezárult a szavazás, a szimuláció előzetes eredménye megvan.'];
  if (pres) out.push(c.win ? `Az elnökválasztás győztese: ${nameT(c.win)}${c.win.tag ? ` (${c.win.tag} személy)` : ''}.` : 'Az elnökválasztásnak a választás napján még nincs győztese.');
  if (pres && c.ev) out.push(`Elektorok: ${seats(c.ev)}.`); if (c.h) out.push(`Képviselőház: ${seats(c.h)}.`); if (c.s) out.push(`Szenátus: ${seats(c.s)}.`);
  const few = (l: readonly SeatCount[]): string => l.filter((x) => x.n > 0).map((x) => `${x.p.s} ${num(x.n, 0)}`).join(', ');
  const brief = { title: pres ? `Elnökválasztás, ${c.y}` : `Félidős választás, ${c.y}`, body: pres && c.win ? `Szimulált, előzetes eredmény: ${nameT(c.win)}${c.win.tag ? ` (${c.win.tag} személy)` : ''} győzött. Elektorok: ${few(c.ev ?? [])}.` : `Szimulált, előzetes eredmény. Képviselőház: ${few(c.h ?? [])}. Szenátus: ${few(c.s ?? [])}.` };
  return { brief, title: pres ? `${c.y}. évi elnökválasztás és kongresszusi választás` : `${c.y}. évi félidős kongresszusi választás`, body: out.join(' '), y: c.y };
}
