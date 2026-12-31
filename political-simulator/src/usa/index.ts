/**
 * Az Egyesült Államok mély modelljének belépési pontjai. A motor (és a mérőprogramok) csak az itt lévő függvényeket hívják.
 * A modulok a hooks.ts eseményeire iratkoznak fel; a futási sorrend a hooks.ts rögzített táblájából következik.
 * A modulokat a `wire.ts` tölti be (mellékhatásos importok egyetlen listája) – ezt a fájlt a motor, a tesztek és a mérőprogramok egyaránt ezen a fájlon keresztül érik el,
 * ezért a huzalozás mindenütt ugyanaz.
 */
import type { World } from '../world/types.ts';
import type { DueKind, UsCommand } from './types.ts';
import { weekday, ymd } from '../core/calendar.ts';
import { DUE_ORDER } from './calendar.ts';
import { resetQueue, run } from './hooks.ts';
import { buildRoot } from './init.ts';
import { buildFiction, type FicOpts } from './fiction.ts';
import { careerExec } from './career.ts';
import { sandboxExec } from './sandbox.ts';
import { effortMonth, fictionExec, type FicCommand } from './fiction-cmd.ts';
import './wire.ts';

export { usHas, usOn, usPlay } from './util.ts';
export { validate } from './check.ts';

/** A fiktív világmodul parancsa (`fic-` vagy `sb-fic-` kezdetű); a modul a fiction-cmd.ts-ben hajtja végre. */
const isFic = (c: UsCommand | FicCommand): c is FicCommand => c.c.startsWith('fic-') || c.c.startsWith('sb-fic-');
/** A játékos és a homokozó parancsai. Visszatérés: `null` siker esetén, különben a hiba magyar szövege. */
export function usExec(w: World, c: UsCommand | FicCommand): string | null {
  if (!w.us) return 'Ebben a világban nincs részletes amerikai modell.';
  resetQueue();
  if (isFic(c)) return fictionExec(w, c);
  return c.c.startsWith('sb-') ? sandboxExec(w, c) : careerExec(w, c);
}

/** A kezdőállapot felépítése az adatcsomagból a világ kezdőnapjára. Új játék indításakor hívandó, az országok felépítése után. `fic`: a fiktív világmodul bekapcsolása (nélküle a modul nem hagy nyomot az állapotban). */
export function initUs(w: World, o?: { fic?: FicOpts }): void {
  resetQueue();
  buildRoot(w);
  run('init', w);
  if (o?.fic) buildFiction(w, o.fic);
}

/** Betöltés utáni pótlás (régebbi formátumú vagy hiányos állapot); a mentés betöltése után egyszer hívandó. */
export function usLoad(w: World): void { if (!w.us) return; resetQueue(); run('load', w); }

const MAX_DUE = 5000;
/** A naptári fajták eseménynevei. */
const DUE = Object.fromEntries(Object.keys(DUE_ORDER).map((k) => [k, `due:${k}`])) as Record<DueKind, `due:${DueKind}`>;
/** Az esedékes naptári tételek kiosztása sorban; egy tétel kezelője újabb, akár aznapi tételt is felvehet (a calendar.ts rendezve szúrja be). Kezelő nélküli tétel hiba. */
function flushDue(w: World): void {
  // a kezelő törölhet és felvehet tételt: a sort minden körben az állapotból olvassuk
  for (let n = 0; ; n++) {
    const cal = w.us!.el.cal; if (!cal.length || cal[0][0] > w.day) return;
    if (n > MAX_DUE) throw new Error('amerikai naptár: végtelen ciklus ' + JSON.stringify(cal[0]));
    const due = cal.shift()!;
    if (run(DUE[due[1]], w, due[2], due[0]) === 0) throw new Error('amerikai naptár: kezelő nélküli tétel ' + JSON.stringify(due));
  }
}
/** Napi lépés (a nap végén). Csendes napokon csak a naptár elejét és a napi kezelőket nézi meg. */
export function usDay(w: World): void {
  const us = w.us; if (!us) return;
  resetQueue();
  run('day', w);
  flushDue(w);
  if (weekday(w.day) === 0) { run('week', w); us.at.w = w.day; flushDue(w); }
  const t = ymd(w.day);
  if (t.m === 1 && t.d === 1) { run('year', w); us.at.y = w.day; flushDue(w); }
}

/** Havi lépés (a hónap első napján, a motor havi lépésében az ideológiai és intézményi lépés előtt). */
export function usMonth(w: World): void {
  const us = w.us; if (!us) return;
  resetQueue();
  run('month', w);
  effortMonth(w); // a fiktív világmodul játékosának havi időbeosztása (modul vagy játékos nélkül nem tesz semmit)
  us.at.m = w.day;
  run('sync', w);
}
