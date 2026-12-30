/**
 * Az Európai Unió bővítése és a többéves pénzügyi keret.
 *
 * A bővítés lépcsős folyamat, minden lépcsőn egyhangú tanácsi döntéssel: kérelem → tagjelölti státusz → a tárgyalások megnyitása →
 * a tárgyalások előrehaladása (a felkészültségtől és a tagállamok egyetértésétől függ) → csatlakozási szerződés → megerősítés → tagság.
 * Egyetlen tagállam ellenkezése megakasztja; a jelölt új kormánya felfüggesztheti. A korábbi, sorsolt csatlakozást ez a folyamat váltja fel.
 *
 * A többéves pénzügyi keretről a futó időszak vége előtt indul az alku: a javaslat méretét (a bruttó nemzeti jövedelem százalékában)
 * a nettó befizetők kisebbre, a felzárkózó tagállamok nagyobbra szabnák; minden sikertelen forduló után a javaslat a középérték felé mozdul.
 */
import type { Country, CountryId, Dossier, World } from '../world/types.ts';
import { addShock } from '../game/context.ts';
import { fmtDate, ymd } from '../core/calendar.ts';
import type { Rng } from '../core/rng.ts';
import { ROW } from '../world/data.ts';
import { num } from '../i18n/hungarian.ts';
import { atWar, bump, euList, fp, intlOf, isEU, link, NM, relS, tellI } from './state.ts';
import { SEED, SHY, mffAt } from './seed.ts';
import { idealBudget, openDossier, positions, readiness, richOf, tallyText, type Tally } from './council.ts';

export const STEP = ['kérelmező', 'tagjelölt', 'tárgyal', 'tag'];
/** Európai (vagy dokumentáltan kérelmező) állam, amely nem tag és nem törpeállam. */
export function eligible(w: World, c: Country): boolean {
  const r = ROW.get(c.id); return !!r && !!r.sov && !isEU(c) && c.demo.pop > 0.3 && (r.cont === 'Europe' || SEED.candidates.some((x) => x.id === c.id));
}
const pos = (w: World, on: CountryId, lvl: number): number[] => Object.values(positions(w, { id: '', kind: 'enlarge', rule: 'unan', title: '', on, lvl, day: w.day, due: w.day, tries: 0 }));
const avg = (v: number[]): number => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : -1);

function accede(w: World, c: Country): void {
  const I = intlOf(w), x = I.eu.cand[c.id];
  if (atWar(w, c.id) || readiness(w, c) < 0.25) { x.join = w.day + 365; tellI(w, 'eu', `Elhalasztották ${NM(c.id)} csatlakozását`, 'A megerősítési folyamat megakadt: az ország helyzete nem teszi lehetővé a belépést a kitűzött napon.', { c: ['EU', c.id], tone: -0.3 }); return; }
  c.orgs.push('EU'); (w.orgs.EU ??= []).push(c.id); x.st = 3; x.since = w.day; delete x.join; delete x.wait;
  addShock(w, 'confidence', 0.03, 12, c.id); addShock(w, 'premium', -0.002, 40, c.id);
  tellI(w, 'eu', `Bővült az Európai Unió: csatlakozott ${NM(c.id)}`, `A csatlakozási szerződést minden tagállam megerősítette. Az új tag népessége ${num(c.demo.pop, 1)} millió fő; a belső piac a következő években fokozatosan bővíti a kereskedelmét a többi tagállammal, és megnyílik a szabad munkavállalás.`, { c: ['EU', c.id], w: 0.66, tone: 0.5 });
}
/** A Tanács döntése a bővítés egy lépcsőjéről. */
export function enlargeOutcome(w: World, d: Dossier, t: Tally, r: Rng): void {
  const I = intlOf(w), id = d.on!, x = I.eu.cand[id]; if (!x) return; const lvl = d.lvl ?? 1;
  if (t.ok) {
    delete x.doc; delete x.u; delete x.vt; // a játékban megszavazott lépcső már szimulált állapot, nem a kezdőnapi dokumentált tény
    if (lvl === 1) { x.st = 1; x.since = w.day; tellI(w, 'eu', `Tagjelölt lett: ${NM(id)}`, tallyText(w, d, t), { c: ['EU', id], tone: 0.4 }); }
    else if (lvl === 2) { x.st = 2; x.since = w.day; x.prog = 0; tellI(w, 'eu', `Megnyíltak a csatlakozási tárgyalások: ${NM(id)}`, `${tallyText(w, d, t)} A tárgyalások üteme az ország felkészültségétől és a tagállamok egyetértésétől függ.`, { c: ['EU', id], tone: 0.4 }); }
    else { x.join = w.day + r.int(400, 620); tellI(w, 'eu', `Aláírták a csatlakozási szerződést: ${NM(id)}`, `${tallyText(w, d, t)} A szerződést minden tagállamnak meg kell erősítenie; a belépés kitűzött napja ${fmtDate(x.join)}.`, { c: ['EU', id], w: 0.6, tone: 0.5 }); }
    for (const m of euList(w).sort((a, b) => b.eco.gdp - a.eco.gdp).slice(0, 8)) bump(w, m.id, id, 2);
  } else {
    x.wait = w.day + 540; for (const v of t.against) bump(w, v, id, -8);
    // ugyanazoknak a tagállamoknak az ismételt vétója ugyanarra a lépcsőre az első alkalom után nem hír (a nemzetközi naplóban megmarad); ha a vétózók köre változik, újra az
    const key = lvl + ':' + [...t.against].sort().join(','), same = x.vt === key; x.vt = key;
    tellI(w, 'eu', `Vétó a Tanácsban: megakadt ${NM(id)} csatlakozási folyamata`, `${tallyText(w, d, t)} A kérdés leghamarabb másfél év múlva kerülhet újra napirendre.`, { c: ['EU', id, ...t.against], tone: -0.4, quiet: same });
  }
}
/** Kormányváltás egy jelölt országban: az új kormány külpolitikai iránya felfüggesztheti a folyamatot. */
export function enlargeGov(w: World, id: CountryId, now: number): void {
  const x = w.intl?.eu.cand[id]; if (!x || x.st === 3 || now >= -0.45) return;
  x.wait = w.day + 1460; delete x.join;
  tellI(w, 'eu', `${NM(id)} új kormánya felfüggeszti a csatlakozási folyamatot`, 'Az új kormány külpolitikai iránya eltávolodott az európai integrációtól; a tárgyalások legalább négy évre leállnak.', { c: ['EU', id], tone: -0.4 });
}

export function stepEnlarge(w: World, r: Rng): void {
  const I = intlOf(w), M = euList(w); if (M.length < 6) return; const C = I.eu.cand;
  for (const c of Object.values(w.countries).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (C[c.id] || !eligible(w, c)) continue;
    const need = SHY.has(c.id) || c.id === 'GBR' ? 0.6 : -0.2;
    // a kérelem oka a jó viszony vagy a gazdasági ráutaltság: akinek a kivitele legalább harmadrészt az Unióba megy, annak akkor is érdeke a tagság, ha még nincs közös szervezetük
    const R = relS(w, 'EU', c.id), wants = R > 25 || (R > -5 && link(w, c.id, 'EU') > 0.3);
    if (wants && fp(w, c.id) >= need && c.eco.trust > 0.3 && w.day - c.govSince > 180 && !w.wars.some((x) => x.intensity > 0 && [x.a, x.b].includes(c.id) && (isEU(w.countries[x.a]) || isEU(w.countries[x.b]))) && r.bool(0.03)) {
      C[c.id] = { st: 0, since: w.day, prog: 0 };
      tellI(w, 'eu', `${NM(c.id)} kérte felvételét az Európai Unióba`, 'A kérelemről a Bizottság véleménye után a Tanács dönt; a tagjelölti státuszhoz és minden további lépéshez egyhangúság kell.', { c: ['EU', c.id], tone: 0.3 });
    }
  }
  for (const id of Object.keys(C).sort()) {
    const x = C[id], c = w.countries[id]; if (!c) { delete C[id]; continue; }
    if (x.st === 3) continue; if (isEU(c)) { x.st = 3; continue; }
    if (x.join !== undefined) { if (w.day >= x.join) accede(w, c); continue; }
    if ((x.wait ?? 0) > w.day) continue;
    const rd = readiness(w, c), since = w.day - x.since;
    // a Bizottság véleménye és a tanácsi napirend időzítése bizonytalan: ha a feltételek adottak, havonta nagyjából 1:8 eséllyel kerül a Tanács elé
    if (x.st === 0) { if (since > 365 && rd > 0.3 && avg(pos(w, id, 1)) > 0 && r.bool(0.12)) openDossier(w, { kind: 'enlarge', title: `tagjelölti státusz: ${NM(id)}`, on: id, lvl: 1, days: 35 }); }
    else if (x.st === 1) { if (since > 540 && rd > 0.4 && avg(pos(w, id, 2)) > 0.05 && r.bool(0.12)) openDossier(w, { kind: 'enlarge', title: `a csatlakozási tárgyalások megnyitása: ${NM(id)}`, on: id, lvl: 2, days: 35 }); }
    else if (x.prog >= 1) openDossier(w, { kind: 'enlarge', title: `csatlakozási szerződés: ${NM(id)}`, on: id, lvl: 3, days: 120, summit: true });
    else {
      // fejezetet nyitni és zárni csak a tagállamok egyetértésével lehet: egyetlen határozott ellenző megállítja a haladást
      const v = pos(w, id, 2), ok = avg(v) > 0 && Math.min(...v) > -0.45;
      // hangolt ütem: jó felkészültség mellett a tárgyalás nagyjából egy évtizedig tart (a dokumentált folyamatok 6–14 évesek)
      if (ok) x.prog = Math.min(1, Math.round((x.prog + (0.0035 + 0.004 * rd) * (1 + 0.5 * fp(w, id))) * 1e4) / 1e4);
    }
  }
  stepMff(w);
}

/** A többéves pénzügyi keret: az alku megnyitása és az újabb fordulók. */
function stepMff(w: World): void {
  const I = intlOf(w), m = I.eu.mff, y = ymd(w.day).y, M = euList(w);
  if (m.done && y >= m.to - 1) {
    const [from, to] = mffAt(m.to + 1); I.eu.last.mffPrev = Math.round(m.size * 100);
    I.eu.mff = { from, to, size: Math.round((m.size + 0.08) * 100) / 100, round: 0, done: false };
  }
  const n = I.eu.mff; if (n.done || I.eu.dossiers.some((d) => d.kind === 'budget') || w.day < (I.eu.last.budgetNext ?? 0)) return;
  if (n.round > 0) { const ideals = M.map((c) => idealBudget(richOf(c, M))).sort((a, b) => a - b), med = ideals[Math.floor(ideals.length / 2)]; n.size = Math.round((n.size + 0.5 * (med - n.size)) * 100) / 100; }
  if (openDossier(w, { kind: 'budget', title: `többéves pénzügyi keret ${n.from}–${n.to}`, lvl: Math.round(n.size * 100), days: 150, summit: true, tries: n.round }) && (I.next.EUCO ?? 0) - w.day > 70) I.next['EUCO!'] = w.day + 24;
}
/** Az Európai Tanács döntése a pénzügyi keretről. */
export function budgetOutcome(w: World, d: Dossier, t: Tally): void {
  const I = intlOf(w), m = I.eu.mff, M = euList(w), size = (d.lvl ?? 110) / 100, late = ymd(w.day).y >= m.from;
  if (t.ok) {
    m.done = true; m.size = size; const dl = size - (I.eu.last.mffPrev ?? 110) / 100;
    // csak a változás hat: a kiinduló adatok a korábbi keret melletti állapotot mutatják
    for (const c of M) { const rich = richOf(c, M); if (rich < 0.9) { addShock(w, 'demand', 0.03 * dl * (0.9 - rich) / 0.3, 48, c.id); } else if (rich > 1.1) addShock(w, 'deficit', 0.004 * dl, 48, c.id); }
    tellI(w, 'eu', `Megszületett az alku: uniós pénzügyi keret ${m.from}–${m.to}`, `${tallyText(w, d, t)} A keret a bruttó nemzeti jövedelem ${num(size, 2)} százaléka; a megállapodás a ${m.round + 1}. fordulóban született.`, { c: ['EU'], w: isEU(w.countries[w.focus]) ? 0.66 : 0.4, tone: 0.4 });
  } else {
    m.round++; I.eu.last.budgetNext = w.day + 50;
    if (late && !I.eu.last.mffLate) { I.eu.last.mffLate = w.day; for (const c of M) if (richOf(c, M) < 0.9) addShock(w, 'confidence', -0.012, 9, c.id); }
    tellI(w, 'eu', `Nincs megállapodás az uniós pénzügyi keretről (${m.from}–${m.to}): ${m.round}. sikertelen forduló`, `${tallyText(w, d, t)} ${late ? 'Az új időszak megállapodás nélkül indult: ideiglenes költségvetés van érvényben, az új programok kifizetései csúsznak.' : 'A következő fordulóra a javaslat a tagállami álláspontok középértéke felé mozdul.'}`, { c: ['EU', ...t.against], w: isEU(w.countries[w.focus]) ? 0.58 : 0.36, tone: -0.4 });
  }
  if (m.done) delete I.eu.last.mffLate;
}
