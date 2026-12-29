/**
 * Nemzetközi politikai együttműködések: az országcsoportok (formátumok) összetartása és az ENSZ szavazásai.
 *
 * Egy formátum akkor működik, ha a tagok viszonya jó, és a kormányaik külpolitikai iránya nem távolodik egymástól.
 * A működő formátum lassan javítja a tagok egymás közti viszonyát, közvetít a vitáikban, és (ha uniós tagállamokból áll)
 * közelíti egymáshoz a tanácsi álláspontjukat. Ha egy tagállamban kormányváltás után megváltozik az irány, a formátum megbénulhat.
 */
import type { CountryId, World } from '../world/types.ts';
import { relation } from '../world/diplomacy.ts';
import { clamp } from '../core/dmath.ts';
import { ymd } from '../core/calendar.ts';
import { NM, bigOnes, bump, fp, intlOf, names, tellI } from './state.ts';
import { FORMATS, P5 } from './seed.ts';

/** Egy országcsoport összetartása (0–1) a páronkénti viszonyból és a külpolitikai irányok szóródásából. */
export function cohesion(w: World, m: CountryId[]): number {
  const l = m.filter((id) => w.countries[id]); if (l.length < 2) return 0;
  let s = 0, n = 0, lo = 1, hi = -1;
  for (let i = 0; i < l.length; i++) { const f = fp(w, l[i]); lo = Math.min(lo, f); hi = Math.max(hi, f); for (let j = i + 1; j < l.length; j++) { s += relation(w, l[i], l[j]); n++; } }
  return clamp(0.5 + s / n / 110 - 0.22 * (hi - lo), 0, 1);
}
/** Havi lépés; init: csak a kezdőértékek kiszámítása, hatás nélkül. */
export function stepFormats(w: World, init = false): void {
  const I = intlOf(w), y = ymd(w.day).y;
  for (const f of FORMATS) {
    const m = f.m.filter((id) => w.countries[id]); if (m.length < 2 || y < f.since) { delete I.groups[f.id]; continue; }
    const coh = cohesion(w, m), g = (I.groups[f.id] ??= { act: Math.round(coh * 1000) / 1000, on: coh > 0.3 });
    g.act = Math.round((g.act + (coh - g.act) * 0.2) * 1000) / 1000;
    if (init) continue; const mine = m.includes(w.focus);
    if (g.on && g.act < 0.25) { g.on = false; tellI(w, 'coop', `Megbénult az együttműködés: ${f.hu}`, 'A tagok viszonya megromlott, a kormányok külpolitikai iránya távolodik egymástól; közös álláspont egyelőre nem születik.', { c: m, w: mine ? 0.55 : undefined, tone: -0.3 }); }
    else if (!g.on && g.act > 0.4) { g.on = true; tellI(w, 'coop', `Újraindult az együttműködés: ${f.hu}`, 'A tagok viszonya rendeződött, a kormányok újra egyeztetik az álláspontjukat.', { c: m, w: mine ? 0.5 : undefined, tone: 0.3 }); }
    if (g.on) for (let i = 0; i < m.length; i++) for (let j = i + 1; j < m.length; j++) bump(w, m[i], m[j], 0.25 * g.act);
  }
}

/** Új háború az ENSZ előtt: a Biztonsági Tanácsban az állandó tagok vétója dönt, a Közgyűlés szavazata politikai súlyú. */
export function unVote(w: World, x: World['wars'][number]): void {
  const A = x.a, V = x.b, veto: CountryId[] = [];
  for (const p of P5) { if (!w.countries[p] || p === V) continue; if (p === A || (relation(w, p, A) > 30 && relation(w, p, A) - relation(w, p, V) > 15)) veto.push(p); }
  let yes = 0, no = 0, ab = 0;
  for (const c of Object.values(w.countries)) {
    if (!c.orgs.includes('UN')) continue; if (c.id === A) { no++; continue; } if (c.id === V) { yes++; continue; }
    const s = relation(w, c.id, V) - relation(w, c.id, A) + 12 * fp(w, c.id) + 8; if (s > 6) yes++; else if (s < -18) no++; else ab++;
  }
  x.un = veto.length ? -1 : 1;
  if (x.un === 1) { w.global.tension = clamp(w.global.tension - 0.03, 0.05, 1); for (const c of bigOnes(w, 20)) bump(w, c.id, A, -2); }
  tellI(w, 'un', veto.length ? `Vétó a Biztonsági Tanácsban: ${NM(A)} és ${NM(V)} háborúja` : `A Biztonsági Tanács tűzszünetet követel: ${NM(A)} és ${NM(V)}`,
    `${veto.length ? `A határozatot megvétózta: ${names(veto)}.` : 'Az állandó tagok egyike sem emelt vétót; a határozat kötelező erejű.'} A Közgyűlésben ${yes} ország ítélte el a támadást, ${no} ellene szavazott, ${ab} tartózkodott.`, { c: [A, V], w: 0.5, tone: -0.3 });
}
