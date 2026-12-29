/**
 * A játszott ország pártjainak ideológiai élete: a profil havi változása, áramlatok, vezetőváltás hatása, és a profil hatása a döntésekre.
 *
 * A változás okai az állapotból jönnek: választási vereség vagy siker, gazdasági válság, kormányzás vagy tartós ellenzéki lét,
 * az új pártelnök saját álláspontja, a párton belüli áramlatok erőviszonya, a választói közép elmozdulása. Egyik irány sem kötelező:
 * ugyanaz a vereség az egyik pártot a közép felé, a másikat a saját tábora felé viszi (lásd regime.ts: respond).
 * Valós személy a pártja dokumentált vonalán áll. Egyéni eltérése csak akkor van, ha a forrás (Wikidata) róla magáról is közöl ideológiai besorolást,
 * és az eltér a pártja ugyanott dokumentált besorolásától (lásd docDeviation); jellemvonást a program valós személyhez nem rendel.
 */
import type { Actor, Bill, Ideo, Nation, Party, World } from '../world/types.ts';
import type { PolicyDef } from '../gov/policies.ts';
import { chron, isPlayerParty, news, politicians, rngOf, seatsOf } from '../game/context.ts';
import { clamp } from '../core/dmath.ts';
import { iso, ymd } from '../core/calendar.ts';
import { ideologyDef, partyStanceOfReal, stanceOfReal } from './stances.ts';
import { POLICY } from '../gov/policies.ts';
import { AXES, D, DIM, I, ND, dist, label, scores } from './dims.ts';
import { ensurePolity, jit, personalPos, snapIdeo } from './seed.ts';
import { addI, centreOf, climate, crisisOf, evI, flankOf, flushI, momentum, respond } from './regime.ts';

const c01 = (x: number): number => clamp(x, 0.02, 0.98);
const lumpId = (id: string): boolean => id === 'EGYEB' || id === 'NEMZ';
/** A választói csoportok helye a gazdasági, értékrendi és nemzeti tengelyen. Modellfeltevés; a hatása csak a pártok elmozdulásán keresztül érvényesül. */
export const GPOS: Record<string, [number, number, number]> = { young: [0.45, 0.3, 0.38], families: [0.5, 0.55, 0.55], workers: [0.36, 0.56, 0.6], graduates: [0.56, 0.3, 0.3], rural: [0.46, 0.7, 0.7], elderly: [0.4, 0.7, 0.6] };
const gfit = (g: string, v: number[]): number => { const q = GPOS[g]; if (!q) return 0; return -Math.sqrt(((v[D.econ] - q[0]) ** 2 + (v[D.soc] - q[1]) ** 2 + (v[D.nat] - q[2]) ** 2) / 3); };
/**
 * A párt elmozdulásának hatása egy választói csoportra a kezdőnaphoz képest (a kiinduló arányok kalibráltak, ezért csak a változás számít):
 * közeledés a csoporthoz vonz; a radikalizálódás elégedett csoportban taszít, mélyen elégedetlenben vonz; a populizmus válságban erősít.
 * A közeledés-távolodás viszonylagos: `avg` a pártok támogatottsággal súlyozott átlagos elmozdulása ugyanennél a csoportnál. Ha a nagy pártok
 * mind a közép felé húzódnak, abból nem ők nyernek együtt, hanem az általuk elhagyott térben a helyben maradó vagy új pártok.
 */
export function fitShift(P: Party, gid: string, gi: number): number {
  const x = P.ideo; if (!x) return 0; const f0 = (x.f0 ??= []); if (f0[gi] === undefined) f0[gi] = gfit(gid, x.v0);
  return 0.3 * (gfit(gid, x.v) - f0[gi]);
}
export function voterShift(P: Party, gid: string, gi: number, dis: number, avg = 0): number {
  const x = P.ideo; if (!x) return 0; const bad = Math.max(0, -dis);
  return fitShift(P, gid, gi) - avg - 0.25 * (x.v[D.rad] - x.v0[D.rad]) * (0.6 - 1.4 * bad) + 0.3 * (x.v[D.pop] - x.v0[D.pop]) * (bad - 0.15);
}
/** A választói közép: a csoportok mérettel súlyozott helye (a rend-tengelyen a pártok közepe). */
export function voterCentre(n: Nation): number[] {
  const v = centreOf(n.parties.filter((p) => p.active).map((p) => ({ support: n.support[p.id] ?? 0, ideo: p.ideo }))); let s = 0; const a = [0, 0, 0];
  for (const g of n.groups) { const q = GPOS[g.id]; if (!q) continue; s += g.size; a[0] += g.size * q[0]; a[1] += g.size * q[1]; a[2] += g.size * q[2]; }
  if (s > 0) { v[D.econ] = a[0] / s; v[D.soc] = a[1] / s; v[D.nat] = a[2] / s; } return v;
}

// ---- politikusok ----
const real = (a: Actor | undefined): boolean => !a || !!a.q;
/** A politikus álláspontja a négy fő tengelyen: kitalált szereplőnél saját, valós személynél a pártja irányvonala. */
/** A dokumentált besorolás a lekérdezés idejének állapotát írja le (az állítások túlnyomó többsége dátum nélküli): a program legfeljebb tíz évvel korábbi játéknapra alkalmazza. */
export const DOC_FROM = '2016-12-29';
/**
 * Valós személy dokumentált eltérése a saját pártja dokumentált besorolásától a négy irány-tengelyen (null, ha nincs ilyen adat).
 * Mindkét oldal ugyanabból a forrásból (Wikidata) és ugyanazzal a megfeleltetéssel készül, így a megfeleltetés pontatlansága nagyrészt kiesik.
 * Egy tengelyen csak akkor van eltérés, ha a személynek van olyan besorolása, amely a pártjánál nem szerepel, és arról a tengelyről szól
 * (akit a forrás a pártja címkéinek egy részével ír le, annál nincs dokumentált különbség), és a különbség legalább öt pont.
 * A tengelyértékek becslések; jellemvonás ebből nem következik.
 */
export function docDeviation(q: string | null | undefined, dayIso?: string): number[] | null {
  if (!q || (dayIso && dayIso < DOC_FROM)) return null; const o = stanceOfReal(q), p = partyStanceOfReal(q); if (!o || !p || p.party.former) return null;
  const shared = new Set(p.src.map((x) => x.id)), own = o.src.filter((x) => !shared.has(x.id)).map((x) => ideologyDef(x.id));
  const d = o.v.map((x, j) => { const v = x !== null && p.v[j] !== null && own.some((e) => e && e.v[j] !== null) ? +(x - p.v[j]!).toFixed(3) : 0; return Math.abs(v) >= 0.05 ? v : 0; });
  return d.some((x) => x !== 0) ? d : null;
}
/** A szereplő álláspontja a négy irány-tengelyen: kitalált szereplőnél a saját álláspontja; valós személynél a pártja vonala, a dokumentált eltéréssel (ha van ilyen). */
export function posOf(n: Nation, a: Actor, dayIso?: string): number[] | null {
  const P = n.parties.find((p) => p.id === a.party); if (!P?.ideo) return a.pos ?? null; if (!a.q && a.pos) return a.pos;
  const line = AXES.map((k) => P.ideo!.v[D[k]]), dd = a.q ? docDeviation(a.q, dayIso) : null; return dd ? line.map((x, j) => c01(x + dd[j])) : line;
}
/** Politikai befolyás 0…1: ismertség, tisztség, áramlatvezetés, népszerűség. Az állapotból számolt érték, nem jellemvonás (valós személynél is számolható). */
export function influence(n: Nation, a: Actor): number {
  const P = n.parties.find((p) => p.id === a.party), g = n.government, f = P?.factions.find((x) => x.head === a.id);
  const role = g?.pm === a.id ? 1 : P?.leader === a.id ? 0.8 : g?.ministers.some((m) => m.actor === a.id) ? 0.6 : /frakcióvezető|alelnök/.test(a.role) ? 0.45 : 0.15;
  return clamp(0.4 * a.fame + 0.3 * role + 0.2 * (f ? f.share * 1.6 : 0) + 0.1 * (a.approval / 100), 0, 1);
}
export const PERSONA = ['ambition', 'loyalty', 'charisma', 'competence', 'integrity', 'negotiation', 'leadership', 'influence'] as const;
export const PERSONA_HU: Record<(typeof PERSONA)[number], string> = { ambition: 'Ambíció', loyalty: 'Lojalitás', charisma: 'Karizma', competence: 'Szakmai kompetencia', integrity: 'Integritás', negotiation: 'Tárgyalókészség', leadership: 'Vezetői képesség', influence: 'Politikai befolyás' };
/** Személyiségprofil kitalált szereplőnek; valós személyhez a program nem rendel jellemvonást (null). */
export function persona(n: Nation, a: Actor): Record<(typeof PERSONA)[number], number> | null {
  if (a.q) return null; const t = a.traits, s = a.skills;
  return { ambition: t.ambition, loyalty: t.loyalty, charisma: t.charisma, competence: clamp(0.4 * Math.max(s.policy, s.economy, s.law) + 0.6 * (s.policy + s.economy + s.law + s.organisation) / 4, 0, 1), integrity: t.integrity,
    negotiation: clamp(0.5 * s.diplomacy + 0.25 * t.patience + 0.25 * t.openness, 0, 1), leadership: clamp(0.4 * s.organisation + 0.3 * s.rhetoric + 0.3 * t.charisma, 0, 1), influence: influence(n, a) };
}
/** Eltérés a párt irányvonalától tengelyenként: kitalált szereplőnél a saját álláspontjából; valós személynél csak dokumentált besorolásból (különben nulla). */
export function deviation(n: Nation, a: Actor, dayIso?: string): number[] { const P = n.parties.find((p) => p.id === a.party), p = posOf(n, a, dayIso); return P?.ideo && p ? AXES.map((k, j) => p[j] - P.ideo!.v[D[k]]) : [0, 0, 0, 0]; }
const FAC_NAMES: [string, string][] = [['szociális szárny', 'piacpárti szárny'], ['szabadelvű szárny', 'konzervatív szárny'], ['szabadságjogi kör', 'rendpárti szárny'], ['nyitott, Európa-párti szárny', 'nemzeti szárny']];

function facShares(P: Party): void { const s = P.factions.reduce((a, f) => a + f.share, 0) || 1; for (const f of P.factions) f.share = Math.round((f.share / s) * 1000) / 1000; }

/** Havi lépés a játszott ország pártjaira. */
export function stepIdeology(w: World): void {
  ensurePolity(w);
  const n = w.nation, c = w.countries[n.id], r = rngOf(w, 'ideo'), K = crisisOf(c), pol = c.pol!, t = ymd(w.day), ev = w.settings.events ?? 1;
  const live = n.parties.filter((p) => p.active && p.ideo && !lumpId(p.id)), centre = voterCentre(n), gov = new Set(n.government?.parties ?? []);
  const R = (pol.i[I.courts] + pol.i[I.parl] + pol.i[I.checks] + pol.i[I.press] + pol.i[I.civil]) / 5, gs = (n.government?.parties ?? []).reduce((a, p) => a + seatsOf(n, p), 0) / Math.max(1, n.mps.length), tenure = n.government ? (w.day - (n.effect.leadSince ?? n.government.since)) / 365 : 0;
  const tension = clamp(w.global.tension - 0.3, 0, 0.5) + (w.wars.some((x) => x.a === c.id || x.b === c.id) ? 0.3 : 0);
  // a legutóbbi országgyűlési választás: mindenki a saját eredményére válaszol
  const el = [...n.elections].reverse().find((e) => e.kind === 'parliament' && e.simulated), prev = el ? [...n.elections].reverse().find((e) => e.kind === 'parliament' && e !== el && e.day < el.day) : undefined;
  const gains = el && prev ? live.map((p) => ({ id: p.id, ideo: p.ideo, gain: (el.list[p.id] ?? 0) - (prev.list[p.id] ?? 0) })) : [];
  for (const P of live) {
    const x = P.ideo!, L = n.actors[P.leader], mine = isPlayerParty(w, P.id), before = [...x.v];
    // 1. vezetőváltás
    const dd = L && real(L) ? docDeviation(L.q, iso(w.day)) : null;
    if (x.ld !== P.leader) { if (x.ld !== undefined && dd) x.lt = AXES.map((k, j) => c01(x.v[D[k]] + dd[j])); else delete x.lt; if (x.ld !== undefined && L) evI(x, { d: w.day, k: 'leader', t: `Új pártelnök: ${L.name}`, why: real(L) ? (dd ? [`dokumentált besorolása eltér a pártjáétól (forrás: Wikidata; a tengelyértékek becslések): ${AXES.map((k, j) => ({ k, d: dd[j] })).filter((q) => Math.abs(q.d) >= 0.02).map((q) => `${DIM[q.k].name.toLowerCase()}: ${q.d > 0 ? DIM[q.k].hi : DIM[q.k].lo} irányba`).join(', ')}`] : ['valós személy, akiről a forrás nem közöl a pártjáétól eltérő besorolást: a párt vonala a többi októl függően változik']) : [`saját álláspontja ${AXES.map((k, j) => ({ k, d: (L.pos?.[j] ?? x.v[D[k]]) - x.v[D[k]] })).filter((q) => Math.abs(q.d) > 0.05).map((q) => `${DIM[q.k].name.toLowerCase()}: ${q.d > 0 ? DIM[q.k].hi : DIM[q.k].lo} irányba`).join(', ') || 'közel áll a párt vonalához'}`] }); x.ld = P.leader; }
    // 2. a pártelnök húzása (nem a játékos pártjában: ott a játékos döntései számítanak). Kitalált szereplő a saját álláspontja felé húz.
    // Valós személy csak akkor, ha a szimulációban lett pártelnök, és dokumentált besorolása eltér a pártjáétól: a cél az átvételkori pártvonal a dokumentált eltéréssel
    // (aki a kezdőnapon már pártelnök, annak hatását a párt dokumentált profilja már tartalmazza). A húzás ereje itt állandó: jellemvonásból nem számol.
    if (L && real(L) && x.lt && !mine) AXES.forEach((k, j) => addI(x, 'leader', D[k], 0.021 * (x.lt![j] - x.v[D[k]])));
    if (L && !real(L) && !mine) {
      if (!L.pos) L.pos = personalPos(P, L);
      const k0 = 0.03 * (0.4 + 0.6 * clamp(0.4 * L.skills.organisation + 0.3 * L.skills.rhetoric + 0.3 * L.traits.charisma, 0, 1));
      AXES.forEach((k, j) => addI(x, 'leader', D[k], k0 * (L.pos![j] - x.v[D[k]])));
      const tg: [number, number][] = [[D.rad, 0.5 * x.v0[D.rad] + 0.5 * (0.12 + 0.7 * L.traits.temper)], [D.pop, 0.5 * x.v0[D.pop] + 0.5 * (0.2 + 0.6 * L.traits.charisma * (1.2 - L.traits.integrity))], [D.comp, 0.5 * x.v0[D.comp] + 0.5 * (0.2 + 0.6 * (L.traits.patience + L.traits.openness) / 2)], [D.prag, 0.4 * x.v0[D.prag] + 0.6 * L.traits.pragmatism], [D.amb, 0.5 * x.v0[D.amb] + 0.5 * (0.3 + 0.6 * L.traits.ambition)], [D.law, x.v0[D.law] + 0.3 * (L.traits.integrity - 0.5)], [D.dem, x.v0[D.dem] + 0.2 * (L.traits.integrity - 0.5) + 0.1 * (L.traits.openness - 0.5)]];
      for (const [k, to] of tg) addI(x, 'leader', k, 0.012 * (c01(to) - x.v[k]));
    }
    // 3. áramlatok: megosztott pártban a vonal a súlyozott áramlat-közép felé csúszik
    if (P.cohesion < 0.6 && !mine) { const pull = [0, 0, 0, 0]; for (const f of P.factions) if (f.lean) f.lean.forEach((d, j) => { pull[j] += f.share * (1.3 - f.loyalty) * d; }); AXES.forEach((k, j) => addI(x, 'faction', D[k], 0.05 * (0.6 - P.cohesion) * pull[j])); }
    // 4. közös sodródás: kormányzás, válság, nyugalom, tartós ellenzéki lét, feszültség
    climate(x, { inGov: gov.has(P.id), K, elect: pol.i[I.elect], R, E: scores(pol.i).E, share: gs, tenure, tension, centre });
    // 5. a választói közép követése: a kormányra törő, gyakorlatias ellenzéki párt lassan igazodik
    if (!gov.has(P.id) && !mine) for (const k of AXES) addI(x, 'voters', D[k], 0.0015 * x.v[D.amb] * x.v[D.prag] * (centre[D[k]] - x.v[D[k]]));
    // 6. választás utáni válasz és a lendület
    if (el && prev && (!x.e || x.e[0] < el.day)) {
      const was = prev.list[P.id], now = el.list[P.id] ?? 0; x.e = [el.day, now];
      if (was !== undefined && !mine) {
        const res = respond(x, { rel: (now - was) / Math.max(0.01, was), inGov: gov.has(P.id), flank: flankOf(P, gains), K, centre, year: ymd(el.day).y, was, now }, r);
        if (res.ev) { evI(x, { ...res.ev, d: w.day }); if (res.kind === 'split') { P.cohesion = clamp(P.cohesion - 0.06, 0.15, 0.95); for (const f of P.factions.slice(1)) f.loyalty = clamp(f.loyalty - 0.08, 0.05, 0.95); }
          if ((res.kind === 'mod' || res.kind === 'rad') && (n.support[P.id] ?? 0) > 0.04) news(w, { topic: 'party', w: 0.42 + 0.5 * Math.min(0.5, n.support[P.id] ?? 0), title: res.kind === 'mod' ? `${P.short}: a vereség után a közép felé fordul a párt` : `${P.short}: a vereség után keményebb hangra vált a párt`, body: `${(res.ev.why ?? []).join('; ')}. (Szimulált esemény.)`, tone: 0 }); }
      }
    } else if (!x.e && el) x.e = [el.day, el.list[P.id] ?? 0];
    momentum(x, 'defeat');
    // 7. az áramlatok hűsége: akinek az irányába mozdul a párt, az elégedettebb; akitől távolodik, az elfordul
    { const dv = AXES.map((k) => x.v[D[k]] - before[D[k]]); for (const f of P.factions) if (f.lean) { let dot = 0, nn = 0; f.lean.forEach((d, j) => { dot += d * dv[j]; nn += d * d; }); if (nn > 1e-5) f.loyalty = clamp(f.loyalty + 9 * dot / Math.sqrt(nn), 0.05, 0.95); } }
    // 8. új áramlat egy befolyásos, a vonaltól eltérő politikus körül (válságban lévő vagy vesztes pártban)
    const X = n.effect['crisis:' + P.id] ?? 0;
    if (!mine && ev > 0 && !n.campaign && (X > 0.3 || (x.lost ?? 0) >= 1) && seatsOf(n, P.id) >= 4 && w.day - (n.effect['fac:' + P.id] ?? -9999) > 700) {
      const heads = new Set(P.factions.map((f) => f.head));
      const cand = politicians(n, P.id).filter((a) => !a.q && a.id !== P.leader && !heads.has(a.id) && a.pos && a.traits.ambition > 0.55).map((a) => { const d = deviation(n, a), m = Math.sqrt(d.reduce((s, q) => s + q * q, 0) / 4); return { a, d, m, v: m * (0.3 + influence(n, a)) }; }).filter((q) => q.m > 0.05).sort((a, b) => b.v - a.v)[0];
      if (cand && r.bool(clamp(0.05 + 0.1 * X, 0.03, 0.15) * ev)) {
        n.effect['fac:' + P.id] = w.day; let bi = 0; cand.d.forEach((d, j) => { if (Math.abs(d) > Math.abs(cand.d[bi])) bi = j; });
        const name = FAC_NAMES[bi][cand.d[bi] > 0 ? 1 : 0], share = clamp(0.1 + 0.25 * influence(n, cand.a), 0.1, 0.3);
        if (P.factions.length >= 4) { const weak = [...P.factions].slice(1).sort((a, b) => a.share - b.share)[0]; P.factions[0].share += weak.share; P.factions.splice(P.factions.indexOf(weak), 1); }
        for (const f of P.factions) f.share *= 1 - share;
        P.factions.push({ name: P.factions.some((f) => f.name === name) ? name + ' (új)' : name, share, issue: cand.a.issue, loyalty: 0.5, head: cand.a.id, lean: cand.d.map((q) => +q.toFixed(3)), by: cand.a.id, since: w.day }); facShares(P);
        evI(x, { d: w.day, k: 'faction', t: `Új áramlat: ${name} (${cand.a.name} körül)`, why: [X > 0.3 ? 'a párt válságban van' : 'a vereség utáni útkeresés', `a szervező álláspontja eltér a párt vonalától (${DIM[AXES[bi]].name.toLowerCase()})`] });
        if ((n.support[P.id] ?? 0) > 0.05) news(w, { topic: 'party', w: 0.36, title: `${P.short}: ${cand.a.name} saját áramlatot szervez`, body: `A ${name} a párt irányának módosítását szeretné elérni. (Szimulált esemény; a szereplő kitalált.)`, actors: [cand.a.id], tone: -0.1 });
      }
    }
    // 9. napló, pillanatkép, címkeváltás
    const turn = flushI(x, w.day);
    if (turn && (n.support[P.id] ?? 0) > 0.05 && !mine) { news(w, { topic: 'party', w: 0.45, title: `${P.short} irányt vált: ${turn}`, body: `${(x.log.filter((e) => e.k === 'drift').slice(-2).map((e) => `${e.t}${e.why?.length ? ' – ' + e.why.join(', ') : ''}`).join('; ')) || 'Fokozatos elmozdulás az elmúlt években'}. (Szimulált esemény; a címke a program besorolása.)`, tone: 0 }); { const tv = x.log.filter((e) => e.k === 'turn').at(-1), dr = x.log.filter((e) => e.k === 'drift').slice(-2); // az irányváltás okai: a pártprofil naplójából (src/polity/regime.ts), a legutóbbi elmozdulásokkal
      chron(w, 'leader', `${P.short} irányváltása: ${turn}`, { party: P.id, why: ['a párt programjának besorolása (címkéje) a profil elmozdulása miatt változott meg', ...(tv?.why ?? []), ...dr.map((e) => `elmozdulás – ${e.t}`)] }); } }
    if (t.m === 1) { x.hist.push(snapIdeo(w.day, x.v)); if (x.hist.length > 90) x.hist.shift(); }
  }
  // a kitalált politikusok álláspontja lassan követi a pártjuk mozgását (a hűségesebbeké gyorsabban)
  if (t.m % 3 === 0) for (const a of Object.values(n.actors)) if (a.pos && a.active && a.party) { const P = n.parties.find((p) => p.id === a.party); if (P?.ideo) AXES.forEach((k, j) => { a.pos![j] = +c01(a.pos![j] + 0.02 * a.traits.loyalty * (P.ideo!.v[D[k]] - a.pos![j])).toFixed(3); }); }
}

// ---- a profil hatása a döntésekre ----
/** Két párt ideológiai illeszkedése a koalíciós számításban: közelség, alkukészség, a rendszerellenes partner elutasítása. */
export function ideoCompat(a: Party, b: Party): number {
  const x = a.ideo, y = b.ideo; if (!x || !y) return 0;
  const lo = x.v[D.dem] < y.v[D.dem] ? x : y, hi = lo === x ? y : x;
  return 1.1 * (0.3 - dist(x.v, y.v)) + 0.35 * ((x.v[D.comp] + y.v[D.comp]) / 2 - 0.5) - (hi.v[D.dem] > 0.62 && lo.v[D.dem] < 0.42 ? 0.55 * (1.2 - hi.v[D.prag]) : 0) - 0.3 * Math.max(0, Math.max(x.v[D.rad], y.v[D.rad]) - 0.6);
}
export const ideoClose = (a: Party, b: Party): boolean => !!a.ideo && !!b.ideo && dist(a.ideo.v, b.ideo.v) < 0.1 && Math.abs(a.ideo.v[D.dem] - b.ideo.v[D.dem]) < 0.2;
/**
 * Mennyire illik a párt irányához, ha egy szakpolitika szintje nő (−1…1). A szakpolitika tengelycímkéi (gov/policies.ts: axis) szerint:
 * econ < 0 baloldali lépés, soc > 0 szabadelvű lépés, eu > 0 nemzetközi együttműködést erősítő lépés. Az intézményi karoknál a jogállami és demokratikus elkötelezettség dönt.
 */
export function policyLean(x: Ideo | undefined, d: PolicyDef): number {
  if (!x) return 0; const v = x.v, a = d.axis ?? {};
  let s = (a.econ ?? 0) * (v[D.econ] - 0.5) * 2 + (a.soc ?? 0) * (0.5 - (v[D.soc] + v[D.auth]) / 2) * 2 + (a.eu ?? 0) * (0.5 - v[D.nat]) * 2;
  if (d.id === 'courts' || d.id === 'media' || d.id === 'anticorr') s += 1.3 * (v[D.law] - 0.5) * 2 + 0.6 * (v[D.dem] - 0.5) * 2;
  return clamp(s, -2.5, 2.5);
}
/** Egy törvényjavaslat illeszkedése a párt irányához (−1…1). */
export function billLean(P: Party, ch: Bill['changes']): number {
  if (!P.ideo) return 0; let s = 0; for (const c of ch) { const d = POLICY.get(c.policy); if (d) s += policyLean(P.ideo, d) * Math.sign(c.to - c.from) * clamp(Math.abs(c.to - c.from) / (3 * d.step), 0.34, 1); }
  return clamp(s, -1.5, 1.5);
}
/** Röviden a párt profiljáról, a felületnek. */
export const partyLabel = (P: { ideo?: Ideo }): string => (P.ideo ? label(P.ideo.v) : '');
export { ND, jit };
