/**
 * Kereskedelem: a kétoldalú szorzók egységes számítása és a megállapodások életútja.
 *
 * Minden hatás egy helyen fut össze: a szankciók, a háborúk, a kereskedelmi viták, a hatályos megállapodások és az uniós tagság
 * együtt adják meg, hogy két ország kereskedelme a kiinduló szinthez képest hová tart. A szorzó fokozatosan közelít a célhoz
 * (lefelé gyorsan, felfelé lassan), és minden elmozdulása kereskedelmi sokk mindkét félnél, a kivitelük egymás felé eső részével arányosan.
 *
 * Modellfeltevés: egy hatályos szabadkereskedelmi megállapodás nyolc év alatt 20 százalékkal növeli a felek egymás közti kereskedelmét.
 * A kezdőnapon már hatályos (dokumentált) megállapodások és szankciók hatását a kiinduló adatok tartalmazzák, ezek szorzója 1.
 */
import type { Country, CountryId, Dossier, Pact, Sanction, World } from '../world/types.ts';
import { relation } from '../world/diplomacy.ts';
import { addShock, isPlayerPm, relKey } from '../game/context.ts';
import { clamp } from '../core/dmath.ts';
import type { Rng } from '../core/rng.ts';
import { isNation } from '../usa/util.ts';
import { fmtDate } from '../core/calendar.ts';
import { NM, affinity, bigOnes, bump, dist, euList, fp, intlOf, isEU, link, membersOf, relS, share, tellI, uidI } from './state.ts';
import { ENERGY, SANC_MULT, landNbs } from './seed.ts';
import { openDossier, tallyText, type Tally } from './council.ts';
import { tradeSides } from './disputes.ts';

export const PACT_GAIN = 0.2, PACT_YEARS = 8, JOIN_GAIN = 0.25;
/** Egy szankciós rendszer küldő országai. */
export const sendersOf = (w: World, s: Sanction): CountryId[] => (s.by === 'EU' ? euList(w).map((c) => c.id).filter((id) => id !== s.on) : w.countries[s.by] ? [s.by] : []);
export const pactName = (p: Pact): string => p.name ?? (p.kind === 'fta' ? `${NM(p.a)}–${NM(p.b)} szabadkereskedelmi megállapodás` : `${NM(p.a)}–${NM(p.b)}: ${p.topic ?? 'együttműködés'}`);
const pactSides = (w: World, p: Pact): [CountryId[], CountryId[]] => (p.multi ? [p.multi.filter((x) => w.countries[x]), p.multi.filter((x) => w.countries[x])] : [membersOf(w, p.a), membersOf(w, p.b)]);

/** A kétoldalú kereskedelem célszorzói: minden pár, amelyre valamilyen tényező hat. */
export function targets(w: World): Map<string, number> {
  const I = intlOf(w), T = new Map<string, number>();
  const mul = (a: CountryId, b: CountryId, f: number): void => { if (a === b || !w.countries[a] || !w.countries[b]) return; const k = relKey(a, b); T.set(k, (T.get(k) ?? 1) * f); };
  for (const s of I.sanctions) {
    // a dokumentált rendszer hatását a kiinduló adatok már tartalmazzák: a szorzó a kezdőnapi szinthez (base) viszonyít
    const base = SANC_MULT[s.base ?? 0], f = (s.ended ? 1 : SANC_MULT[s.lvl]) / base, soft = (s.ended ? 1 : SANC_MULT[Math.max(0, s.lvl - 1)]) / base;
    if (f === 1 && soft === 1) continue;
    for (const m of sendersOf(w, s)) mul(m, s.on, s.exempt?.includes(m) ? soft : f);
  }
  for (const p of I.pacts) {
    if (p.kind !== 'fta' || p.st !== 'force' || p.doc || p.force === undefined) continue;
    const f = 1 + PACT_GAIN * clamp((w.day - p.force) / (PACT_YEARS * 365), 0, 1), [A, B] = pactSides(w, p);
    if (p.multi) { for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) mul(A[i], A[j], f); } else for (const a of A) for (const b of B) mul(a, b, f);
  }
  // a játékban csatlakozott uniós tagállam: a belső piac fokozatosan bővíti a kereskedelmét a többi tagállammal
  for (const [id, c] of Object.entries(I.eu.cand)) if (c.st === 3 && isEU(w.countries[id])) { const f = 1 + JOIN_GAIN * clamp((w.day - c.since) / (PACT_YEARS * 365), 0, 1); for (const m of euList(w)) mul(id, m.id, f); }
  for (const d of I.disputes) if (!d.over && d.st >= 3) {
    const S = tradeSides(w, d), war = I.crises.some((x) => x.kind === 'tradewar' && !x.end && ((x.c === S[0] && x.b === S[1]) || (x.c === S[1] && x.b === S[0])));
    mul(d.a, d.b, war ? 0.78 : 0.88);
    // uniós tagállam kereskedelmi vitájában a közös kereskedelempolitika miatt a többi tagállam forgalma is csökken, kisebb mértékben
    if (S[0] === 'EU' || S[1] === 'EU') { const m0 = isEU(w.countries[d.a]) ? d.a : d.b, other = m0 === d.a ? d.b : d.a; for (const m of euList(w)) if (m.id !== m0) mul(m.id, other, war ? 0.86 : 0.95); }
  }
  for (const x of w.wars) if (x.intensity > 0) mul(x.a, x.b, 0.15);
  return T;
}

/** Havi lépés: a szorzók a cél felé mozdulnak, az elmozdulás kereskedelmi sokk; a végén a világkereskedelem mutatója. */
export function stepTrade(w: World): void {
  const I = intlOf(w), T = targets(w), keys = new Set<string>([...T.keys(), ...Object.keys(I.trade)]);
  for (const k of [...keys].sort()) {
    const [a, b] = k.split('|'), A = w.countries[a], B = w.countries[b]; if (!A || !B) { delete I.trade[k]; continue; }
    const tg = clamp(T.get(k) ?? 1, 0.05, 1.8), cur = I.trade[k] ?? 1; if (Math.abs(tg - cur) < 1e-9) continue;
    let nx = cur + (tg - cur) * (tg < cur ? 0.3 : 0.06); if (Math.abs(nx - tg) < 0.004) nx = tg;
    const d = nx - cur; if (Math.abs(nx - 1) < 1e-9) delete I.trade[k]; else I.trade[k] = Math.round(nx * 1e5) / 1e5;
    for (const [X, y] of [[A, b], [B, a]] as [Country, CountryId][]) { const v = 0.9 * clamp(X.eco.expo, 0.05, 1.5) * share(w, X.id, y) * d; if (Math.abs(v) > 2e-5) addShock(w, 'trade', v, 30, X.id); }
  }
  // a világkereskedelem mutatója: a kétoldalú szorzók kivitellel súlyozott átlaga (1 = a kiinduló szint)
  let X = 0, dx = 0; for (const c of Object.values(w.countries)) X += c.eco.gdp * c.eco.expo;
  for (const k in I.trade) { const [a, b] = k.split('|'), A = w.countries[a], B = w.countries[b]; if (A && B) dx += (I.trade[k] - 1) * (A.eco.gdp * A.eco.expo * share(w, a, b) + B.eco.gdp * B.eco.expo * share(w, b, a)); }
  w.global.trade = clamp(1 + (X ? dx / X : 0), 0.5, 1.4);
}

// ---------- megállapodások ----------
const CU = ['Mercosur', 'USMCA', 'GCC', 'EAEU'];
/** Van-e a két oldal között élő (tárgyalt, aláírt vagy hatályos) megállapodás, közös vámterület, vagy friss kudarc. */
export function covered(w: World, A: string, B: string): boolean {
  const I = intlOf(w), a = w.countries[A], b = w.countries[B];
  if (a && b && CU.some((o) => a.orgs.includes(o) && b.orgs.includes(o))) return true;
  return I.pacts.some((p) => p.kind === 'fta' && (p.st !== 'failed' || w.day - p.day < 1825) && (p.multi ? p.multi.includes(A) && p.multi.includes(B) : (p.a === A && p.b === B) || (p.a === B && p.b === A)));
}
const blocked = (w: World, A: string, B: string): boolean => {
  const I = intlOf(w), ma = membersOf(w, A), mb = membersOf(w, B);
  return I.sanctions.some((s) => !s.ended && s.lvl >= 2 && ((s.by === A && mb.includes(s.on)) || (s.by === B && ma.includes(s.on)))) || w.wars.some((x) => x.intensity > 0 && ((ma.includes(x.a) && mb.includes(x.b)) || (ma.includes(x.b) && mb.includes(x.a))));
};
const sfp = (w: World, S: string): number => (S === 'EU' ? 0.3 : fp(w, S));
const sideAff = (w: World, A: string, B: string): number => { const top = (s: string): CountryId => (s === 'EU' ? euList(w).sort((x, y) => y.eco.gdp - x.eco.gdp)[0]?.id ?? '' : s); return affinity(w, top(A), top(B)); };
const recession = (w: World): boolean => !!w.intl?.crises.some((x) => x.kind === 'recession' && !x.end);
/** A kereskedelempolitika alanyai: az Unió és a legnagyobb nem uniós gazdaságok. A játszott ország kereskedelempolitikáját a játékos viszi, ha ő a kormányfő. */
export function sides(w: World): string[] {
  const l = bigOnes(w, 46).filter((c) => !isEU(c) && !(c.id === w.focus && isPlayerPm(w))).slice(0, 26).map((c) => c.id);
  return euList(w).length >= 6 ? ['EU', ...l] : l;
}

function conclude(w: World, p: Pact, r: Rng): void {
  p.st = 'signed'; p.day = w.day; p.prog = 1;
  const eu = p.a === 'EU' || p.b === 'EU', d = eu ? openDossier(w, { kind: 'trade', title: `${pactName(p)} megkötése`, ref: p.id, days: 56 }) : null;
  if (!d) p.force = w.day + r.int(240, 420);
  tellI(w, 'pact', `Lezárultak a tárgyalások: ${pactName(p)}`, eu && d ? 'A megállapodás szövege elkészült. Az uniós oldalon a Tanács minősített többséggel dönt a megkötéséről, utána az Európai Parlament egyetértése kell.' : 'A megállapodás szövege elkészült; a hatálybalépéshez mindkét félnek meg kell erősítenie.', { c: [p.a, p.b], pair: true, tone: 0.4 });
}
/** A Tanács döntése egy kereskedelmi megállapodásról. */
export function tradeOutcome(w: World, d: Dossier, t: Tally, r: Rng): void {
  const I = intlOf(w), p = I.pacts.find((x) => x.id === d.ref); if (!p) return;
  if (t.ok) { p.force = w.day + r.int(270, 480); tellI(w, 'eu', `A Tanács jóváhagyta: ${pactName(p)}`, `${tallyText(w, d, t)} A megállapodás az Európai Parlament egyetértése után, várhatóan ${fmtDate(p.force)} körül lép hatályba.`, { c: ['EU', p.a, p.b], tone: 0.4 }); }
  else {
    p.tries = (p.tries ?? 0) + 1; const dead = p.tries >= 3; p.st = dead ? 'failed' : 'talks'; p.prog = 0.8; p.day = w.day;
    tellI(w, 'eu', `Nem lett meg a többség: ${pactName(p)}`, `${tallyText(w, d, t)} ${dead ? 'A harmadik sikertelen szavazás után a felek lezárták a folyamatot.' : 'A felek a vitatott fejezeteket újratárgyalják.'}`, { c: ['EU', p.a, p.b], tone: -0.4 });
  }
}

/** Kormányváltás egy országban: az új kormány külpolitikai iránya megakaszthatja vagy felgyorsíthatja a folyamatban lévő megállapodásokat. */
export function pactGov(w: World, id: CountryId, was: number, now: number): void {
  const I = intlOf(w);
  for (const p of I.pacts) {
    if (p.kind !== 'fta' || (p.st !== 'talks' && p.st !== 'signed') || (p.a !== id && p.b !== id)) continue;
    if (now < -0.55) { p.st = 'failed'; p.day = w.day; tellI(w, 'pact', `Megszakadt a folyamat: ${pactName(p)}`, `${NM(id)} új kormánya felülvizsgálja a kereskedelempolitikát, és ${p.prog >= 1 ? 'nem erősíti meg a megállapodást' : 'kiszállt a tárgyalásokból'}.`, { c: [p.a, p.b], pair: true, tone: -0.4 }); }
    else if (p.st === 'talks') p.prog = clamp(p.prog + 0.2 * (now - was), 0, 0.98);
  }
}

/** Havi lépés: tárgyalások előrehaladása, hatálybalépés, új tárgyalások, kétoldalú együttműködések. */
export function stepPacts(w: World, r: Rng): void {
  const I = intlOf(w), rec = recession(w);
  for (const p of I.pacts) {
    if (p.kind !== 'fta') continue;
    if (p.st === 'talks') {
      const R = relS(w, p.a, p.b);
      if (R < -5 || blocked(w, p.a, p.b)) { p.st = 'failed'; p.day = w.day; tellI(w, 'pact', `Megszakadtak a tárgyalások: ${pactName(p)}`, 'A felek viszonya annyira megromlott, hogy a tárgyalóküldöttségek hazautaztak.', { c: [p.a, p.b], pair: true, tone: -0.5 }); continue; }
      p.prog = clamp(p.prog + clamp(0.012 + 0.014 * (R / 100) + 0.008 * sideAff(w, p.a, p.b) + r.n(0, 0.004) - (rec ? 0.006 : 0), -0.01, 0.04), 0, 1);
      if (p.prog >= 1) conclude(w, p, r);
    } else if (p.st === 'signed' && p.force !== undefined && w.day >= p.force) {
      if (blocked(w, p.a, p.b) || relS(w, p.a, p.b) < -10) { p.st = 'failed'; p.day = w.day; delete p.force; tellI(w, 'pact', `Meghiúsult a megerősítés: ${pactName(p)}`, 'A megállapodást a megromlott viszony miatt egyik fél sem lépteti életbe.', { c: [p.a, p.b], pair: true, tone: -0.5 }); continue; }
      p.st = 'force'; p.force = w.day; const [A, B] = pactSides(w, p);
      for (const a of A.slice(0, 4)) for (const b of B.slice(0, 4)) bump(w, a, b, 3);
      tellI(w, 'pact', `Hatályba lépett: ${pactName(p)}`, `A vámok és a piacra jutás akadályai fokozatosan szűnnek meg. A modell feltevése szerint a felek egymás közti kereskedelme ${PACT_YEARS} év alatt mintegy ${Math.round(PACT_GAIN * 100)} százalékkal bővül.`, { c: [p.a, p.b], pair: true, tone: 0.5 });
    }
  }
  // új tárgyalás: ahol jó a viszony, nagy a kereskedelem, és a kormányok nyitottak
  if (I.pacts.filter((p) => p.kind === 'fta' && (p.st === 'talks' || p.st === 'signed')).length < 7) {
    const S = sides(w), c: [string, string, number][] = [];
    for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) {
      const A = S[i], B = S[j]; if (covered(w, A, B) || blocked(w, A, B)) continue; const R = relS(w, A, B); if (R < 18) continue;
      const sc = 0.4 * (R / 100) + 5 * (link(w, A, B) + link(w, B, A)) + 0.2 * (sfp(w, A) + sfp(w, B)) - 0.42 - (rec ? 0.15 : 0); if (sc > 0) c.push([A, B, sc]);
    }
    const tot = c.reduce((s, x) => s + x[2], 0), x = c.length ? r.weighted(c, (q) => q[2]) : undefined;
    if (x && r.f() < clamp(0.025 + 0.03 * tot, 0, 0.11)) {
      const p: Pact = { id: uidI(I, 'pa'), kind: 'fta', a: x[0], b: x[1], st: 'talks', day: w.day, prog: 0 }; I.pacts.push(p);
      tellI(w, 'pact', `Szabadkereskedelmi tárgyalások kezdődnek: ${NM(x[0])} és ${NM(x[1])}`, `A két fél viszonya rendezett, egymás fontos piacai. A tárgyalások rendszerint évekig tartanak.`, { c: [x[0], x[1]], pair: true, tone: 0.3 });
    }
  }
  stepCoop(w, r);
  // a régi, lezárt tételek ritkítása
  if (I.pacts.length > 260) I.pacts = I.pacts.filter((p) => p.doc || p.st === 'talks' || p.st === 'signed' || (p.kind === 'fta' && p.st === 'force') || w.day - p.day < 4400);
}

/** Az együttműködés tárgya a két ország helyzetéből adódik. */
export function coopTopic(w: World, A: Country, B: Country): { topic: string; fx: () => void } {
  const G = w.global, near = dist(A.id, B.id), hot = w.wars.some((x) => x.intensity > 0 && [x.a, x.b].some((q) => q !== A.id && q !== B.id && (dist(q, A.id) < 2500 || dist(q, B.id) < 2500)));
  const both = (k: 'deficit' | 'tfp' | 'trade' | 'confidence', v: number, hl: number): void => { addShock(w, k, v, hl, A.id); addShock(w, k, v, hl, B.id); };
  if (G.tension > 0.42 && (hot || (A.orgs.includes('NATO') && B.orgs.includes('NATO')))) return { topic: 'védelmi együttműködés', fx: () => both('deficit', 0.0004, 24) };
  for (const [E, M] of [[A, B], [B, A]]) if (ENERGY.has(E.id) && M.eco.energy.importDep > 0.45) return { topic: 'energiaszállítási megállapodás', fx: () => { addShock(w, 'energy', -0.02, 36, M.id); addShock(w, 'trade', 0.0006, 36, E.id); } };
  if (A.eco.tech > 0.55 && B.eco.tech > 0.55) return { topic: 'kutatási és technológiai együttműködés', fx: () => both('tfp', 0.0002, 60) };
  if (near < 900) return { topic: 'határon átnyúló közlekedési beruházás', fx: () => both('trade', 0.0004, 48) };
  return { topic: 'beruházásvédelmi és gazdasági együttműködés', fx: () => both('confidence', 0.004, 12) };
}
/** Kétoldalú együttműködések: jó viszonyú, hasonló irányú kormányok között, a világ nagyobb gazdaságaiban. A játszott ország megállapodásairól a saját kormánya dönt. */
function stepCoop(w: World, r: Rng): void {
  const I = intlOf(w); if (!r.bool(0.5)) return;
  const C = bigOnes(w, 70).filter((c) => !isNation(w, c.id)), set = new Set(C.map((c) => c.id)), cand: [Country, Country, number][] = [];
  for (const A of C) for (const b of new Set([...landNbs(A.id), ...A.partners.slice(0, 3).map((x) => x[0])])) {
    const B = w.countries[b]; if (!B || isNation(w, b) || b === A.id || (set.has(b) && b < A.id)) continue;
    const R = relation(w, A.id, b); if (R < 32) continue; const aff = affinity(w, A.id, b); if (aff < 0.15) continue;
    if (I.pacts.some((p) => p.kind === 'coop' && w.day - p.day < 2200 && ((p.a === A.id && p.b === b) || (p.a === b && p.b === A.id)))) continue;
    cand.push([A, B, (R - 30) / 50 + aff]);
  }
  const x = cand.length ? r.weighted(cand, (q) => q[2]) : undefined; if (!x) return;
  const [A, B] = x, t = coopTopic(w, A, B); t.fx();
  I.pacts.push({ id: uidI(I, 'pa'), kind: 'coop', topic: t.topic, a: A.id, b: B.id, st: 'force', day: w.day, prog: 1, force: w.day });
  w.treaties.push({ kind: t.topic, a: A.id, b: B.id, day: w.day, v: 1 });
  tellI(w, 'coop', `${NM(A.id)} és ${NM(B.id)}: ${t.topic}`, 'A két kormány viszonya jó, a gazdaságpolitikájuk iránya hasonló; a megállapodás a következő években fokozatosan épül ki.', { c: [A.id, B.id], pair: true, tone: 0.3 });
}
