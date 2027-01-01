/**
 * K14: gazdasági visszaesések a nem játszott országokban.
 *
 * A havi makromodell a kis véletlen keresleti zajjal önmagában szinte sosem esett nulla alá: a naptári éves növekedés a világ országéveinek 1%-ában volt negatív. A játék saját adatállományában
 * (data/world/countries.json, a legutóbbi három közölt év) ez 9,4% (2023–2025, 554 országév). A visszaesés esélye és mélysége az ország sebezhetőségéből és a világgazdaság állásából következik,
 * naptár, kvóta és országlista nélkül; a politikára a meglévő képletek viszik át (elégedettség → stabilitás → mozgósítás, regime.ts: crisisOf, fragile; court.ts).
 *
 * A mérce bizonytalan: három, egymást követő év, amelyben nem volt világválság. Ahol egy ország adatközlése egy összeomlás miatt szakadt meg, a „legutóbbi három év” régebbi (2015–2018), és éppen az
 * összeomlást rögzíti: ezekkel együtt a zárt rezsimek országéveinek 9,4%-a esett 5% alá, nélkülük 4,1%-a. Hosszabb, országonkénti éves növekedési idősor a data/world mappában nincs. A hangolás célja
 * ezért a sáv alsó fele.
 */
import type { Country, World } from '../world/types.ts';
import { addShock, rngOf } from '../game/context.ts';
import { clamp, dlog } from '../core/dmath.ts';
import { ROW } from '../world/data.ts';
import { inCountry, pct } from '../i18n/hungarian.ts';
import { logEv, stabBase } from '../polity/regime.ts';

// —— hangolható állandók (dokumentált mérce: a naptári éves növekedés szórása, countries.json 2023–2025, zárójelben a régebbi évekkel: nulla alatt összesen 9,4% (11,0), demokrácia 9,8% (10,4),
//    zárt 15,6% (19,6); −5% alatt demokrácia 0,7% (0,7), zárt 4,1% (9,4)) ——
export const REC = {
  /** egy sebezhetőség nélküli ország évi esélye semleges világgazdaságban: a demokráciák nulla alatti éveinek arányához */ base: 0.08,
  /** az esély növekménye a sebezhetőség egységnyi (0…1) összetevőire: a zárt rezsimek nulla alatti éveinek arányához */ p: { trust: 1.2, rent: 1, infl: 0.8, debt: 0.8, war: 1.5, sanc: 1, unrest: 0.8 },
  /** a világgazdaság (a partnerek kibocsátási rése és a világciklus) hatása az esélyre: a rossz és a jó évek különbségéhez */ world: 45,
  /** a mélység átlaga (a termelés kiesése a szokásos pályához képest) sebezhetőség nélkül: a demokráciák −5% alatti éveinek arányához */ depth: 0.032,
  /** a mélység növekménye a sebezhetőség összetevőire: a zárt rezsimek −5% alatti éveinek arányához */ d: { trust: 0.04, rent: 0.025, infl: 0.03, debt: 0.02, war: 0.06, sanc: 0.025, unrest: 0.03 },
  /** egyetlen visszaesés legnagyobb mélysége */ max: 0.25,
};
type Key = keyof typeof REC.p;
const KEYS = Object.keys(REC.p) as Key[];

/** A sebezhetőség összetevői 0…1 az ország pillanatnyi állapotából. */
export function exposure(w: World, c: Country): Record<Key, number> {
  const e = c.eco; let s = 0; for (const x of w.intl?.sanctions ?? []) if (!x.ended && x.on === c.id) s += x.lvl;
  return {
    trust: clamp((0.6 - e.trust) / 0.4, 0, 1),
    // nyersanyag-kivitelből élő gazdaság (nettó energiakivitel): önmagában is ingadozóbb, alacsony világpiaci ár mellett sokkal inkább
    rent: clamp((0.05 - e.energy.importDep) / 0.35, 0, 1) * clamp(0.5 + 2 * -w.global.energy, 0.2, 1),
    infl: clamp((e.infl - 0.1) / 0.3, 0, 1),
    debt: clamp((e.debt / (c.lever.tol ?? Math.max(0.62, e.debt)) - 1) / 0.4, 0, 1),
    war: w.wars.some((x) => x.intensity > 0 && (x.a === c.id || x.b === c.id)) ? 1 : 0,
    sanc: clamp(s / 5, 0, 1),
    unrest: clamp((stabBase(c) - c.stability - 0.02) / 0.15, 0, 1),
  };
}
/** A visszaesés havi esélye és átlagos mélysége; `gap`: a világgazdaság állása az ország szemszögéből (a partnerek kibocsátási rése és a világciklus). */
export function recessionRisk(w: World, c: Country, gap: number): { h: number; m: number; x: Record<Key, number> } {
  const x = exposure(w, c); let p = 1, m = REC.depth; for (const k of KEYS) { p += REC.p[k] * x[k]; m += REC.d[k] * x[k]; }
  return { h: (REC.base / 12) * p * clamp(1 - REC.world * gap, 0.35, 3), m, x };
}
/** a havi esély felső korlátja: minden összetevő teljes, a világgazdaság a legrosszabb */
const MOST = (REC.base / 12) * (1 + KEYS.reduce((a, k) => a + REC.p[k], 0)) * 3;
const p100 = (v: number): number => Math.round(100 * v);
/** Az okok az állapotból, a hozzájárulás nagysága szerint. */
function reasons(w: World, c: Country, x: Record<Key, number>, gap: number): string[] {
  const e = c.eco, T: Record<Key, string> = {
    trust: `gyenge intézményi bizalom (${p100(e.trust)}/100)`, rent: `a nyersanyag-kivitelre utalt gazdaság (a világpiaci energiaár eltérése a szokásostól ${p100(w.global.energy)}%)`,
    infl: `magas infláció (${pct(e.infl, 0)})`, debt: `a megszokottnál nagyobb államadósság (a GDP ${pct(e.debt, 0)}-a; a piac által megszokott szint ${pct(c.lever.tol ?? e.debt, 0)})`, war: 'háború', sanc: 'nemzetközi szankciók',
    unrest: `megingott stabilitás (${p100(c.stability)}/100; az intézményi bizalomból következő szint ${p100(stabBase(c))}/100)` };
  const l = KEYS.map((k): [number, string] => [REC.p[k] * x[k], T[k]]); if (gap < -0.002) l.push([-REC.world * gap, `kedvezőtlen világgazdaság (a partnerek kereslete ${(-100 * gap).toFixed(1).replace('.', ',')}%-kal a szokásos alatt)`]);
  const out = l.filter(([v]) => v > 0.12).sort((a, b) => b[0] - a[0]).slice(0, 4).map(([, t]) => t);
  return out.length ? out : [`a belső kereslet megtorpanása (növekedés előtte ${pct(e.growth, 1)}, munkanélküliség ${pct(e.unemp, 1)})`];
}

/**
 * Havi lépés egy országban (a játszottban csak nyitott varratnál: polity/host.ts). Minden hónapban pontosan két véletlenszámot használ a saját folyamából (esély, mélység), így egy ország állapota nem tolja el a többiekét.
 * A folyamatban lévő visszaesés alatt új nem indul: akkor ér véget, amikor a növekedés ismét pozitív, és a megrázkódtatás nagyja lecsengett.
 */
export function stepRecession(w: World, c: Country, gap: number, /** a véletlenfolyam: a játszott országé külön (polity/host.ts: ownStream) */ stream = 'recession'): void {
  const r = rngOf(w, stream), u = r.f(), v = r.f(), S = (c.rec ??= { h: 0 }), e = c.eco;
  // a visszaesések emléke: a nulla alatti növekedés halmozott nagysága, négyéves felezési idővel (az intézményi bizalom olvassa: economy/trust.ts)
  S.h = Math.round(1e6 * (S.h * 0.9857 + Math.max(0, -e.growth) / 12)) / 1e6;
  if (S.on !== undefined) { if (w.day - S.on > 270 && e.growth > 0.005) { delete S.on; delete S.s; } return; }
  if (u >= MOST) return; const R = recessionRisk(w, c, gap); if (u >= R.h) return; // a legnagyobb lehetséges esély felett a sebezhetőséget nem kell kiszámolni
  const s = Math.min(REC.max, R.m * -dlog(Math.max(1e-6, 1 - v))); if (s < 0.004) return; // a mélység exponenciális eloszlású: sok enyhe, kevés mély
  S.on = w.day; S.s = Math.round(1e4 * s) / 1e4;
  addShock(w, 'demand', -1.35 * s, 8, c.id, 'visszaesés'); addShock(w, 'supply', -0.35 * s, 12, c.id, 'visszaesés');
  if (!c.pol) return; const nm = ROW.get(c.id)?.hu ?? c.id, deep = s > 0.08;
  logEv(w, c, { k: 'recess', t: deep ? `Mély gazdasági visszaesés ${inCountry(nm)}` : s > 0.035 ? `Gazdasági visszaesés ${inCountry(nm)}` : `Megtorpanó gazdaság ${inCountry(nm)}`, why: reasons(w, c, R.x, gap), fx: [`a termelés egy-két év alatt mintegy ${pct(s, 1)}-kal marad el a korábbi pályájától`, 'nő a munkanélküliség, romlik a közhangulat'] }, deep ? 0.5 : 0.35, deep ? -0.6 : -0.3);
}
