/**
 * Az Egyesült Államok mély modelljének belépési pontjai. A motor (és a mérőprogramok) csak az itt lévő függvényeket hívják.
 *
 * Lépések és sorrend (a modulok a hooks.ts eseményeire iratkoznak fel; a sávok a sorszámok felosztását adják):
 *   init   10 szabályok · 20 pártok és áramlatok · 30 dokumentált kezdőállapot (tisztségviselők, összetételek, függő változások) · 35 áramlatbesorolás
 *          40 választói modell és környezet · 50 szövetségi intézmények · 60 tagállamok · 70 helyi szint · 80 körzetbeosztás és népesség · 85 evolúció · 90 naptár · 95 tükrözés a motor felé
 *   day     5 dokumentált függő változások · 10 folyamatban lévő eljárások napi határidői
 *   due:*  10 választások (szövetségi) · 20 tagállami · 30 helyi · 40 intézmények · 90 összesítés
 *   week   10 környezet · 20 versenyek és jelölés · 30 kongresszusi és költségvetési menetrend · 40 válságok · 60 játékos
 *   month  10 személyek · 20 pártok · 30 Kongresszus · 35 végrehajtó hatalom · 40 bíróság · 45 hatásköri viták · 50 tagállamok · 60 helyi szint · 70 evolúció · 80 környezet havi sora
 *   year   10 népesség és gazdaság · 20 területi eltolódás · 30 naptár a következő évekre · 40 ritkítás
 *   sync   10 a motor országsorának és pártjainak frissítése (link.ts)
 */
import type { World } from '../world/types.ts';
import { weekday, ymd } from '../core/calendar.ts';
import { run } from './hooks.ts';
import { buildRoot } from './init.ts';

/** Fut-e a mély modell szövetségi rétege (ha nem: a szövetségi tisztségeket az általános motor viszi). */
export const usOn = (w: World): boolean => !!w.us && w.us.on === 1;
/** Van-e mély modell a világban (régi mentésben nincs). */
export const usHas = (w: World): boolean => !!w.us;

/** A kezdőállapot felépítése az adatcsomagból. Új játék indításakor hívandó, az országok felépítése után. */
export function initUs(w: World): void {
  buildRoot(w);
  run('init', w);
}

const MAX_DUE = 5000;
/** Napi lépés (a nap végén). Csendes napokon csak a naptár elejét nézi meg. */
export function usDay(w: World): void {
  const us = w.us; if (!us) return;
  run('day', w);
  const cal = us.el.cal;
  // az esedékes naptári tételek sorban; egy tétel kezelője újabb, akár aznapi tételt is felvehet
  for (let n = 0; cal.length && cal[0][0] <= w.day; n++) {
    if (n > MAX_DUE) throw new Error('amerikai naptár: végtelen ciklus ' + JSON.stringify(cal[0]));
    const due = cal.shift()!;
    run('due:' + due[1], w, due[2]);
  }
  if (weekday(w.day) === 0) { run('week', w); us.at.w = w.day; }
  const t = ymd(w.day);
  if (t.m === 1 && t.d === 1) { run('year', w); us.at.y = w.day; }
}

/** Havi lépés (a motor havi lépésének végén, az ideológiai és intézményi lépés előtt). */
export function usMonth(w: World): void {
  const us = w.us; if (!us) return;
  run('month', w);
  us.at.m = w.day;
  run('sync', w);
}
