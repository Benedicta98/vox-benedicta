/**
 * Intézményi dinamika és rendszerváltások minden országban, játékosi beavatkozás nélkül is.
 *
 * A tíz mutató havonta mozog. A mozgást nem előre megírt forgatókönyv, hanem az állapot adja:
 *  – a kormányoldal demokratikus és jogállami elkötelezettsége (a pártok profiljából), a mandátumaránya és a hivatali ideje;
 *  – az ellenálló képesség: bíróságok, parlament, fékek, sajtó, civil társadalom, uniós tagság, tiltakozó mozgósítás;
 *  – a gazdasági helyzet és az elégedettség; válságban megnyílás, megtorlás, puccs vagy rendkívüli jogrend következhet.
 * A leépülés és a helyreállás egyaránt lehetséges, egyik sem kötelező: az elkötelezett kormány helyreállít, a hatalmát féltő gyengít,
 * az erős intézmények lassítanak. A rezsimtípus a mutatókból számolt besorolás (dims.ts), tehetetlenséggel.
 */
import type { Country, Ideo, IdeoEvent, LightParty, Polity, PolityEvent, World } from '../world/types.ts';
import type { Rng } from '../core/rng.ts';
import { addShock, news, relKey, rngOf } from '../game/context.ts';
import { clamp, dexp } from '../core/dmath.ts';
import { ymd } from '../core/calendar.ts';
import { ROW } from '../world/data.ts';
import { NM } from '../diplomacy/state.ts';
import { cap, inCountry, pct } from '../i18n/hungarian.ts';
import { makeName, poolOf } from '../actors/names.ts';
import { AXES, D, DIM, DIMS, I, IND, INDS, ND, NI, REGIMES, classify, dist, extreme, fmtDelta, isDem, label, scores } from './dims.ts';
import { ensurePolity, jit, snapIdeo, vdemPast, vdemTrend } from './seed.ts';
import { adoptParties, eliteAfterElection, flushT, hogBlend, logCap, splitWing, stepElite } from './elite.ts';
import { stepConstitution } from './constitution.ts';
import { contest, SOFT, type ContestOut } from './contest.ts';
import { courtAfterOpen, courtElection, stepCourt } from './court.ts';

const c01 = (x: number): number => clamp(x, 0.02, 0.98), ci = (x: number): number => clamp(x, 0.005, 0.99);
/** a mutató mennyire a demokratikus (1), illetve a jogállami (0) elkötelezettségtől függ */
const WD = [0.8, 0.15, 0.85, 0.4, 0.2, 0.75, 0.9, 0.65, 0, 0.2];
/** havi gyengítés, illetve helyreállítás az egységnyi eltérésre; a bíróságok és az intézmények újjáépítése a leglassabb */
const ERODE = [0.05, 0.045, 0.03, 0.035, 0.04, 0.03, 0.03, 0.025, 0, 0.05], REPAIR = [0.012, 0.006, 0.01, 0.013, 0.007, 0.011, 0.013, 0.012, 0, 0.007];
/** alkotmányos erejű változás: nagy többség nélkül lassabb */
const SUPER = new Set([I.courts, I.elect, I.checks]);
const BAND = 0.06;
/** A többi országban: szűkebb holtsáv; a kormány magatartásán múló mutatók (contest.ts: SOFT) helyreállítása ennyiszer gyorsabb; a hatalomféltő átalakítás esélyének szorzója.
 *  FIRM: e felett a kormányoldal nem fog hatalomféltő átalakításba; REF: a reformlendület esélyének szorzója.
 *  Mind a dokumentált ütemhez igazított modellfeltevés (docs/POLITIKAI_RENDSZER.md: „Az intézményi változás üteme”). */
const BAND_W = 0.04, SOFT_UP = 4, OPP = 1.3, FIRM = 0.92, REF = 0.05;
/** Dokumentált kormányváltás éve ott, ahol a játék saját forrásolt adatai szerint az intézményi adatsor utolsó éve után más politikai erő került kormányra (Magyarország: 2026. május 12.). */
const TURNED: Record<string, number> = { HUN: 2026 };
export const DRIVERS: Record<string, string> = {
  reform: 'alkotmányreform',
  presid: 'áttérés elnöki rendszerre', parlt: 'áttérés parlamentáris rendszerre', theocr: 'teokratikus fordulat', secular: 'a vallási vezetés főhatalmának megszüntetése', crown: 'monarchia kikiáltása', // alkotmányos réteg (constitution.ts)
  'gov-': 'a kormányoldal hatalomkoncentrációja', 'gov+': 'a kormányoldal intézmény-helyreállítása', law: 'törvénymódosítás', civil: 'a civil társadalom változása', repress: 'a jogok szűkítése visszaszorította a civil szervezeteket',
  stab: 'stabilizációs program', stabok: 'sikeres stabilizáció', stabfail: 'megbukott stabilizációs program',
  coup: 'katonai hatalomátvétel', opening: 'megnyitás a válság nyomán', restore: 'visszatérés a polgári kormányzáshoz', revolt: 'tömegtüntetések kényszerítették ki a változást', crack: 'megtorlás a tiltakozók ellen', emergency: 'rendkívüli jogrend és elhalasztott választás', annul: 'megsemmisített választás',
  // a hatalmi kör (court.ts)
  concede: 'engedmények a tiltakozók nyomására', liberal: 'felülről indított reformfolyamat', harden: 'szigorodó irányvonal, visszavont reformok', personal: 'hatalomkoncentráció a vezetés szűk körében', pact: 'megegyezéses átmenet', course: 'a hatalmi kör irányvonalának változása',
  thaw: 'enyhülés a vezetőváltás után', purge: 'az új vezetés szigorítása', squeeze: 'a verseny szűkítése vitatott választás után', breakthrough: 'ellenzéki győzelem egyenlőtlen feltételek mellett', tenure: 'hosszú, megszakítás nélküli kormányzás', clean: 'korrupcióellenes intézkedések',
  // pártprofilok
  gov: 'kormányzati felelősség', opp: 'ellenzéki szerep', power: 'a hatalom kísértése gyenge ellensúlyok mellett', major: 'kényelmes többségű, népre hivatkozó kormányzás', crisis: 'gazdasági válság és elégedetlenség', calm: 'nyugodt, elégedett időszak', unfair: 'egyenlőtlen versenyfeltételek az ellenzékkel szemben',
  extreme: 'szélsőségbe sodródás', norms: 'beilleszkedés a demokratikus verseny szabályaiba', office: 'kormányképesség keresése hosszú ellenzéki lét után', exclusion: 'tartós kirekesztettség', tension: 'nemzetközi feszültség', leader: 'a pártelnök irányvonala', faction: 'a párton belüli áramlatok erőviszonya',
  defeat: 'irányváltás választási vereség után', win: 'választási siker', voters: 'a választói közép követése',
};

/** válságmutató 0…1 az elégedettségből, a munkanélküliségből és az inflációból */
export const crisisOf = (c: Country): number => clamp(0.6 * clamp((46 - c.satisfaction) / 22, 0, 1) + 0.25 * clamp((c.eco.unemp - 0.07) / 0.1, 0, 1) + 0.15 * clamp((c.eco.infl - 0.06) / 0.14, 0, 1), 0, 1);
export const elected = (c: Country): boolean => c.inst.lower.elected && c.inst.electoral.kind !== 'none' && c.inst.system !== 'oneparty';
const lump = (p: LightParty): boolean => p.id === 'EGYEB' || p.id === 'NEMZ' || /^(Other|Independent)/i.test(p.name);

export interface Gov { dem: number; law: number; pop: number; share: number; tenure: number; names: string; party: boolean; /** a kitalált kormányfő személyéből eredő eltérés szöveges oka és előjeles nagysága (elite.ts: hogBlend) */ hog?: string; hd?: number }
/** A kormányoldal elkötelezettsége (mandátumokkal súlyozva), mandátumaránya és megszakítás nélküli hivatali ideje években. */
export function govOf(w: World, c: Country): Gov {
  const P = c.pol!, { E, L } = scores(P.i), self = { dem: clamp((E - 0.08) / 1.1, 0, 1), law: clamp((L - 0.08) / 1.1, 0, 1), pop: 0.4, share: 1, tenure: (w.day - c.govSince) / 365, names: 'a vezetés', party: false };
  if (P.junta || !elected(c)) { // nem választott vezetés: az állampárt elkötelezettsége számít, ha van; különben a rendszer önmagát tartja fenn
    const rp = c.inst.system === 'oneparty' && !P.junta ? [...c.parties].filter((p) => p.ideo).sort((a, b) => b.seats - a.seats)[0] : undefined;
    return rp ? { ...self, dem: rp.ideo!.v[D.dem], law: rp.ideo!.v[D.law], pop: rp.ideo!.v[D.pop], names: rp.short, party: true } : self;
  }
  let s = 0, d = 0, l = 0, p = 0, tot = 0; const nm: string[] = [];
  if (c.id === w.focus) {
    const n = w.nation, g = n.government; if (!g) return self;
    const seats: Record<string, number> = {}; for (const m of n.mps) if (!m.vacant) { seats[m.party] = (seats[m.party] ?? 0) + 1; tot++; }
    for (const id of g.parties) { const q = n.parties.find((x) => x.id === id), k = seats[id] ?? 0; if (!q?.ideo) continue; s += k; d += k * q.ideo.v[D.dem]; l += k * q.ideo.v[D.law]; p += k * q.ideo.v[D.pop]; nm.push(q.short); }
    if (!s) return self; return { dem: d / s, law: l / s, pop: p / s, share: s / Math.max(1, tot), tenure: (w.day - (n.effect.leadSince ?? g.since)) / 365, names: nm.join(', '), party: true };
  }
  for (const q of c.parties) { tot += q.seats; if (!q.inGov || !q.ideo) continue; const k = Math.max(1, q.seats); s += k; d += k * q.ideo.v[D.dem]; l += k * q.ideo.v[D.law]; p += k * q.ideo.v[D.pop]; nm.push(q.short); }
  if (!s) return self; return hogBlend(c, { dem: d / s, law: l / s, pop: p / s, share: s / Math.max(1, tot), tenure: self.tenure, names: nm.slice(0, 3).join(', '), party: true });
}
/** A választási verseny torzulása a hivatalban lévők javára: tisztességes választásnál 1, egyenlőtlen feltételeknél nagyobb szorzó. */
export function tilt(c: Country): number { const P = c.pol; if (!P || P.tr?.k === 'opening') return 1; return dexp(1.5 * clamp(0.62 - P.i[I.elect], 0, 0.62) + 0.6 * clamp(0.5 - P.i[I.press], 0, 0.5)); }
/** Diktatúrában a választás nem valódi verseny: a hatalom nem ezen dől el (amíg megnyitás nem történik). */
/** A kormány felelősségre vonása a közhangulatért: szűk nyilvánosságban az elégedetlenség kevésbé csapódik le a hivatalban lévőkön. Szabad sajtónál 1. */
export const blame = (c: Country): number => (c.pol ? 0.45 + 0.55 * clamp(c.pol.i[I.press] / 0.6, 0, 1) : 1);
/** a kormányzás kopása: ahol a nyilvánosság nem szabad, a kormány hibái lassabban érnek el a választókhoz */
export const wear = (c: Country): number => (c.pol ? 0.4 + 0.6 * clamp(c.pol.i[I.press] / 0.6, 0, 1) : 1);
export const noContest = (c: Country): boolean => !!c.pol && c.pol.regime >= 4 && c.pol.tr?.k !== 'opening';
/** a puccs esélyének szorzója: megszilárdult demokráciában nagyon ritka */
export const coupFactor = (c: Country): number => (!c.pol ? 1 : c.pol.junta ? 0 : c.pol.regime === 0 ? 0.04 : c.pol.regime === 1 ? 0.35 : 1);

/**
 * A polgári kormányzás hirtelen összeomlásának havi esélye választási demokráciában és hibrid rendszerben (a liberális demokráciában is, ahol az intézmények és a jövedelem miatt elenyésző), az okokkal együtt.
 * Mérce: a dokumentált 1990–2025-ös idősorban (V-Dem v16, a játék besorolásával) az ilyen rendszerek évente 1,16% eséllyel romlottak egy év alatt legalább két osztályt (22 eset 1891 országévből).
 * A kockázat a forrás kereszttáblája szerint (a megelőző év állapota; a jövedelem a mai egy főre jutó GDP, közelítés):
 *  – 12 000 dollár felett 431 országévből egy eset sem; 1500 dollár alatt 3,1%, 1500 és 12 000 dollár között 0,8–1,3% évente;
 *  – 12 000 dollár alatt a végrehajtó hatalom gyenge vagy közepes korlátai mellett 2,2% (21/937), erős korlátok (0,73 felett) mellett 0,2% (1/523); a választások tisztasága szerint
 *    az alsó harmadban 2,0%, a felsőben (0,66 felett) 0,3%;
 *  – a legutóbbi törés (osztályváltás vagy összeomlás) óta eltelt idő hatása az előző kettő mellett mérsékelt: gyenge korlátoknál öt éven belül 2,5%, tizenöt év után 1,6%.
 * A tényezők ezért külön, mérsékelt szorzók; a korábbi, egymással összefüggő tényezőket összeszorzó változat ugyanazt a gyengeséget többször számolta, és az eseményeket néhány országra sűrítette.
 * A kiváltó ok a szimuláció állapota: a stabilitás az intézményi bizalomból következő szint (stabBase) alá esik. Ezt a világmodellben az elégedetlenség, az elszabadult infláció és a háború
 * okozza. A stabilitás abszolút szintje nem kiváltó ok: az a bizalmon keresztül a jövedelemmel együtt mozog, a tartósan alacsony szint tehát állapot, nem esemény (a jövedelem hatása külön
 * tényező). Kvóta nincs. A hadsereg hűsége (ahol van hatalmi kör) a hívó oldalon szoroz.
 * A forrásban nem szereplő, becsült mutatójú országokra (22 törpeállam) a szabály nem vonatkozik: rájuk nincs dokumentált alap.
 */
export function fragile(w: World, c: Country): { h: number; why: string[] } {
  const P = c.pol; if (!P || P.src !== 'vdem' || P.junta || P.tr || P.unel || P.regime > 2) return { h: 0, why: [] };
  const usual = stabBase(c), crisis = clamp((usual - c.stability - 0.01) / 0.05, 0, 1.5); if (crisis <= 0) return { h: 0, why: [] };
  // az ellensúlyok közül az erősebbik véd: a forrásban a kockázat ott nagy, ahol a végrehajtó hatalom korlátai és a választások tisztasága egyaránt gyenge
  const past = vdemPast(c.id, w.start), el = (w.day - w.start) / 365.25, m = Math.max(P.i[I.checks], P.i[I.elect]);
  const age = P.since > w.start ? (w.day - P.since) / 365.25 : past.age + el, bd = c.lever.coup !== undefined ? (w.day - c.lever.coup) / 365.25 : past.bd + el, t = Math.min(age, bd);
  // egy főre jutó GDP a kezdőnap névleges dollárján, a reálnövekedéssel továbbvezetve (a mérce is névleges dollárban készült; az eco.real vásárlóerő-paritásos, ezért kell az átváltás)
  const gdp = (1000 * (P.xr ?? c.eco.gdp / Math.max(1e-9, c.eco.real)) * c.eco.real) / Math.max(0.001, c.demo.pop), x = Math.log10(Math.max(100, gdp) / 1000);
  // jövedelem: 1200 dollár alatt 2,2; 1600 és 10 000 dollár között 1; 14 000 dollárnál 0,1; 28 000 dollár felett 0,02
  const inc = x <= 0.08 ? 2.2 : x <= 0.2 ? 2.2 - (1.2 * (x - 0.08)) / 0.12 : x <= 1 ? 1 : x <= 1.15 ? 1 - (0.9 * (x - 1)) / 0.15 : Math.max(0.02, 0.1 - (0.08 * (x - 1.15)) / 0.3);
  const weak = clamp((0.8 - m) / 0.15, 0.08, 1.5), hist = 1 + 1.2 * Math.exp(-t / 7);
  const why = [`megingott stabilitás (${Math.round(c.stability * 100)}/100; az intézményi bizalomból következő szint ${Math.round(usual * 100)}/100)`];
  if (c.satisfaction < 48) why.push(`elégedetlenség (${Math.round(c.satisfaction)}/100)`); if (c.eco.infl > 0.15) why.push(`elszabadult infláció (${Math.round(c.eco.infl * 100)}%)`); if (w.wars.some((x) => x.a === c.id || x.b === c.id)) why.push('háború');
  const guards = `(alkotmányos fékek és ellensúlyok ${Math.round(P.i[I.checks] * 100)}/100, a választások tisztasága ${Math.round(P.i[I.elect] * 100)}/100)`; // a mutatók a felületen is ezen a néven szerepelnek
  if (weak > 1) why.push(`gyenge intézményi ellensúlyok ${guards}`);
  if (t < 10) why.push(bd <= age ? `${Math.max(1, Math.round(bd))} éve már történt hatalomátvétel vagy összeomlás` : `a rendszer besorolása ${Math.max(1, Math.round(age))} éve változott, nem szilárdult meg`);
  if (inc > 1.5) why.push(`alacsony jövedelem (egy főre jutó GDP ${Math.round(gdp / 10) * 10} dollár)`);
  if (why.length < 2) why.push(`az intézményi ellensúlyok nem zárják ki ${guards}`);
  return { h: Math.min(FRAGILE_MAX, FRAGILE * crisis * inc * weak * hist), why: why.slice(0, 5) };
}
/** a hirtelen összeomlás havi alapesélye egységnyi válság, közepes jövedelem, átlagos ellensúlyok és megszilárdult rendszer mellett (a dokumentált gyakorisághoz mért állandó: lásd fragile) */
export const FRAGILE = 0.007;
/** A havi esély felső korlátja (évente mintegy 13%). A dokumentált kereszttábla legmagasabb cellája évi 5,7%; ennek a kétszeresénél nagyobb egyedi esélyre nincs dokumentált alap.
 * A korábbi, évi 30%-os korlát mellett a tartós válságban induló, szegény, gyenge ellensúlyú országokban (Nigéria, Ukrajna) a hatalomátvétel az első években szinte minden futásban
 * bekövetkezett: a tényezők szorzata ott hónapról hónapra a korláton állt. */
export const FRAGILE_MAX = 0.012;
/** a stabilitás szerkezeti szintje: az intézményi bizalomból következő érték, amely körül a havi képlet (world/diplomacy.ts) mozog; az ettől való elmaradás az akut válság mértéke */
export const stabBase = (c: Country): number => 0.22 + 0.72 * c.eco.trust;
/** a névleges és a vásárlóerő-paritásos GDP aránya az első havi lépéskor rögzül (Polity.xr): ezzel váltja a fragile a jövedelmet a kezdőnap névleges dollárjára */
export function noteXr(c: Country): void { const P = c.pol; if (P && P.xr === undefined) P.xr = Math.round((1e4 * c.eco.gdp) / Math.max(1e-9, c.eco.real)) / 1e4; }

export const add = (P: Polity, why: string, k: number, d: number): void => { if (!d) return; const b = P.i[k]; P.i[k] = ci(b + d); ((P.cum ??= {})[why] ??= new Array<number>(NI).fill(0))[k] += P.i[k] - b; };
export const lift = (P: Polity, why: string, k: number, to: number): void => { if (P.i[k] < to) add(P, why, k, to - P.i[k]); };
const cut = (P: Polity, why: string, k: number, f: number): void => add(P, why, k, P.i[k] * (f - 1));
const MINOR = new Set(['drive-', 'drive+', 'stall', 'newparty', 'inparl', 'reshuffle', 'protest', 'stab', 'stabok', 'stabfail']);
export function logEv(w: World, c: Country, e: Omit<PolityEvent, 'd'>, weight = 0.5, tone = 0): void {
  const P = c.pol!; P.log.push({ d: w.day, ...e });
  // a napló két rétege: a gyakori, kisebb súlyú bejegyzésekből (átalakítási kísérletek, új pártok) a legutóbbi 14 marad meg, hogy ne szorítsák ki a ritka fordulatokat
  if (MINOR.has(e.k)) { let n = 0; for (const x of P.log) if (MINOR.has(x.k)) n++; if (n > 14) P.log.splice(P.log.findIndex((x) => MINOR.has(x.k)), 1); }
  if (P.log.length > 40) P.log.splice(0, P.log.length - 40); (P.last ??= {})[e.k] = w.day;
  const wt = c.id === w.focus ? 0.9 : clamp(weight * (0.5 + 0.9 * wOf(w, c)), 0.2, 0.95);
  if (wt > 0.34 || c.id === w.focus) news(w, { topic: c.id === w.focus ? 'politics' : 'world', w: wt, title: e.t, body: `${e.why.length ? 'Okok: ' + e.why.join('; ') + '. ' : ''}${e.fx.length ? 'Következmények: ' + e.fx.join('; ') + '.' : ''} (Szimulált esemény.)`, country: c.id, tone });
}
const wOf = (w: World, c: Country): number => clamp(0.1 + 0.07 * Math.log(1 + c.eco.gdp / 60), 0.1, 0.9) + (c.orgs.includes('EU') && w.countries[w.focus]?.orgs.includes('EU') ? 0.12 : 0);
export const since = (P: Polity, k: string, day: number): number => day - (P.last?.[k] ?? -99999);
const fresh = (r: Rng, c: Country): string => makeName(r, poolOf(c.id, ROW.get(c.id)?.sub), r.bool(0.25) ? 1 : 0);
export { add as addInd, lift as liftInd, cut as cutInd, fresh as freshName, elected as isElected }; // az alkotmányos réteg (constitution.ts) ugyanezekkel a segédekkel dolgozik

/** Mely okok mozdították el leginkább a mutatókat a legutóbbi besorolásváltás óta. */
function whyOf(P: Polity, dir: number, names: string): string[] {
  const out: { t: string; v: number }[] = [];
  for (const [k, a] of Object.entries(P.cum ?? {})) {
    let v = 0; const parts: [number, number][] = []; a.forEach((x, j) => { const s = j === I.corr ? -x : x; if (s * dir > 0.012) { v += s * dir; parts.push([j, x]); } });
    if (v < 0.03) continue; parts.sort((x, y) => Math.abs(y[1]) - Math.abs(x[1]));
    out.push({ v, t: `${DRIVERS[k] ?? k}${k.startsWith('gov') ? ` (${names})` : ''}: ${parts.slice(0, 3).map(([j, x]) => `${IND[INDS[j]].short.toLowerCase()} ${fmtDelta(x)}`).join(', ')}` });
  }
  if (!out.length) return [dir > 0 ? 'lassú, több tényezőre visszavezethető javulás a besorolási határ közelében' : 'lassú, több tényezőre visszavezethető romlás a besorolási határ közelében'];
  return out.sort((a, b) => b.v - a.v).slice(0, 3).map((x) => x.t);
}

/** A rezsim besorolásának frissítése; a váltáshoz a határt négy hónapon át át kell lépni. */
function reclass(w: World, c: Country, g: Gov): void {
  // tehetetlenség: javuló besorolás csak akkor, ha a mutatók a határt kis ráhagyással is átlépik; romló csak akkor, ha kis engedménnyel is alatta maradnak; és a helyzetnek fél évig fenn kell állnia
  // A frissen megváltozott besorolás visszaváltásához egyértelműbb jel kell: a ráhagyás a váltás utáni öt évben nagyobb, és fokozatosan csökken a szokásos értékre.
  // (Enélkül a határ közelében ingadozó mutatójú országok besorolása néhány évente oda-vissza váltott.)
  const P = c.pol!, fresh = P.hist.length ? clamp(1 - (w.day - P.since) / 1826, 0, 1) : 0, mg = 0.025 + 0.025 * fresh;
  const sh = (m: number): number[] => P.i.map((v, k) => clamp(k === I.corr ? v : v + m, 0, 1)), strict = classify(sh(-mg), !!P.unel), loose = classify(sh(mg), !!P.unel);
  const now = strict < P.regime ? strict : loose > P.regime ? loose : P.regime;
  if (now === P.regime) { delete P.pend; return; }
  P.pend = P.pend && P.pend[0] === now ? [now, P.pend[1] + 1] : [now, 1];
  if (P.pend[1] < 6 && Math.abs(now - P.regime) < 2) return;
  const from = P.regime, down = now > from, why = whyOf(P, down ? -1 : 1, g.names), fx: string[] = [];
  if (g.hog && (g.hd ?? 0) * (down ? -1 : 1) > 0) why.push(g.hog); // a kormányfő személye is ok, ha az eltérése a változás irányába mutat
  P.regime = now; P.hist.push([w.day, from, now]); P.since = w.day; delete P.pend; P.cum = {};
  // következmények: befektetői bizalom, stabilitás, a demokráciák viszonya az országhoz
  const step = Math.abs(now - from);
  if (down) { addShock(w, 'confidence', -0.025 * step, 18, c.id, 'rezsim'); if (!isDem(now)) addShock(w, 'premium', 0.003 * step, 30, c.id, 'rezsim'); fx.push('romlik a befektetői bizalom'); }
  else { addShock(w, 'confidence', 0.02 * step, 24, c.id, 'rezsim'); fx.push('javul a befektetői bizalom'); }
  if (c.id !== w.focus) { const f = w.countries[w.focus]?.pol; if (f && isDem(f.regime)) { const k = relKey(w.focus, c.id); w.rel[k] = clamp((w.rel[k] ?? 0) + (down ? -5 : 4) * step, -100, 100); fx.push(down ? 'hűvösebb viszony a demokráciákkal' : 'javuló viszony a demokráciákkal'); } }
  if (c.orgs.includes('EU') && isDem(from) && !isDem(now)) fx.push('az uniós intézmények jogállamisági vitát kezdenek');
  if (isDem(now) && !isDem(from)) { fx.push('a választások ismét érdemi téttel bírnak'); c.stability = clamp(c.stability + 0.02, 0.03, 0.98); }
  logEv(w, c, { k: down ? 'down' : 'up', t: `${cap(NM(c.id))}: ${REGIMES[from].name} helyett ${REGIMES[now].name}`, why, fx, from, to: now }, 0.75, down ? -0.5 : 0.5);
}

/** Megnyitás: szabadabb verseny és jogok, alapító választás kiírása. `kind`: opening (válság vagy felülről indított reform), pact (a vezetés és az ellenzék megegyezése), restore (a hadsereg átadja a hatalmat), revolt (tüntetések). */
export function openUp(w: World, c: Country, r: Rng, kind: 'opening' | 'restore' | 'revolt' | 'pact', why: string[]): void {
  const P = c.pol!, wasParty = c.inst.system === 'oneparty';
  // a megnyitás minősége az állam működőképességétől és a civil társadalomtól függ: összeomlott országban csak törékeny, egyenlőtlen verseny jön létre
  const q = clamp(0.5 + 0.5 * c.stability + 0.3 * P.i[I.civil], 0.6, 1);
  // a hatalmat átadó katonai vezetés a korábbi állapotot állítja vissza; ennél szabadabb verseny csak akkor jön létre, ha tiltakozás és szervezett civil társadalom kényszeríti ki
  const pre = kind === 'restore' ? P.pre : undefined, m = kind === 'restore' ? clamp(0.25 + 0.8 * P.mob + 0.5 * P.i[I.civil], 0.25, 1) : 1, preDem = !!pre && classify(pre) <= 2;
  // a megegyezéses átmenetben a szabályokat a két oldal közösen rögzíti: a verseny feltételei jobbak, mint az összeomlás vagy az egyoldalú megnyitás után
  const to = (k: number, base: number): number => Math.max(base * q * m * (kind === 'pact' ? 1.12 : 1), pre ? 0.9 * pre[k] : 0);
  lift(P, kind, I.opp, to(I.opp, 0.56)); lift(P, kind, I.press, to(I.press, 0.52)); lift(P, kind, I.elect, to(I.elect, 0.52)); lift(P, kind, I.rights, to(I.rights, 0.52)); lift(P, kind, I.civil, to(I.civil, 0.45)); lift(P, kind, I.parl, to(I.parl, 0.42)); lift(P, kind, I.checks, to(I.checks, 0.36));
  if (pre) { lift(P, kind, I.courts, 0.9 * pre[I.courts]); lift(P, kind, I.auton, 0.9 * pre[I.auton]); } else { add(P, kind, I.courts, 0.05 * q); add(P, kind, I.auton, 0.05 * q); }
  // Az államforma külön változó. Ha a megnyitást tömegmozgalom kényszeríti ki ott, ahol addig az uralkodó vagy a vallási vezetés kormányzott, a régi államforma megszűnik:
  // köztársaság jön létre. Felülről indított megnyitásnál és a polgári kormányzás visszaállításánál az államforma marad, a kormányzás kerül alkotmányos, választott keretek közé.
  const ruled = c.inst.system === 'absolute' || c.inst.system === 'theocratic' || !!P.unel || !elected(c), fxForm: string[] = [];
  if (kind === 'revolt' && P.form !== 'republic' && ruled && c.id !== 'VAT') { fxForm.push(`megszűnik a ${P.form === 'monarchy' ? 'monarchia' : 'teokratikus államrend'}: az államforma köztársaság lesz`); P.f0 ??= P.form; P.fd = w.day; P.form = 'republic'; if (c.inst.system === 'theocratic' || c.inst.system === 'monarchy') c.inst.system = 'parliamentary'; }
  else if (P.form === 'monarchy' && ruled) fxForm.push('az uralkodó marad, a kormányzás alkotmányos keretek közé kerül (az államforma nem változik)');
  P.tr = { k: 'opening', until: w.day + 1100 }; delete P.junta; delete P.unel; delete P.pre; P.mob *= 0.4;
  if (!elected(c)) { // választott törvényhozás jön létre. A kormányforma ott válik parlamentárissá (monarchiában alkotmányos monarchiává), ahol addig nem volt választott végrehajtó
    // hatalmat feltételező forma (állampárt, uralkodói vagy vallási vezetés, ideiglenes vezetés); az elnöki és a félelnöki forma megmarad, csak a verseny nyílik meg
    const s0 = c.inst.system; c.inst.system = P.form === 'monarchy' ? 'monarchy' : s0 === 'presidential' || s0 === 'semipresidential' ? s0 : 'parliamentary'; c.inst.lower.elected = true;
    if (c.inst.electoral.kind === 'none') c.inst.electoral = { kind: 'pr', formula: 'dhondt', threshold: 0.04, smcSeats: 0, listSeats: c.inst.lower.seats, winnerCompensation: false };
    if (!c.inst.lower.termMonths) c.inst.lower.termMonths = 48;
  }
  // a régi hatalom pártja megmarad, mellé demokratikus ellenzék szerveződik (kitalált pártok)
  const key = c.id + '/open' + c.govNo, old = [...c.parties].filter((p) => !lump(p)).sort((a, b) => b.seats - a.seats)[0];
  for (const p of c.parties) p.inGov = p === old && (kind === 'opening' || kind === 'pact');
  if (old) P.og = [old.id]; else delete P.og; // a régi hatalom pártja: ha az alapító választást is ő nyeri, nincs „új többség” (constitution.ts: parliamentQ)
  if (old?.ideo && (wasParty || kind !== 'restore')) { old.ideo.v[D.dem] = c01(old.ideo.v[D.dem] + 0.15); old.ideo.v[D.comp] = c01(old.ideo.v[D.comp] + 0.1); }
  // az új erők demokratikus és jogállami elkötelezettsége a társadalmi háttértől függ (a részvétel iránti igény becslése a hatalmi kör modelljéből; ahol nincs ilyen adat, a korábbi rögzített szint):
  // ahol gyenge a társadalmi igény, a megnyitás után is könnyen új, egyenlőtlen versenyre épülő hatalom jön létre
  const dq = P.rc ? P.rc.soc : 0.8;
  const share = clamp(0.3 + 0.25 * (1 - c.satisfaction / 60) + 0.08 * jit(key, 1), 0.2, 0.6), mk = (id: string, name: string, short: string, color: string, sup: number, e: number, s: number, n: number): void => {
    if (c.parties.some((p) => p.name === name)) return; const v = new Array<number>(ND).fill(0.5);
    v[D.econ] = c01(e + 0.08 * jit(key + id, 0)); v[D.soc] = c01(s + 0.08 * jit(key + id, 1)); v[D.nat] = c01(n + 0.08 * jit(key + id, 2)); v[D.dem] = c01(0.56 + 0.3 * dq + 0.1 * jit(key + id, 3)); v[D.law] = c01(0.5 + 0.3 * dq + 0.12 * jit(key + id, 4)); v[D.pop] = 0.42; v[D.rad] = 0.3; v[D.comp] = 0.62; v[D.prag] = 0.55; v[D.amb] = 0.75;
    v[D.auth] = c01(0.4 * v[D.soc] + 0.25 * v[D.nat] + 0.35 * (1 - (v[D.dem] + v[D.law]) / 2));
    c.parties.push({ id: `${c.id}-d${c.govNo}${id}`, name, short, color, seats: 0, support: sup, inGov: false, documented: false, ideo: { v, s: 'e'.repeat(ND), ref: 'a szimulációban, a megnyitáskor alakult párt', v0: [...v], hist: [snapIdeo(w.day, v)], log: [{ d: w.day, k: 'founded', t: 'Megalakulás a politikai megnyitáskor' }], lab: label(v) } });
  };
  // ahol a hatalomátvétel előtt is valódi pártverseny volt, a régi pártok térnek vissza; másutt új ellenzék szerveződik
  if (!preDem) { mk('a', 'Demokratikus Fórum', 'DF', '#4fb3a1', share * 0.6, 0.55, 0.42, 0.4); mk('b', 'Szociális Megújulás', 'SZM', '#d4688f', share * 0.4, 0.32, 0.45, 0.45); }
  const s = c.parties.reduce((a, p) => a + p.support, 0) || 1; for (const p of c.parties) p.support /= s;
  c.nextElection = w.day + 300 + r.int(0, 120); c.stability = clamp(c.stability - 0.04, 0.03, 0.98); c.satisfaction = clamp(c.satisfaction + 6, 5, 90);
  const title = kind === 'restore' ? `${cap(NM(c.id))}: a katonai vezetés átadja a hatalmat, választást írnak ki` : kind === 'revolt' ? `Tömegtüntetések után megnyílik a politikai verseny ${inCountry(NM(c.id))}` : kind === 'pact' ? `Megegyezéses átmenet ${inCountry(NM(c.id))}: a vezetés és az ellenzék megállapodott a szabad választásról` : `Politikai megnyitás ${inCountry(NM(c.id))}: többpárti választást írnak ki`;
  logEv(w, c, { k: kind, t: title, why, fx: [...fxForm, 'szabadabb sajtó és ellenzéki működés', 'alapító választás egy éven belül', 'az átmenet kimenetele a választáson és az új kormány elkötelezettségén múlik'] }, 0.8, 0.4);
  courtAfterOpen(w, c, r, kind, why); // a hatalmi kör: a megbuktatott vezetés távozik, a megegyezéses megnyitás után a régi vezetés az alapító választásig marad
}
/** Katonai hatalomátvétel következménye az intézményekre (a kiváltó feltétel a világmodellben a tartósan összeomlott stabilitás, a hatalmi körben a hűtlen hadsereg: court.ts militaryCoup). `why`: az okok az állapotból. */
export function onCoup(w: World, c: Country, why?: string[]): void {
  const P = c.pol; if (!P) return; P.pre = [...P.i];
  // A szorzók a dokumentált hirtelen összeomlások mutatóváltozásaihoz igazodnak (V-Dem 1990–2025, a játék besorolásával legalább két osztályt romló 23 országév):
  // a választási mutató szinte nullára esik (a szorzó mediánja 0,04; alsó–felső kvartilis 0,00–0,23), a többi mutató az adott évben keveset változik
  // (alsó kvartilis / medián: ellenzék 0,77 / 0,91; a végrehajtó hatalom korlátai 0,65 / 0,81; bíróságok 0,85 / 0,96; sajtó 0,92 / 0,97; civil szféra 0,85 / 0,97;
  // jogok 0,93 / 0,98; parlament 0,77 / 0,98). A játék szorzói e két érték között vannak; a további romlást a katonai vezetés alatt a rendes intézményi dinamika viszi.
  cut(P, 'coup', I.elect, 0.04); cut(P, 'coup', I.parl, 0.8); cut(P, 'coup', I.opp, 0.85); cut(P, 'coup', I.rights, 0.95); cut(P, 'coup', I.press, 0.94); cut(P, 'coup', I.checks, 0.73); cut(P, 'coup', I.courts, 0.9); cut(P, 'coup', I.civil, 0.9);
  P.junta = w.day; delete P.tr; for (const p of c.parties) p.inGov = false;
  logEv(w, c, { k: 'coup', t: `Katonai hatalomátvétel ${inCountry(NM(c.id))}: a hadsereg és ideiglenes kormány irányít`, why: why ?? [`összeomlott stabilitás (${Math.round(c.stability * 100)}/100)`, `tartós elégedetlenség (${Math.round(c.satisfaction)}/100)`], fx: ['felfüggesztett parlament és választások', 'szűkülő szabadságjogok'] }, 0.8, -0.7);
}
/** Az állampárt megnyitása a világmodell régi feltétele szerint (mély, tartós válság): ugyanaz az út, mint minden más megnyitás. */
export function openOneParty(w: World, c: Country, r: Rng): void { if (c.pol) openUp(w, c, r, 'opening', [`tartós gazdasági válság és elégedetlenség (${Math.round(c.satisfaction)}/100)`, 'megingott stabilitás']); }

/** Választás utáni rendszerszintű következmények egy másik országban. `stolen`: a hivatalban lévők csak a torzított feltételek miatt maradtak. */
/** Az ellenzéki választási győzelem közvetlen hatása a mutatókra (dokumentált mediánok, lásd afterElection). */
export const BREAKTHROUGH: [number, number][] = [[I.elect, 0.13], [I.auton, 0.1], [I.opp, 0.06], [I.press, 0.03], [I.checks, 0.03], [I.rights, 0.03], [I.courts, 0.02], [I.civil, 0.02], [I.parl, 0.01]];
export function afterElection(w: World, c: Country, r: Rng, o: { change: boolean; stolen: boolean; before: Record<string, number>; wasGov: string[]; /** elégedettség a választás előtt (a kormányváltás utáni bizalmi többlet nélkül) */ sat?: number }): void {
  const P = c.pol; if (!P) return;
  const founding = P.tr?.k === 'opening';
  if (founding) { delete P.tr; lift(P, 'opening', I.elect, 0.6); logEv(w, c, { k: 'founding', t: `Alapító választás ${inCountry(NM(c.id))}`, why: ['a megnyitás után kiírt első szabad választás'], fx: [o.change ? 'új erők alakítanak kormányt' : 'a korábbi vezetés pártja marad hatalmon'] }, 0.6, 0.2); }
  else if (P.unel) { /* a kormányt nem a parlament adja: a választás a kamarát változtatja meg, a kormányt nem (court.ts: palaceGov); sem ellenzéki áttörés, sem vitatott választás nem történt */ }
  else if (o.change && P.regime === 3) { P.og = [...o.wasGov];
    // az okok a választás előtti állapotból: a kormányoldal támogatottsága, a verseny torzítása (amely ennyivel növelte a hivatalban lévők szavazatait), az elégedettség és a mozgósítás
    const sup = o.wasGov.reduce((a, id) => a + (o.before[id] ?? 0), 0), tl = tilt(c), sat = o.sat ?? c.satisfaction;
    const why = [`a kormányoldal támogatottsága a választás előtt ${pct(sup, 0)} volt`, `az egyenlőtlen feltételek (a hivatalban lévők szavazatait mintegy ${Math.round(100 * (tl - 1))}%-kal növelő torzítás) sem voltak elegendők a többséghez`,
      ...(sat < 45 ? [`elégedetlenség a választás előtt (elégedettség: ${Math.round(sat)}/100)`] : []), ...(P.mob > 0.25 ? [`tiltakozó mozgósítás (${Math.round(100 * P.mob)}/100)`] : [])];
    // A hatás a dokumentált középértékek szerint: a versengő autoriter rendszerek 42 választási hatalomváltása után egy évvel a mutatók mediánja ennyivel volt magasabb, mint a
    // választás előtti évben (V-Dem v16, 1990–2025; a játék besorolásával). A korábbi, becsült értékek (ellenzék +0,06, sajtó +0,04, választások +0,06, civilek +0,03) mellett a
    // szimulációban a hatalomváltás után három évvel az index mediánja 0,05-tel nőtt, a dokumentált 0,10 helyett, és a rendszerek 31–49%-a lépett feljebb az 58% helyett.
    for (const [k, d] of BREAKTHROUGH) add(P, 'breakthrough', k, d);
    logEv(w, c, { k: 'breakthrough', t: `Ellenzéki győzelem ${inCountry(NM(c.id))} az egyenlőtlen feltételek ellenére`, why, fx: ['a rendszer sorsa az új kormány elkötelezettségén múlik'] }, 0.7, 0.4); }
  else if (o.stolen) { P.mob = clamp(P.mob + 0.35 * (0.4 + P.i[I.civil]), 0, 1);
    // a megszorongatott hatalom válasza: minél kevésbé elkötelezett és minél gyengébbek az ellensúlyok, annál inkább szűkíti a következő választás előtt a verseny terét
    const g = govOf(w, c), R = (P.i[I.courts] + P.i[I.parl] + P.i[I.checks] + P.i[I.press] + P.i[I.civil]) / 5, sev = clamp(1 - (g.dem + g.law), 0, 1) * clamp(1.1 - 1.4 * R, 0, 1) * (c.stability > 0.4 ? 1 : 0.4), fx = ['tiltakozások, erősödő mozgósítás'];
    if (sev > 0.08) { add(P, 'squeeze', I.opp, -0.09 * sev); add(P, 'squeeze', I.elect, -0.07 * sev); add(P, 'squeeze', I.press, -0.05 * sev); add(P, 'squeeze', I.civil, -0.04 * sev); fx.push('a hatalom szűkíti az ellenzék és a sajtó mozgásterét'); }
    logEv(w, c, { k: 'disputed', t: `Vitatott választás ${inCountry(NM(c.id))}`, why: ['a hivatalban lévők az egyenlőtlen feltételeknek köszönhetően maradtak hatalmon'], fx }, 0.55, -0.3); }
  courtElection(w, c, { change: o.change, founding }); // ahol a hatalom birtokosa az államfő, a kormányváltással az államfői tisztség is a győztes oldalhoz kerül
  lightAfterElection(w, c, r, o);
}

/**
 * Vesztes választás egyenlőtlen feltételek mellett: a hatalom nem mindig adja át a kormányzást. Az esély az állapotból jön: a kormányoldal elkötelezettsége,
 * az intézményi ellensúlyok, a mozgósítás, a stabilitás és a berendezkedés ideje. Igaz érték: a választást megsemmisítik, a régi kormány marad
 * (a hívó állítja vissza a parlamentet és a kormányt). Az esemény szövege országszintű, pártot és személyt nem nevez meg.
 */
export function annul(w: World, c: Country, g: Gov = govOf(w, c)): boolean {
  // `g` a távozó kormányoldal: a választási kód a mandátumok kiosztása előtt rögzíti, mert utána a `govOf` már a győztest adná vissza
  const P = c.pol; if (!P || P.regime !== 3 || P.tr || P.junta) return false;
  if (!g.party) return false;
  const x = P.i, R = (x[I.courts] + x[I.parl] + x[I.checks] + x[I.press] + x[I.civil]) / 5;
  const grip = clamp(1 - 1.1 * (g.dem + g.law), 0, 1) * clamp(1.15 - 2.2 * R - 0.6 * P.mob, 0, 1) * (c.stability > 0.35 ? 1 : 0.5) * clamp(0.5 + 0.05 * g.tenure, 0.5, 1.2);
  if (rngOf(w, 'annul').f() >= 0.75 * grip) return false;
  for (const [k, d] of [[I.elect, -0.3], [I.opp, -0.2], [I.parl, -0.15], [I.press, -0.1], [I.rights, -0.1], [I.civil, -0.06]] as [number, number][]) add(P, 'annul', k, d);
  P.mob = clamp(P.mob + 0.45 * (0.4 + x[I.civil]), 0, 1); c.stability = clamp(c.stability - 0.08, 0.03, 0.98); addShock(w, 'confidence', -0.08, 9, c.id, 'rezsim');
  logEv(w, c, { k: 'annul', t: `Megsemmisített választás ${inCountry(NM(c.id))}: a hatalom nem adja át a kormányzást`, why: ['az ellenzék az egyenlőtlen feltételek ellenére is több szavazatot kapott', `a kormányoldal gyenge demokratikus és jogállami elkötelezettsége (modellérték: ${Math.round(50 * (g.dem + g.law))}/100)`, `gyenge intézményi ellensúlyok (${Math.round(R * 100)}/100)`, ...(g.hog && (g.hd ?? 0) < 0 ? [g.hog] : [])], fx: ['a választási verseny megszűnik, szűkülnek az ellenzéki jogok', 'tömeges tiltakozás', 'romlik a befektetői bizalom'] }, 0.8, -0.7);
  return true;
}

function stepCountry(w: World, c: Country, r: Rng): void {
  const P = c.pol!, x = P.i, g = govOf(w, c), focus = c.id === w.focus, K = crisisOf(c), t = ymd(w.day);
  const R = (x[I.courts] + x[I.parl] + x[I.checks] + x[I.press] + x[I.civil]) / 5, cand = w.intl?.eu.cand[c.id], eu = c.orgs.includes('EU') ? 0.12 : cand && cand.st >= 1 ? 0.06 : 0;
  // ellenállás: a működő intézmények, az uniós tagság és a mozgósítás lassítja a leépítést, de nem zárja ki (népszerű kormánnyal szemben gyengébb)
  // kisebbségben lévő kormányoldallal szemben a törvényhozás többsége is vétószereplő: annál erősebb, minél nagyobb az ellenzéki többség és minél több valódi hatásköre van a törvényhozásnak
  // (elnöki rendszerben az elnök pártja kisebbségben is lehet; rendeletekkel kormányozhat, de az intézményi rendet a törvényhozás ellenében jóval nehezebben írja át)
  const legis = !focus && g.party && g.share < 0.5 ? (0.5 - g.share) * (0.4 + x[I.parl]) : 0;
  const resist = clamp(0.55 * R + eu + 0.25 * P.mob + legis + (c.satisfaction < 40 ? 0.06 : c.satisfaction > 58 ? -0.06 : 0), 0, 0.85), power = clamp(0.35 + 1.8 * (g.share - 0.5) + 0.02 * Math.min(g.tenure, 15), 0.15, 1.5);
  P.g = [Math.round(g.dem * 100) / 100, Math.round(g.law * 100) / 100];
  // viszonyítási alap: a kiinduló szint annak a kormányzatnak az elkötelezettsége mellett alakult ki, amely az adat évében hivatalban volt.
  // Ha a kormány azóta érdemben más (az adat éve után alakult, és az elkötelezettsége nagyon eltér attól, amit a mutatók tükröznek), a kiinduló szintből visszaszámolt érték az alap.
  if (!P.c0) { const abs = INDS.map((_, k) => clamp((P.i0[k] - 0.08) / 1.1, 0, 1)), own = INDS.map((_, k) => WD[k] * g.dem + (1 - WD[k]) * g.law), since = focus ? w.nation.government?.since ?? c.govSince : c.govSince;
    let far = 0; for (let k = 0; k < NI; k++) if (k !== I.corr) far += Math.abs(own[k] - abs[k]) / (NI - 1);
    const turned = P.y !== undefined && far > 0.2 && (focus ? ymd(since).y > P.y : (TURNED[c.id] ?? 0) > P.y && ymd(w.start).y > TURNED[c.id]);
    P.c0 = !g.party || turned ? abs : own; }
  // 1. a kormányoldal és az intézmények: gyengítés, ha a kormány kevesebb korlátot akar, mint amennyi van; helyreállítás, ha többet
  let lost = 0; const base = new Array<number>(NI).fill(0), live = !P.tr || P.tr.k !== 'emergency', band = focus ? BAND : BAND_W;
  if (live) for (let k = 0; k < NI; k++) {
    if (k === I.corr) continue;
    // A kormányoldal szándéka két mérce szerint: a kiinduló állapothoz képest (mennyivel elkötelezettebb vagy kevésbé elkötelezett, mint az a kormányzat, amely alatt a szint kialakult),
    // és önmagában (milyen szintű korlátokat fogad el egyáltalán). Leépítés csak akkor indul, ha mindkét mérce szerint kevesebb korlátot akar a meglévőnél; helyreállítás csak akkor,
    // ha mindkettő szerint többet. Így két, a meglévő szinttel egyaránt összeférő párt váltakozása nem mozgatja az intézményeket; a korlátokat el nem fogadó kormány igen.
    const own = WD[k] * g.dem + (1 - WD[k]) * g.law, rel = P.i0[k] + 1.1 * (own - P.c0[k]), abs = 0.08 + 1.1 * own;
    const want = g.party ? clamp(rel < x[k] && abs < x[k] ? Math.max(rel, abs) : rel > x[k] && abs > x[k] ? Math.min(rel, abs) : x[k], 0.04, 0.97) : x[k], gap = want - x[k]; let d = 0;
    if (gap < -band) d = ERODE[k] * (gap + band) * power * (1 - resist) * (SUPER.has(k) && g.share < 0.6 ? 0.45 : 1) * (focus && (k === I.courts || k === I.press) ? 0.6 : 1);
    else if (gap > band) d = REPAIR[k] * (!focus && SOFT.has(k) ? SOFT_UP : 1) * (gap - band) * (0.45 + 0.55 * clamp(g.share / 0.6, 0, 1.2)) * (SUPER.has(k) && g.share < 0.6 ? 0.6 : 1) * (P.tr?.k === 'opening' ? 1.5 : 1);
    base[k] = d;
  }
  // A szándékból (base) annyi valósul meg, amennyit a politikai küzdelem enged: a többi országban a változás vitatott átalakításokban megy végbe, amelyek el is bukhatnak
  // (contest.ts); a játszott országban, ahol a törvényhozás a játék része, a mutatók folyamatosan követik a kormányoldalt.
  if (live) { let C: ContestOut | null = null;
    // uralkodó által kinevezett kormány alatt (P.unel) az intézményi rendről nem a kormány pártjai döntenek: ott az irányt a hatalmi kör modellje adja (irányvonal, szigorítás,
    // felülről indított reform), a kormánypártok nem indítanak saját átalakítást
    if (!focus && g.party && !P.unel) {
      // hatalomféltő átalakítás esélye az állapotból: gyenge elkötelezettség, erő, gyenge ellenállás, fenyegetettség (zuhanó támogatottság, válság), és az, hogy van-e még mit leépíteni
      // (a korlátok iránt erősen elkötelezett kormányoldal – FIRM felett – nem fog bele; alatta az esély az elkötelezettség hiányával arányos)
      // az intézményi ellenállás négyzetesen számít: erős ellensúlyok mellett (liberális demokráciák) a kísérlet ritka, gyenge ellensúlyok mellett gyakori
      const commit = (g.dem + g.law) / 2, u = clamp((FIRM - commit) / FIRM, 0, 1), sup = c.parties.reduce((a, p) => a + (p.inGov ? p.support : 0), 0), threat = clamp((0.44 - sup) / 0.16, 0, 1);
      let lvl = 0; for (let k = 0; k < NI; k++) if (k !== I.corr) lvl += x[k] / (NI - 1);
      // alkalom: az új erőfölény csábít. A játszma során hatalomra jutott kormánynál az első években a legnagyobb (ekkor rendezkedik be). Az a kormányzat viszont, amely alatt a
      // kezdőnapi szint kialakult, fenyegetés és válság nélkül ritkán nyúl a rendhez, hiszen a fennálló rend neki felel meg; kivéve, ha a dokumentált idősor szerint a kezdőnap előtti
      // öt évben éppen leépítés zajlott (akkor a folyamat a szimulációban sem áll meg magától). Enélkül a tartósan berendezkedett, erős többségű kormányok minden játszma első éveiben
      // azonnal szűkíteni kezdtek (Szingapúr hat futásból hatban 2028 és 2032 között lett versengő autoriter rendszer).
      const start = c.govNo === 1 && !((TURNED[c.id] ?? 0) > (P.y ?? 9999)), novel = start ? clamp(-vdemTrend(c.id, w.start) / 0.06, 0, 1) : clamp(1 - g.tenure / 8, 0, 1);
      // a kezdőnapi kormánynak nincs alapértéke: aki alatt a fennálló rend kialakult, az fenyegetés, válság vagy dokumentált leépítési folyamat nélkül nem nyúl hozzá (a gyenge
      // elkötelezettség azt jelenti, hogy nem állítana helyre korlátokat, nem azt, hogy az első adandó alkalommal tovább bont). A válság csak akkor hivatkozási alap, ha valóban
      // válság van (a válságmutató 20/100 felett): a szokásos, enyhe feszültség nem az.
      const crisis = clamp((K - 0.2) / 0.6, 0, 1);
      const left = lvl / 0.6, opp = elected(c) ? OPP * u * power * (1 - resist) * (1 - resist) * ((start ? 0 : 0.03) + 0.55 * novel + 0.9 * threat + 0.5 * crisis) * clamp(left * Math.sqrt(left), 0, 1.2) : 0;
      // a kezdőnapi kormánynál a hivatali időt a kezdőnap előtti utolsó választástól számoljuk (a korábbi kormányzásról nincs egységes adat): a szöveg ezért „legalább” ennyit mond
      const ten = c.govNo === 1 ? `legalább ${Math.round(g.tenure)} éve kormányoz (a kezdőnap előtti utolsó választástól számítva)` : `${Math.round(g.tenure)} éve kormányoz`;
      const cw = commit >= 0.75 ? 'elkötelezettsége a hatalmi korlátok iránt nem feltétlen' : commit >= 0.5 ? 'csak mérsékelten elkötelezett a hatalmi korlátok iránt' : 'gyengén elkötelezett a hatalmi korlátok iránt';
      const oppWhy = [`a kormányoldal (${g.names}) ${cw} (${Math.round(100 * commit)}/100); mandátumaránya ${pct(g.share, 0)}, ${ten}`,
        threat > 0.3 ? `a támogatottsága ${pct(sup, 0)}: a hatalom megtartása forog kockán` : K > 0.4 ? `válsághelyzet (${Math.round(100 * K)}/100), amely rendkívüli lépésekre ad hivatkozási alapot` : novel > 0.3 ? (start ? `a kezdőnap előtti években már zajlott leépítés (dokumentált idősor), a folyamat folytatódik; az intézményi ellenállás ${Math.round(100 * resist)}/100` : `új erőfölény: a hivatalba lépés utáni években rendezkedik be; az intézményi ellenállás ${Math.round(100 * resist)}/100`) : `az erőviszonyok megengedik: az intézményi ellenállás ${Math.round(100 * resist)}/100`];
      // reformlendület esélye az állapotból: a kormányoldal a fennállónál erősebb korlátokat fogad el (a saját mércéje szerinti szint a mutatók felett van), valóban elkötelezett,
      // és van, ami a reform mellett szól: mozgósítás, uniós csatlakozási folyamat, a hivatalba lépés utáni évek
      const tgt = x.map((v, k) => (k === I.corr ? v : clamp(0.08 + 1.1 * (WD[k] * g.dem + (1 - WD[k]) * g.law), 0.04, 0.97))); let room = 0; for (let k = 0; k < NI; k++) room += Math.max(0, tgt[k] - x[k]) / (NI - 1);
      // friss kormány: a játszma során hatalomra jutott kormány első három éve. A kezdőnapi kormánynál a hivatali idő a legutóbbi választástól számít, ami önmagában nem jelent
      // új kormányt: ha a végrehajtó hatalom dokumentált birtokosa három évnél régebben van hivatalban, a kormány nem számít frissnek
      const ex = c.elite ? c.elite.p[(c.inst.system === 'presidential' ? c.elite.hos : c.elite.hog) ?? ''] : undefined;
      const joining = !!cand && cand.st >= 1 && !c.orgs.includes('EU'), fresh = g.tenure < 3 && !(c.govNo === 1 && !!ex?.q && (w.day - ex.since) / 365 >= 3);
      const ref = elected(c) ? REF * clamp(room / 0.25, 0, 1) * clamp((commit - 0.4) / 0.3, 0, 1) * (0.4 + 1.5 * P.mob + (joining ? 0.6 : 0) + (fresh ? 1.2 : 0)) : 0;
      const refWhy = [`a kormányoldal (${g.names}) a fennállónál erősebb korlátokat fogad el: elkötelezettsége ${Math.round(100 * commit)}/100, az intézmények átlagos szintje ${Math.round(100 * lvl)}/100`,
        P.mob > 0.25 ? `a tiltakozó mozgósítás reformot követel (${Math.round(100 * P.mob)}/100)` : joining ? 'az uniós csatlakozási folyamat feltételei' : fresh ? (c.govNo === 1 ? 'a választás utáni évek a reformok ideje' : 'új kormány: a hivatalba lépés utáni évek a reformok ideje') : `mandátumaránya ${pct(g.share, 0)}`];
      // ahol a hatalmi kör (court.ts) felülről reformot visz vagy éppen szigorít, ott a kormányoldal nem indít ezzel ellentétes átalakítást: ugyanaz a vezetés dönt mindkettőről.
      // A reform alatt a folyamatban lévő hatalomféltő átalakítás lekerül a napirendről, a leépítési szándék szünetel; szigorítás alatt a reformlendület és a helyreállítás szünetel.
      const up = !!P.rc?.ref, hard = !!P.rc?.hard && !up;
      if (up || hard) { for (let k = 0; k < NI; k++) if (up ? base[k] < 0 : base[k] > 0) base[k] = 0; if (P.cg && (up ? P.cg.dir < 0 : P.cg.dir > 0)) delete P.cg; }
      C = contest(w, c, { base, names: g.names, share: g.share, power, resist, commit, eu, hog: g.hog, hd: g.hd, opp: up ? 0 : opp, oppWhy, ref: hard ? 0 : ref, refWhy, tgt }, (e, wt, tone) => logEv(w, c, e, wt, tone)); }
    for (let k = 0; k < NI; k++) { if (k === I.corr) continue; let d = base[k] * (C ? C.mult[k] : 1) + (C ? C.extra[k] : 0);
      // a tiltakozást a szándékos leépítés váltja ki, nem a mutatók apró, irány nélküli ingadozása
      if (d < 0 && [I.press, I.courts, I.elect, I.opp, I.rights].includes(k)) lost -= d;
      d += r.n(0, 0.0022);
      add(P, d < 0 ? 'gov-' : 'gov+', k, d); } }
  // 2. civil társadalom: a jogok szűkítése visszaszorítja, a szabadság lassan erősíti
  if (x[I.rights] < x[I.civil] - 0.15) add(P, 'repress', I.civil, -0.004); else if (x[I.rights] > x[I.civil] + 0.2 && isDem(P.regime)) add(P, 'civil', I.civil, 0.002);
  // 3. korrupció: a kiinduló szinthez képest az ellenőrző intézmények gyengülésével és a hosszú kormányzással nő
  { const c0 = (P.i0[I.courts] + P.i0[I.press] + P.i0[I.auton]) / 3, c1 = (x[I.courts] + x[I.press] + x[I.auton]) / 3, an = focus ? (w.nation.policy.anticorr ?? 0) - (w.nation.effect['pl0:anticorr'] ?? w.nation.policy.anticorr ?? 0) : 0;
    const target = clamp(P.i0[I.corr] + 0.6 * (c0 - c1) + 0.006 * Math.max(0, g.tenure - 8) - 0.03 * an, 0.02, 0.95), d = 0.02 * (target - x[I.corr]); add(P, d > 0 ? (c0 - c1 > 0.03 ? 'gov-' : 'tenure') : an > 0 ? 'clean' : 'gov+', I.corr, d); }
  // 4. a játszott ország törvényei: a bíróságokról és a közmédiáról szóló módosítás közvetlenül is hat
  if (focus) { const n = w.nation; for (const [pol, k, f] of [['courts', I.courts, 0.03], ['media', I.press, 0.025]] as [string, number, number][]) { const key = 'pl:' + pol, now = n.policy[pol] ?? 0, was = n.effect[key]; if (was === undefined) { n.effect[key] = now; if (pol === 'courts') n.effect['pl0:anticorr'] = n.policy.anticorr ?? 0; } else if (now !== was) { add(P, 'law', k, f * (now - was)); if (pol === 'courts') add(P, 'law', I.checks, 0.012 * (now - was)); n.effect[key] = now; } } }
  // 5. mozgósítás: a gyors leépülés és a válság tiltakozást vált ki, ha van, aki szervezze
  P.mob = clamp(P.mob + 4 * lost * (0.3 + x[I.civil]) + 0.02 * K * (0.3 + x[I.civil]) - 0.07 * P.mob, 0, 1);
  if (!focus && P.mob > 0.2) for (const p of c.parties) if (p.inGov) p.support *= dexp(-0.012 * P.mob);
  // 6. fordulópontok: az esélyt az állapot adja
  if (!focus) turning(w, c, r, g, K, resist);
  stepConstitution(w, c); // 7. alkotmányos réteg: államforma és kormányforma (constitution.ts)
  if (P.tr && w.day > P.tr.until) delete P.tr;
  reclass(w, c, g);
  if (t.m === 1) { P.ser.push(snapIdeo(w.day, x)); if (P.ser.length > 90) P.ser.shift(); }
}

function turning(w: World, c: Country, r: Rng, g: Gov, K: number, resist: number): void {
  const P = c.pol!, x = P.i, name = NM(c.id), sat = Math.round(c.satisfaction);
  // a) a hatalmi kör (court.ts): ahol a végrehajtó hatalom nem szabad versenyben dől el, a fordulópontokat a hatalmi tömbök hűsége, a vezetés szorítása, a mozgósítás és a társadalmi változás adja –
  //    a katonai vezetés visszavonulása vagy berendezkedése, tiltakozási hullám, megtorlás, engedmény, megnyitás (válság, megegyezés vagy tüntetések nyomán), palotaforradalom, tisztogatás,
  //    reformfolyamat és visszafordítása, vezetőváltás és utódlási válság. Ha ebben a hónapban nagy fordulat történt, más fordulópont már nem következik.
  if (stepCourt(w, c, g, K)) return;
  if (P.junta || P.tr) return;
  // a2) alkotmányreform uralkodói kormányzás alatt: nem az idő hozza el, hanem a nyomás. Ha a verseny a mutatók szerint szabad és a választott kormányoldal elkötelezett,
  //     a reform ügyét a tiltakozó mozgósítás, a tartós elégedetlenség és az utódlás utáni enyhülés viszi előre; nyomás nélkül lekerül a napirendről.
  //     Nincs benne véletlen: 36 „nyomáshónap” kell hozzá (erős tiltakozás mellett nagyjából három év, enyhébb válságban jóval több). Az államforma marad.
  //     A hatalmi kör felől is érkezik nyomás: az ellenzéki parlamenti többség (a választás a kamarát változtatja meg, a kormányt nem) és a felülről indított reformfolyamat.
  if (P.unel && elected(c) && g.party) {
    const ch = (P.rc?.ch ?? 0) > 0.5, ok = classify(x) <= 1 && (g.dem + g.law) / 2 >= 0.6, push = ok ? Math.min(1.5, 2.5 * Math.max(0, P.mob - 0.1) + Math.max(0, (42 - c.satisfaction) / 30) + (since(P, 'thaw', w.day) < 1500 ? 0.5 : 0) + (ch && c.satisfaction < 50 ? 0.2 : 0) + (P.rc?.ref ? 0.2 : 0)) : 0;
    P.rf = Math.max(0, (P.rf ?? 0) + (push > 0 ? push : -0.5));
    if (ok && P.rf >= 36) { delete P.unel; delete P.rf; add(P, 'reform', I.parl, 0.06); add(P, 'reform', I.checks, 0.04); if (c.inst.system === 'absolute') c.inst.system = 'monarchy';
      logEv(w, c, { k: 'reform', t: `Alkotmányreform ${inCountry(name)}: a kormány ezentúl a választott parlamentnek felel`, why: [P.mob > 0.25 ? 'tartós tiltakozások követelik a parlamentnek felelős kormányt' : since(P, 'thaw', w.day) < 1500 ? 'az utódlás utáni enyhülés megnyitotta az utat' : P.rc?.ref ? 'a felülről indított reformfolyamat napirendre vette' : ch && c.satisfaction >= 42 ? 'az ellenzéki parlamenti többség követeli a parlamentnek felelős kormányt' : `tartós elégedetlenség (${sat}/100)`, `a verseny a mutatók szerint szabad (választások tisztasága ${Math.round(x[I.elect] * 100)}/100, ellenzéki jogok ${Math.round(x[I.opp] * 100)}/100)`, `a kormányoldal (${g.names}) elkötelezett a parlamenti kormányzás mellett`], fx: [P.form === 'monarchy' ? 'az uralkodó szerepe jelképessé válik; az államforma monarchia marad' : 'a végrehajtó hatalom választott testületnek felel; az államforma nem változik', 'a rezsimbesorolás ezentúl csak a tíz mutatótól függ'] }, 0.7, 0.5); return; }
    if (!P.rf) delete P.rf;
  }
  // f) rendkívüli jogrend: gyengén elkötelezett, vereség előtt álló kormány, ha az intézmények nem állják útját
  if (elected(c) && g.party && P.regime >= 1 && P.regime <= 3 && since(P, 'emergency', w.day) > 4000) {
    const commit = (g.dem + g.law) / 2, sup = c.parties.reduce((a, p) => a + (p.inGov ? p.support : 0), 0), left = c.nextElection - w.day;
    if (commit < 0.38 && resist < 0.5 && sup < 0.42 && left > 20 && left < 400 && r.f() < 0.035 * ((0.38 - commit) / 0.38) * ((0.5 - resist) / 0.5)) {
      for (const [k, d] of [[I.elect, -0.22], [I.parl, -0.18], [I.rights, -0.1], [I.opp, -0.12], [I.press, -0.08]] as [number, number][]) add(P, 'emergency', k, d);
      c.nextElection += 540; P.tr = { k: 'emergency', until: w.day + 540 }; P.mob = clamp(P.mob + 0.3, 0, 1); c.stability = clamp(c.stability - 0.05, 0.03, 0.98);
      logEv(w, c, { k: 'emergency', t: `Rendkívüli jogrend ${inCountry(name)}: elhalasztják a választást`, why: [`a kormányoldal (${g.names}) támogatottsága ${Math.round(sup * 100)}%-ra esett a választás előtt`, 'gyenge intézményi ellensúlyok'], fx: ['a választás másfél évvel később lesz', 'rendeleti kormányzás, szűkülő ellenzéki jogok', 'tiltakozások'] }, 0.75, -0.6);
    }
  }
}

// ---- pártprofilok a többi országban ----
export const addI = (x: Ideo, why: string, k: number, d: number): void => { if (!d) return; const b = x.v[k]; x.v[k] = c01(b + d); ((x.cum ??= {})[why] ??= new Array<number>(ND).fill(0))[k] += x.v[k] - b; };
export function evI(x: Ideo, e: IdeoEvent, cap = 16): void { x.log.push(e); if (x.log.length > cap) x.log.splice(0, x.log.length - cap); }
/** A felgyűlt elmozdulás naplózása okokkal, ha egy dimenzióban elérte a küszöböt; a címke változása külön bejegyzés. */
export function flushI(x: Ideo, day: number, cap = 16): string | null {
  const cum = x.cum; let turn: string | null = null;
  if (cum) for (let k = 0; k < ND; k++) {
    let tot = 0; for (const a of Object.values(cum)) tot += a[k];
    if (Math.abs(tot) < (k < 4 ? 0.07 : k === D.prag || k === D.amb || k === D.comp ? 0.14 : 0.09)) continue;
    // okok: az elmozdulás irányába ható tényezők nagyság szerint; a legnagyobb mindig szerepel, a többi csak akkor, ha érdemi része van benne (ok nélküli bejegyzés nem készülhet)
    const same = Object.entries(cum).filter(([, a]) => a[k] * tot > 0).sort((a, b) => Math.abs(b[1][k]) - Math.abs(a[1][k]));
    const why = same.filter(([, a], n) => n === 0 || Math.abs(a[k]) > 0.2 * Math.abs(tot)).slice(0, 3).map(([d]) => DRIVERS[d] ?? d);
    const dm = DIM[DIMS[k]]; evI(x, { d: day, k: 'drift', t: `${dm.name}: ${tot > 0 ? dm.hi : dm.lo} irányba (${fmtDelta(tot)})`, why, dv: [[k, Math.round(tot * 100) / 100]] }, cap);
    for (const a of Object.values(cum)) a[k] = 0;
  }
  const lab = label(x.v);
  if (x.lab && lab !== x.lab && sideOf(lab) !== sideOf(x.lab)) { // az irányváltás a legutóbbi elmozdulások eredője: az okai azoknak az okai
    const why: string[] = []; for (const e of [...x.log].reverse()) { if (e.k === 'turn') break; for (const y of e.why ?? []) if (!/^\d{4}: /.test(y) && !why.includes(y)) why.push(y); if (why.length >= 3) break; }
    turn = `${x.lab} → ${lab}`; evI(x, { d: day, k: 'turn', t: `Irányváltás: ${turn}`, why: why.length ? why.slice(0, 3) : ['több kis elmozdulás összeadódása a címke határa közelében'] }, cap); }
  x.lab = lab;
  return turn;
}
const sideOf = (l: string): string => l.split(' ').pop() ?? l;
/** lendület: az irányváltás két év alatt, fokozatosan megy végbe */
export function momentum(x: Ideo, why: string): void { if (!x.mo || !x.mt) return; for (let k = 0; k < ND; k++) if (x.mo[k]) addI(x, why, k, x.mo[k]); if (--x.mt <= 0) { delete x.mo; delete x.mt; } }
/** A választás utáni irányváltás tartós: a stílus alapvonala is elmozdul (a lendület két év alatt viszi át a tényleges profilba). */
const shiftAnchor = (x: Ideo, mo: number[]): void => { const an = (x.an ??= [x.v0[D.rad], x.v0[D.pop]]); an[0] = clamp(an[0] + 24 * mo[D.rad], 0.05, 0.95); an[1] = clamp(an[1] + 24 * mo[D.pop], 0.05, 0.95); };
export interface Resp { rel: number; inGov: boolean; flank: number; K: number; centre: number[]; year: number; was: number; now: number }
/**
 * Választás utáni válasz. Vereség után a párt mérséklődhet (a közép felé lép), radikalizálódhat (a saját tábora felé), vagy eldöntetlen marad az irányvita;
 * hogy melyik, azt a párt pragmatizmusa, kormányzati ambíciója, radikalizmusa, a szavazók elvándorlásának iránya és a válság mélysége dönti el.
 */
export function respond(x: Ideo, o: Resp, r: Rng): { kind: 'mod' | 'rad' | 'split' | 'win' | null; ev?: IdeoEvent } {
  const v = x.v, pc = (s: number): string => `${(s * 100).toFixed(1).replace('.', ',')}%`;
  if (o.rel <= -0.18 && o.was - o.now >= 0.025) {
    x.lost = (x.lost ?? 0) + 1;
    // egyetlen, mérsékelt vereség után csak akkor vált irányt a párt, ha a jelek egyértelműek; ismételt vagy súlyos vereség után kisebb különbség is eldönti a vitát
    const margin = x.lost >= 2 || o.rel <= -0.4 ? 0.15 : 0.4;
    const sMod = v[D.prag] + 0.5 * v[D.amb] + 0.3 * v[D.comp] - 0.6 * v[D.rad] + (o.flank < 0 ? 0.35 : 0) + (x.lost >= 2 ? 0.15 : 0) + r.n(0, 0.12);
    const sRad = (1 - v[D.prag]) + 0.6 * v[D.rad] + 0.35 * v[D.pop] + (o.flank > 0 ? 0.4 : 0) + 0.35 * o.K + r.n(0, 0.12);
    // tanulság: ha a legutóbbi irányváltás után újabb vereség jött, az az irány hitelét veszti, és a másik felé billen a vita
    const learn = x.lr ? 0.3 : 0;
    const sc = clamp(-o.rel * 2, 0.3, 1), mo = new Array<number>(ND).fill(0), why = [`${o.year}: ${pc(o.was)} → ${pc(o.now)}`]; if (x.lr) why.push(x.lr > 0 ? 'a legutóbbi radikalizálódás nem hozott eredményt' : 'a legutóbbi mérséklődés nem hozott eredményt');
    if (o.flank > 0) why.push('a szavazók nagyobb része a szélsőbb versenytárshoz ment'); else if (o.flank < 0) why.push('a szavazók nagyobb része a mérsékeltebb versenytárshoz ment'); if (o.K > 0.5) why.push('mély gazdasági elégedetlenség');
    const tip = x.lr ? (x.lr > 0 ? learn : -learn) : 0;
    if (sMod + tip - sRad > margin) {
      for (const k of AXES) mo[D[k]] = (o.centre[D[k]] - v[D[k]]) * 0.35 * sc / 24; mo[D.rad] = -0.075 * sc / 24; mo[D.pop] = -0.065 * sc / 24; mo[D.comp] = 0.05 * sc / 24; mo[D.prag] = 0.04 * sc / 24;
      x.mo = mo; x.mt = 24; x.lr = -1; shiftAnchor(x, mo); const ev: IdeoEvent = { d: 0, k: 'defeat', t: 'Vereség után mérséklődés: közeledés a középhez', why: [...why, v[D.amb] > 0.6 ? 'erős kormányzati ambíció' : 'gyakorlatias vezetés'] }; return { kind: 'mod', ev };
    }
    if (sRad - tip - sMod > margin) {
      let nrm = 0; for (const k of AXES) nrm += (v[D[k]] - o.centre[D[k]]) ** 2; nrm = Math.sqrt(nrm) || 1;
      for (const k of AXES) mo[D[k]] = ((v[D[k]] - o.centre[D[k]]) / nrm) * 0.07 * sc / 24; mo[D.rad] = 0.075 * sc / 24; mo[D.pop] = 0.065 * sc / 24; mo[D.comp] = -0.05 * sc / 24; if (v[D.pop] > 0.6) mo[D.dem] = -0.02 * sc / 24;
      x.mo = mo; x.mt = 24; x.lr = 1; shiftAnchor(x, mo); const ev: IdeoEvent = { d: 0, k: 'defeat', t: 'Vereség után radikalizálódás: a saját tábor mozgósítása', why: [...why, v[D.prag] < 0.45 ? 'elvhű, alkura kevéssé hajló párt' : 'a tábor megtartása fontosabb a középnél'] }; return { kind: 'rad', ev };
    }
    return { kind: 'split', ev: { d: 0, k: 'defeat', t: 'Vereség után eldöntetlen irányvita', why } };
  }
  if (o.rel >= 0.15) { x.lost = 0; delete x.lr; if (o.inGov) { addI(x, 'win', D.prag, 0.03); addI(x, 'win', D.amb, 0.03); } if (x.mo) { delete x.mo; delete x.mt; } return { kind: 'win' }; } // győzelem után a párt nem vált tovább irányt, akármerre tartott
  if (o.rel > -0.05) x.lost = 0;
  return { kind: null };
}
/** A pártok támogatottsággal súlyozott közepe a négy tengelyen (a választói közép közelítése ott, ahol nincs részletes választói modell). */
export function centreOf(ps: { support: number; ideo?: Ideo }[]): number[] {
  const v = new Array<number>(ND).fill(0.5); let s = 0; const a = [0, 0, 0, 0];
  for (const p of ps) if (p.ideo) { s += p.support; AXES.forEach((k, j) => { a[j] += p.support * p.ideo!.v[D[k]]; }); }
  if (s > 0) AXES.forEach((k, j) => { v[D[k]] = 0.6 * (a[j] / s) + 0.2; }); return v;
}
/** Ki nyert a legtöbbet: nála szélsőbb (1) vagy mérsékeltebb (−1) versenytárs vitte-e el a szavazókat. */
export function flankOf(me: { id: string; ideo?: Ideo }, ps: { id: string; ideo?: Ideo; gain: number }[]): number {
  const top = ps.filter((p) => p.id !== me.id && p.ideo && p.gain > 0.015).sort((a, b) => b.gain - a.gain)[0]; if (!top || !me.ideo) return 0;
  const d = top.ideo!.v[D.rad] + 0.5 * extreme(top.ideo!.v) - me.ideo.v[D.rad] - 0.5 * extreme(me.ideo.v); return d > 0.08 ? 1 : d < -0.08 ? -1 : 0;
}
/** A havi sodródás közös része (minden ország pártjaira): kormányzás, válság, nyugalom, egyenlőtlen verseny, hosszú ellenzéki lét, nemzetközi feszültség. */
/** kormányon a párt hangja ennyiszer visszafogottabb a saját (ellenzéki) alapvonalánál: radikalizmus, populizmus */
export const GOV_RAD = 0.85, GOV_POP = 0.8;
export function climate(x: Ideo, o: { inGov: boolean; K: number; elect: number; R: number; E: number; share: number; tenure: number; tension: number; centre: number[] }): void {
  // A stílus alapvonala az ellenzéki állapothoz tartozik; a kormányzó párt hangja ennél visszafogottabb. A kezdőnapon kormányzó párt dokumentált értéke kormányon mért érték:
  // az alapvonala ennél magasabb (különben a modell a már kormányon mért értéket koptatná tovább, és a kezdeti kormánypártok rendre mérséklődnének, az ellenzékiek nem).
  const v = x.v, an = (x.an ??= o.inGov ? [Math.min(0.95, x.v0[D.rad] / GOV_RAD), Math.min(0.95, x.v0[D.pop] / GOV_POP)] : [x.v0[D.rad], x.v0[D.pop]]); if (x.k0 !== undefined) x.k0 += (o.K - x.k0) / 150;
  if (o.inGov) {
    // belépés a kormányba: innen számít a hatalom kísértése. A kezdőnapon már kormányzó pártnál a kormány addigi ideje is számít (a dokumentált érték már tartalmazza az addigi kopást).
    if (!x.pe) x.pe = [v[D.dem], v[D.law], x.ig === undefined && x.og === undefined ? Math.round(12 * o.tenure) : 0];
    x.ig = (x.ig ?? 0) + 1; x.og = 0; addI(x, 'gov', D.prag, 0.004 * (Math.min(0.85, x.v0[D.prag] + 0.15) - v[D.prag])); addI(x, 'gov', D.rad, -0.003 * Math.max(0, v[D.rad] - GOV_RAD * an[0]));
    // gyenge ellensúlyok mellett a hatalom kísértése: a kormányra került párt elkötelezettsége a fennálló rendszer szintje felé kopik, hacsak előbb meg nem erősíti az intézményeket
    // A kopás korlátos: a párt a kormányra lépéskori szintje és a rendszer szintje közti távolság egy részét adja fel (annál többet, minél gyengébbek az ellensúlyok, minél kevésbé
    // elkötelezett és minél inkább népre hivatkozó a párt), és ezt évek alatt éri el; nem olvad bele teljesen a rendszerbe.
    if (o.R < 0.55) { const im = clamp((o.E - 0.08) / 1.1 + 0.15, 0, 1), F = clamp(0.45 * ((0.55 - o.R) / 0.55) * (1.25 - v[D.law]) * (0.7 + 0.6 * v[D.pop]), 0, 0.8), G = (m: number): number => 1 - dexp(-m / 96), part = F * (G(x.pe[2] + x.ig) - G(x.pe[2]));
      [D.dem, D.law].forEach((k, j) => { const tgt = x.pe![j] - part * Math.max(0, x.pe![j] - im); if (v[k] > tgt) addI(x, 'power', k, -0.02 * (v[k] - tgt)); }); }
    // többségi populizmus hatalmon: a kényelmes többségű, népre hivatkozó kormánypárt egyre kevésbé fogadja el a korlátokat; válságban ez felgyorsul
    if (v[D.pop] > 0.55 && o.share > 0.5) { const k = 0.004 * (v[D.pop] - 0.4) * clamp((o.share - 0.42) / 0.25, 0, 1.2) * (0.6 + 0.8 * o.K + 0.03 * Math.min(o.tenure, 12)); addI(x, 'major', D.law, -k * v[D.law]); addI(x, 'major', D.dem, -0.5 * k * v[D.dem]); }
    else addI(x, 'gov', D.pop, -0.0025 * Math.max(0, v[D.pop] - GOV_POP * an[1])); // megosztott hatalom, szűk többség: a kormányzás a rendszer részévé teszi a pártot
    if (o.K > 0.5 && v[D.pop] < an[1] + 0.15) addI(x, 'crisis', D.pop, 0.002 * (o.K - 0.5) * (1 - v[D.prag])); x.k0 ??= o.K; }
  else { if (x.ig) x.sp = 1; x.og = (x.og ?? 0) + 1; x.ig = 0; delete x.pe; addI(x, 'opp', D.prag, -0.002 * Math.max(0, v[D.prag] - x.v0[D.prag])); // ellenzékben a kormányzati gyakorlatiasság lassan visszakopik
    // válság és nyugalom: az ellenzéki párt hangja a közhangulat változását követi. A viszonyítási alap a megszokott válságszint (lassan követi a ténylegeset):
    // ha a helyzet a megszokottnál rosszabb, a hang élesebb és népre hivatkozóbb lesz; ha jobb, szelídül. A tartósan rossz helyzet megszokottá válik, önmagában nem hajt tovább.
    { const dK = o.K - (x.k0 ??= o.K), tp = an[1] + 0.8 * dK * (1 - v[D.prag]), tr = an[0] + 0.6 * dK * (1 - v[D.prag]);
      // a hang ugyanolyan gyorsan élesedik, mint ahogy szelídül: eltérő sebességnél a közhangulat ingadozása önmagában, irány nélkül is egyre feljebb tolná (racsnihatás)
      addI(x, tp > v[D.pop] ? 'crisis' : 'calm', D.pop, 0.009 * (tp - v[D.pop])); addI(x, tr > v[D.rad] ? 'crisis' : 'calm', D.rad, 0.0075 * (tr - v[D.rad])); }
    // egyenlőtlen verseny: a tartósan ellenzékben lévő, nem szélsőséges párt a tisztességes verseny hívévé válik; a szélsőségbe sodródó párt elkötelezettsége viszont kopik
    if (o.elect < 0.5 && v[D.rad] < 0.6 && x.og > 48 && v[D.dem] < 0.78) addI(x, 'unfair', D.dem, 0.0015 * (0.78 - v[D.dem]));
    // ugyanez az intézményi korlátokra: aki ellenzékben éveken át a korlátok nélküli hatalom elszenvedője, az a korlátok hívévé válik (a jogállami elkötelezettség így nemcsak kophat)
    if (o.R < 0.45 && v[D.rad] < 0.6 && x.og > 48 && v[D.law] < 0.75) addI(x, 'unfair', D.law, 0.0015 * (0.75 - v[D.law]));
    if (v[D.rad] > 0.65) { addI(x, 'extreme', D.dem, -0.002 * (v[D.rad] - 0.65) * v[D.dem]); addI(x, 'extreme', D.law, -0.002 * (v[D.rad] - 0.65) * v[D.law]); }
    // működő demokráciában a rendszer részeként politizáló ellenzéki párt elkötelezettsége lassan visszaépül a saját korábbi szintjére
    else if (o.E > 0.6) { if (v[D.dem] < x.v0[D.dem]) addI(x, 'norms', D.dem, 0.004 * (x.v0[D.dem] - v[D.dem])); if (v[D.law] < x.v0[D.law]) addI(x, 'norms', D.law, 0.004 * (x.v0[D.law] - v[D.law])); }
    // A hosszú ellenzéki lét hatása csak a szimulációban kezdődött ellenzéki időszakra számít: a kezdőnapon ellenzékben lévő párt dokumentált értéke már tartalmazza az addigi éveket
    // (nem tudjuk, mióta van ellenzékben), ezért nála a modell nem számolja újra.
    if (!x.sp) { /* a kezdőnap óta megszakítás nélkül ellenzékben */ }
    else if (x.og > 96 && v[D.amb] > 0.55 && v[D.prag] > 0.5) { addI(x, 'office', D.rad, -0.002 * v[D.rad]); for (const k of AXES) addI(x, 'office', D[k], 0.002 * (o.centre[D[k]] - v[D[k]])); }
    else if (x.og > 96 && v[D.prag] < 0.4 && v[D.rad] < an[0] + 0.25) addI(x, 'exclusion', D.rad, 0.0015 * (1 - v[D.rad]));
  }
  if (o.tension > 0.05 && v[D.nat] > 0.5) addI(x, 'tension', D.nat, 0.002 * o.tension * (1 - v[D.nat]));
  v[D.auth] = c01(v[D.auth] + 0.01 * (0.4 * v[D.soc] + 0.25 * v[D.nat] + 0.35 * (1 - (v[D.dem] + v[D.law]) / 2) - v[D.auth]));
}

function stepLight(w: World, c: Country, r: Rng): void {
  const P = c.pol!, K = crisisOf(c), g = govOf(w, c), R = (P.i[I.courts] + P.i[I.parl] + P.i[I.checks] + P.i[I.press] + P.i[I.civil]) / 5, centre = centreOf(c.parties);
  const tension = clamp(w.global.tension - 0.3, 0, 0.5) + (w.wars.some((x) => x.a === c.id || x.b === c.id) ? 0.3 : 0), jan = ymd(w.day).m === 1, odd = ymd(w.day).y % 2 === 1;
  stepElite(w, c, centre); // személyek: az elnök húzása, az áramlatok, pályák (elite.ts)
  for (const p of c.parties) { const x = p.ideo; if (!x) continue;
    momentum(x, 'defeat'); climate(x, { inGov: p.inGov, K, elect: P.i[I.elect], R, E: scores(P.i).E, share: g.share, tenure: g.tenure, tension, centre });
    flushT(x, w.day, logCap(p));
    if (jan && odd) { x.hist.push(snapIdeo(w.day, x.v)); if (x.hist.length > 32) x.hist.shift(); }
  }
}
/** Választás utáni válaszok egy másik ország pártjainál; nagy, megosztott pártnál a vereség szakadáshoz vezethet. */
function lightAfterElection(w: World, c: Country, r: Rng, o: { before: Record<string, number>; wasGov: string[] }): void {
  // mindenki a saját eredményére válaszol: a viszonyítási alap az előző választáskori támogatottság
  const K = crisisOf(c), centre = centreOf(c.parties), y = ymd(w.day).y, gains = c.parties.map((p) => ({ id: p.id, ideo: p.ideo, gain: p.support - (p.ideo?.e?.[1] ?? p.support) }));
  for (const p of [...c.parties]) { const x = p.ideo; if (!x || lump(p)) continue; const was = x.e?.[1]; x.e = [w.day, p.support]; if (was === undefined) continue;
    // ha a vereség után elnököt választ a párt, az irányváltás az új elnök személyéből következik (elite.ts); elnökválasztás nélkül a párt személytelen válasza érvényes
    const rel = (p.support - was) / Math.max(0.01, was), led = eliteAfterElection(w, c, p, { was, rel, lostGov: o.wasGov.includes(p.id) && !p.inGov, gains, centre, year: y });
    const res = led ? { kind: null, ev: undefined } : respond(x, { rel, inGov: p.inGov, flank: flankOf(p, gains), K, centre, year: y, was, now: p.support }, r);
    if (res.ev) evI(x, { ...res.ev, d: w.day }, 10);
    // irányvita nagy pártban: a kisebbségben maradt szárny kiválhat. Ahol a pártnak áramlatai vannak, a leghűtlenebb áramlat válik ki a vezetője mögött (elite.ts); másutt személytelen kiválás
    if (res.kind === 'split' && was > 0.22 && c.parties.length < 9 && (x.lost ?? 0) >= 2 && !splitWing(w, c, p, ['két egymást követő vereség', 'eldöntetlen irányvita']) && !p.fac && r.bool(0.35)) {
      const key = c.id + '/' + p.id + '/s' + y, v = [...x.v], out = v[D.rad] > 0.45; for (const k of AXES) v[D[k]] = c01(out ? v[D[k]] + (centre[D[k]] - v[D[k]]) * 0.5 : v[D[k]] + (v[D[k]] - centre[D[k]]) * 0.5 + 0.05 * jit(key, D[k]));
      v[D.rad] = c01(v[D.rad] + (out ? -0.15 : 0.18)); v[D.pop] = c01(v[D.pop] + (out ? -0.08 : 0.12)); const take = clamp(0.25 + 0.1 * jit(key, 9), 0.15, 0.4), nm = out ? 'Mérsékelt Megújulás' : 'Nemzeti Ellenállás';
      c.parties.push({ id: `${c.id}-s${y}${c.parties.length}`, name: `${nm} (${p.short})`, short: out ? 'MM' : 'NE', color: r.pick(['#9a6fd0', '#4fb3a1', '#d4688f', '#8fae4a', '#d8a13a']), seats: 0, support: p.support * take, inGov: false, documented: false, ideo: { v, s: 'e'.repeat(ND), ref: `a szimulációban alakult: kivált ${p.short} pártból`, v0: [...v], hist: [snapIdeo(w.day, v)], log: [{ d: w.day, k: 'founded', t: `Kiválás ${p.short} pártból a vereség utáni irányvitában` }], lab: label(v) } });
      if (c.base?.[p.id] !== undefined) { c.base[c.parties[c.parties.length - 1].id] = c.base[p.id] * take; c.base[p.id] *= 1 - take; }
      p.support *= 1 - take; evI(x, { d: w.day, k: 'split', t: `Pártszakadás: a ${out ? 'mérsékelt' : 'keményvonalas'} szárny kivált`, why: ['két egymást követő vereség', 'eldöntetlen irányvita'] }, 10);
      if (wOf(w, c) > 0.4) news(w, { topic: 'world', w: 0.4, title: `Pártszakadás ${inCountry(NM(c.id))}: kettévált ${p.short}`, body: `A vereség utáni irányvitában a párt ${out ? 'mérsékelt' : 'keményvonalas'} szárnya új pártot alapított. (Szimulált esemény.)`, country: c.id, tone: -0.1 });
    }
  }
}
/** A párt vonzereje a többihez képest a külföldi választói modellben: válságban a populista hang, nyugalomban a mérsékelt és a középhez közeli párt erősödik. */
export function lightAppeal(c: Country, p: LightParty): number {
  const x = p.ideo; if (!x || !c.pol) return 0; let mp = 0, mr = 0, md = 0, s = 0; const centre = centreOf(c.parties);
  for (const q of c.parties) if (q.ideo) { mp += q.support * q.ideo.v[D.pop]; mr += q.support * q.ideo.v[D.rad]; md += q.support * dist(q.ideo.v, centre); s += q.support; }
  if (!s) return 0; const K = crisisOf(c);
  // az utolsó tag a pártelnök személyéből eredő, korlátos többlet változása (elite.ts: stepElite számolja a karizmából, a kompetenciából és a megbízatás idejéből)
  return 0.03 * (K - 0.35) * (x.v[D.pop] - mp / s) - 0.03 * (0.45 - K) * (x.v[D.rad] - mr / s) - 0.02 * (0.5 - K) * (dist(x.v, centre) - md / s) + (p.la ?? 0);
}
/**
 * Kormányalakítás a többi országban: a legerősebb párt a hozzá legközelebb álló, vállalható partnerekkel keres többséget.
 * A demokrácia mellett elkötelezett párt nem lép szövetségre a rendszert elutasítóval, hacsak nem nagyon gyakorlatias; ha így nincs többség, a második legerősebb próbálkozik.
 */
/** A kormányfői székért versengő, hasonló súlyú párt nem természetes partner: nagykoalíció csak akkor jön létre, ha a két párt nagyon közel áll egymáshoz, vagy más többség nincs. */
const RIVAL = 0.22;
/**
 * Elnökválasztás a könnyű modellben (elnöki rendszer, saját szabálykészlet nélkül). Ha egyik párt jelöltje mögött sincs többség, a két legerősebb között a többi párt szavazói döntenek:
 * ki-ki ahhoz húz, amelyik közelebb áll hozzá (gazdasági, kulturális és nemzeti kérdésekben, valamint a demokratikus elkötelezettségben); a profil nélküli pártok szavazói
 * az első forduló arányában oszlanak meg. Második forduló nélkül a végrehajtó hatalom a legnagyobb párté lett akkor is, ha a szavazók nagy többsége vele szemben állt:
 * egy megosztott ellenzékkel szemben a régi hatalom pártja ötödnyi támogatással is megtarthatta az elnökséget.
 */
export function presidentialVote(c: Country, votes: Map<string, number>): { win: LightParty; from: LightParty[]; share: number; round2: boolean } | undefined {
  const v = (p: LightParty): number => votes.get(p.id) ?? 0, ok = c.parties.filter((p) => !lump(p) && v(p) > 0).sort((a, b) => v(b) - v(a)); if (!ok.length) return undefined;
  const tot = c.parties.reduce((s, p) => s + v(p), 0) || 1, A = ok[0], B = ok[1];
  if (!B || v(A) * 2 > tot) return { win: A, from: [], share: v(A) / tot, round2: false };
  let a = v(A), b = v(B); const fa: LightParty[] = [], fb: LightParty[] = [], r0 = a / (a + b), far = (p: LightParty, q: LightParty): number => dist(p.ideo!.v, q.ideo!.v) + 0.5 * Math.abs(p.ideo!.v[D.dem] - q.ideo!.v[D.dem]);
  for (const p of c.parties) { if (p === A || p === B || !(v(p) > 0)) continue;
    const s = p.ideo && A.ideo && B.ideo && !lump(p) ? 1 / (1 + dexp((far(p, A) - far(p, B)) / 0.06)) : r0;
    a += v(p) * s; b += v(p) * (1 - s); if (!lump(p) && v(p) / tot > 0.03 && Math.abs(s - 0.5) > 0.1) (s > 0.5 ? fa : fb).push(p); }
  return a >= b ? { win: A, from: fa, share: a / (a + b), round2: true } : { win: B, from: fb, share: b / (a + b), round2: true };
}
export function lightCoalition(c: Country, order: LightParty[], seats: number, single: boolean): Set<string> {
  const ok = order.filter((p) => !lump(p));
  const tryWith = (f: LightParty): { ids: Set<string>; n: number } => {
    const ids = new Set([f.id]); let n = f.seats; if (single || n * 2 > seats || !f.ideo) return { ids, n };
    const cand = ok.filter((p) => p !== f && p.seats > 0).map((p) => { if (!p.ideo) return { p, s: -0.2 }; const lo = Math.min(p.ideo.v[D.dem], f.ideo!.v[D.dem]), hi = Math.max(p.ideo.v[D.dem], f.ideo!.v[D.dem]), hiP = p.ideo.v[D.dem] >= f.ideo!.v[D.dem] ? p.ideo : f.ideo!;
      return { p, s: 0.3 - dist(p.ideo.v, f.ideo!.v) + 0.3 * ((p.ideo.v[D.comp] + f.ideo!.v[D.comp]) / 2 - 0.5) - (hi > 0.62 && lo < 0.42 ? 0.5 * (1.2 - hiP.v[D.prag]) : 0) - 0.25 * Math.max(0, Math.max(p.ideo.v[D.rad], f.ideo!.v[D.rad]) - 0.6) - (p.seats >= 0.6 * f.seats ? RIVAL : 0) }; }).sort((a, b) => b.s - a.s || b.p.seats - a.p.seats);
    for (const x of cand) { if (n * 2 > seats) break; if (x.s < -0.12) break; ids.add(x.p.id); n += x.p.seats; }
    return { ids, n };
  };
  let best: { ids: Set<string>; n: number } | null = null;
  for (const f of ok.slice(0, 3)) { const t = tryWith(f); if (t.n * 2 > seats) return t.ids; if (!best) best = t; }
  return best?.ids ?? new Set(ok[0] ? [ok[0].id] : []);
}

/** Havi lépés: minden ország intézményei és (a játszott országon kívül) pártprofiljai. */
export function stepPolity(w: World): void {
  ensurePolity(w); const r = rngOf(w, 'polity');
  for (const c of Object.values(w.countries)) { if (c.id !== w.focus) stepLight(w, c, r); stepCountry(w, c, r); if (c.id !== w.focus) adoptParties(w, c); }
  w.nation.democracy = scores(w.countries[w.focus].pol!.i).dem;
}
/** Összesítés a felületnek és a teszteknek: országok száma rezsimtípusonként. */
export function regimeCounts(w: World): number[] { const out = [0, 0, 0, 0, 0, 0]; for (const c of Object.values(w.countries)) if (c.pol && ROW.get(c.id)?.sov) out[c.pol.regime]++; return out; }
