/**
 * Politikusok, áramlatok és pártvezetés a játszott országon kívül: minden országban személyek vezetik a pártokat, az áramlatokat, a kormányt és az államot.
 *
 * Alapelvek:
 *  – Valós személy (Wikidata-azonosítóval) csak a kezdőnapon dokumentált kormány- és államfő. Jellemvonása, saját álláspontja, stílusa és elkötelezettsége nincs,
 *    pártállását a forrás nem tartalmazza, ezért párt nélkül szerepel. Vele csak semleges szimulált esemény történhet: távozott hivatalából;
 *    a távozás oka a megengedett három mondat egyike (itt: „távozott a tisztségből” vagy „megbízatása lejárt”), más ok valós személy mellett nem állhat.
 *  – Minden más szereplő kitalált, és a szövegek így is jelölik. A pártok elnökei, vezető politikusai és áramlatvezetői a világ magjából következnek:
 *    ugyanaz a mag ugyanazokat a szereplőket adja, más mag másokat.
 *  – Semmi sincs előre megírva: az elnökválasztás, a szakadás, az átlépés, a visszavonulás esélye mindig az állapotból (vereség, visszaesés, hűség, távolság, életkor) számolt érték;
 *    a véletlen csak e kimenetek között dönt. Minden esemény okai (`why`) ugyanebből az állapotból származnak.
 *  – A kormányfő személye számít: a kitalált kormányfő saját elkötelezettsége és stílusa beleszámít a kormányoldaléba (hogBlend); valós kormányfőnél csak a pártok értékei számítanak.
 */
import { isResidual, isRulingBloc } from '../world/residual.ts';
import type { ActorId, Country, Elite, EliteEvent, EliteKind, Ideo, LightFaction, LightParty, Pol, World } from '../world/types.ts';
import type { Gov } from './regime.ts';
import { Rng, hashString } from '../core/rng.ts';
import { clamp, dexp } from '../core/dmath.ts';
import { iso, parseDay, ymd } from '../core/calendar.ts';
import { addMonths } from '../institutions/rules.ts';
import { ROW } from '../world/data.ts';
import { NM } from '../diplomacy/state.ts';
import { cap, inCountry, pct } from '../i18n/hungarian.ts';
import { makeName, poolOf } from '../actors/names.ts';
import { isNation } from '../usa/util.ts';
import { WORLD, person } from '../people/db.ts';
import { news, rngOf } from '../game/context.ts';
import { D, ND, extreme, label } from './dims.ts';
import { bornLight, makeIdeo, snapIdeo } from './seed.ts';
import { addI, centreOf, crisisOf, evI, flushI } from './regime.ts';
import { act, bindMirror, homeWords, isView } from './host.ts';
import { persona } from './ideology.ts';

/** a kitalált szereplők hét jellemzője (0…1), ebben a sorrendben */
export const TRAITS = ['ambition', 'loyalty', 'charisma', 'competence', 'integrity', 'negotiation', 'leadership'] as const;
export const TRAITS_HU = ['Ambíció', 'Lojalitás', 'Karizma', 'Szakmai kompetencia', 'Integritás', 'Tárgyalókészség', 'Vezetői képesség'];
const T = { amb: 0, loy: 1, cha: 2, com: 3, int: 4, neg: 5, lead: 6 };
/** a pálya állomásainak kódjai */
export const CAREER: Record<string, string> = { L: 'pártelnök lett', l: 'távozott a párt éléről', G: 'kormányfő lett', g: 'távozott a kormány éléről', H: 'államfő lett', h: 'távozott az államfői hivatalból', A: 'áramlatot szervezett a pártjában', S: 'kivált a pártjából, és új pártot alapított', D: 'pártot váltott', N: 'pártot alapított', C: 'alulmaradt a pártelnök-választáson', R: 'a párt vezető politikusa lett', X: 'visszavonult a közélettől', B: 'egy hatalmi tömb élére került', P: 'kikerült a hatalmi körből', U: 'átvette a hatalmat' };
export const ROLES: Record<string, string> = { L: 'pártelnök', F: 'vezető politikus', G: 'kormányfő', H: 'államfő', X: 'visszavonult', B: 'a hatalmi kör tagja' };
const FAC: [string, string][] = [['szociális szárny', 'piacpárti szárny'], ['szabadelvű szárny', 'konzervatív szárny'], ['szabadságjogi kör', 'rendpárti szárny'], ['nyitott szárny', 'nemzeti szárny']];
/** kiváló áramlatból alakuló (kitalált) párt neve az áramlat fő iránya szerint: [név, rövidítés] a tengely két végére */
const NEWP: [string, string, string, string][] = [['Szociális Fordulat', 'SZF', 'Polgári Kezdeményezés', 'PK'], ['Szabadelvű Kör', 'SZK', 'Konzervatív Megújulás', 'KM'], ['Szabadságjogi Mozgalom', 'SZJM', 'Rend és Biztonság', 'RB'], ['Nyitott Együttműködés', 'NYE', 'Nemzeti Megújulás', 'NM']];
const COLORS = ['#9a6fd0', '#4fb3a1', '#d4688f', '#8fae4a', '#d8a13a'];
const Z4 = [0, 0, 0, 0], AX = [0, 1, 2, 3]; // a négy fő tengely (gazdasági, társadalmi, tekintélyelvű, nemzeti) a profil első négy eleme

const c01 = (x: number): number => clamp(x, 0.02, 0.98), r2 = (x: number): number => Math.round(x * 100) / 100, r3 = (x: number): number => Math.round(x * 1000) / 1000, r4 = (x: number): number => Math.round(x * 1e4) / 1e4, r5 = (x: number): number => Math.round(x * 1e5) / 1e5;
const d4 = (a: number[], b: number[]): number => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2 + (a[3] - b[3]) ** 2) / 2;
const pc = (x: number): string => `${(x * 100).toFixed(1).replace('.', ',')}%`, p100 = (x: number): number => Math.round(x * 100);
const HALF = [0.5, 0.5, 0.5, 0.5];
/** az `a` pont eltérése a `v` ponttól a `from` → `v` irány mentén (pozitív: távolodik a `from` ponttól) */
const along = (a: number[], v: number[], from: number[]): number => { let s = 0, n2 = 0; for (let j = 0; j < 4; j++) { const u = v[j] - from[j]; s += (a[j] - v[j]) * u; n2 += u * u; } return s / (Math.sqrt(n2) + 0.05); };
/** a párt változásnaplójának hossza: a jelentősebb pártoké hosszabb (az állapot mérete miatt) */
export const logCap = (p: LightParty): number => (p.support >= 0.1 ? 8 : 5);
/** a pártnak lehetnek szereplői: nem gyűjtősor, és nem a pártadat nélküli országok helykitöltő kormányzó tömbje (a meghatározások: residual.ts) */
export const eligible = (p: LightParty): boolean => !isResidual(p) && !isRulingBloc(p);
const sysPres = (c: Country): boolean => c.inst.system === 'presidential' || c.inst.rules?.head.by === 'college';
const elected = (c: Country): boolean => c.inst.lower.elected && c.inst.electoral.kind !== 'none' && c.inst.system !== 'oneparty';
const leadGov = (c: Country): LightParty | undefined => { let b: LightParty | undefined; for (const p of c.parties) if (p.inGov && (!b || p.seats > b.seats || (p.seats === b.seats && p.support > b.support))) b = p; return b; };
export const wt = (c: Country): number => clamp(0.1 + 0.07 * Math.log(1 + c.eco.gdp / 60), 0.1, 0.9);
const fict = (a: Pol): string => `${a.name}${a.q ? '' : ' (kitalált szereplő)'}`;
/** a pálya egy állomása; a párt csak ott szerepel külön, ahol az esemény pártváltás vagy pártalapítás */
const car = (a: Pol, day: number, code: string, party?: string | null): void => { (a.car ??= []).push(party ? [day, code, party] : [day, code]); if (a.car.length > 5) a.car.shift(); };

/** Valós személy dokumentált nyilvános álláspontja. Ilyen adat jelenleg nincs betöltve: a valós személy a szimulációban saját álláspont nélkül szerepel. */
export function stanceOfReal(_q: string): { pos?: number[]; src: string } | undefined { return undefined; }

/** Az elnök tekintélye a pártjában 0…1: karizma, vezetői képesség, választási mérleg és a megbízatás frissessége. */
export function standing(a: Pol, day: number): number {
  if (!a.t) return 0.5; const yrs = (day - a.since) / 365, rec = a.el ? clamp(0.5 + 0.22 * (a.el[0] - a.el[1]), 0, 1) : 0.5;
  return clamp(0.3 * a.t[T.cha] + 0.3 * a.t[T.lead] + 0.25 * rec + 0.15 * (yrs < 2 ? 1 : clamp(1 - (yrs - 2) / 12, 0.3, 1)), 0, 1);
}
/** az elnök személyéből eredő támogatottsági többlet célértéke (log-skálán, legfeljebb ±0,11): karizma, kompetencia, vezetői képesség, a kezdeti lendület és a hosszú vezetés kopása */
const appeal = (a: Pol, day: number): number => { const mo = (day - a.since) / 30.44, t = a.t!; return 0.18 * clamp(t[T.cha] - 0.5 + 0.6 * (t[T.com] - 0.5) + 0.4 * (t[T.lead] - 0.5) + 0.2 * Math.max(0, 1 - mo / 18) - clamp((mo / 12 - 6) / 10, 0, 0.3), -0.6, 0.6); };

function logE(w: World, c: Country, k: EliteKind, t: string, why: string[], p?: string | null, a?: string[], quiet = false): void {
  const E = c.elite!, e: EliteEvent = { d: w.day, k, t, why: homeWords(c, why.length > 3 ? why.slice(0, 3) : why) }; if (p) e.p = p; if (a) e.a = a;
  E.s[k] = (E.s[k] ?? 0) + 1; E.s.ev = (E.s.ev ?? 0) + 1; if (why.length && why.every((x) => !!x)) E.s.evw = (E.s.evw ?? 0) + 1;
  if (quiet) return; E.log.push(e); if (E.log.length > 8) E.log.splice(0, E.log.length - 8);
}
export const tell = (w: World, c: Country, min: number, title: string, why: string[]): void => { const x = wt(c); if (x >= min) news(w, { topic: 'world', w: clamp(x - 0.08, 0.3, 0.7), title, body: `Okok: ${why.join('; ')}. (Szimulált esemény.)`, country: c.id, tone: 0 }); };

function freshName(E: Elite, c: Country, r: Rng, sex: 0 | 1, taken?: Set<string>): string {
  const pool = poolOf(c.id, ROW.get(c.id)?.sub); if (!taken) { taken = new Set<string>([c.leader, c.head ?? '']); for (const a of Object.values(E.p)) taken.add(a.name); }
  const n = makeName(r, pool, sex, taken); return n === 'N. N.' ? makeName(r, pool, sex ? 0 : 1, taken) : n;
}
/** új kitalált szereplő: a hét jellemző a véletlenfolyamból; az elnököknél a karizma, az ambíció és a vezetői képesség várható értéke kissé magasabb */
function mkPol(E: Elite, c: Country, r: Rng, o: { party: string | null; role: string; day: number; /** a mostani nap, ha a szerep kezdete (`day`) korábbi */ now?: number; lead?: boolean; name?: string; taken?: Set<string> }): Pol {
  const sex: 0 | 1 = r.bool(0.3) ? 1 : 0, hi = o.lead ? 0.58 : 0.5, t = [hi, 0.5, hi, 0.52, 0.5, 0.5, hi].map((m) => r2(clamp(r.n(m, 0.17), 0.05, 0.97)));
  const a: Pol = { id: 'e' + E.n++, name: o.name ?? freshName(E, c, r, sex, o.taken), sex, born: ymd(o.now ?? o.day).y - Math.round(clamp(r.n(o.lead ? 53 : 46, 8), 31, 70)), party: o.party, role: o.role, fame: 0.3, since: o.day, t };
  E.p[a.id] = a; return a;
}
/** a kezdőnapon dokumentált tisztségviselő: csak név, tisztség, a hivatal kezdete és (ha ismert) a születési év */
function real(E: Elite, c: Country, name: string, q: string, role: string, w: World): Pol {
  const P = person(q), d = iso(w.start), rows = (WORLD.offices[c.id] ?? []).filter((x) => x[1] === q && x[2] <= d).sort((a, b) => (a[2] < b[2] ? 1 : -1));
  const a: Pol = { id: 'e' + E.n++, name, sex: P?.x ?? 0, born: P?.b ? +P.b.slice(0, 4) || 0 : 0, party: null, role, fame: 0.8, since: rows.length ? parseDay(rows[0][2]) : Math.min(c.govSince, w.day), q };
  E.p[a.id] = a; return a;
}
/** Kitalált szereplő saját álláspontja, stílusa és elkötelezettsége: a párt vonala körül, az áramlata irányában; a hűségesebb szereplő közelebb áll a vonalhoz. `k`: a szórás szorzója. */
function profile(a: Pol, v: number[], r: Rng, lean: number[] | undefined, k: number): void {
  const t = a.t!, wd = 0.11 * k * (1.25 - 0.6 * t[T.loy]);
  a.pos = AX.map((j) => r2(c01(v[j] + (lean?.[j] ?? 0) + wd * r.range(-1, 1)))); voice(a, v, r, k);
}
/** a hang [radikalizmus, populizmus] és a személyes elkötelezettség [demokratikus, jogállami] a kész saját álláspontból (`pos`) és a jellemzőkből */
function voice(a: Pol, v: number[], r: Rng, k: number): void {
  const t = a.t!;
  // aki a párt saját irányában kijjebb áll a vonalnál, annak a hangja is élesebb; aki beljebb, azé szelídebb (előjeles vetület: a szórás egyik irányba sem torzít)
  const rad = c01(v[D.rad] + k * r.n(0, 0.09) + 0.8 * along(a.pos!, v, HALF)), pop = c01(v[D.pop] + k * r.n(0, 0.09) + 0.1 * k * (t[T.cha] - 0.5));
  a.st = [r2(rad), r2(pop)];
  a.cm = [r2(c01(v[D.dem] + k * r.n(0, 0.07) - 0.3 * (rad - v[D.rad]))), r2(c01(v[D.law] + k * r.n(0, 0.07) + 0.15 * k * (t[T.int] - 0.5) - 0.2 * (pop - v[D.pop])))];
}
/** a szórás szorzója a kezdőnapi vezetőknél, és a játszma közben vezetővé váló szereplőnél */
const SEED_K = 0.45, LATER_K = 1;
/**
 * A játszott ország (host.ts: viewOf) kormányfőjének vagy államfőjének tükörképe a hatalmi kör nyilvántartásában. Valós személyről csak a neve, a születési éve, a pártja és az azonosítója (`q`) kerül bele; a játékos
 * szereplőjének sincs jellemvonása és elkötelezettsége. Kitalált szereplőnél a hét jellemző a teljes modell jellemvonásaiból és képességeiből (ideology.ts: persona), a személyes elkötelezettség és a hang a pártja profiljából
 * ugyanazzal a képlettel, mint a többi országban; a szórás a világ magjából és az azonosítóból számolódik, véletlenfolyamot nem mozdít. Egyszer készül el, utána az `Actor.cm` őrzi: a tükörkép ugyanarra a tömbre mutat.
 */
export function mirrorOf(w: World, id: ActorId, role: 'G' | 'H', o: { since: number; first: boolean }): Pol {
  const n = w.nation, a = n.actors[id], m: Pol = { id: 'a' + id, name: a.name, sex: a.sex, born: a.ageEst ? 0 : a.born, party: a.party, role, fame: a.q ? 0.8 : a.fame, since: o.since };
  if (a.q) { m.q = a.q; return m; } if (w.player?.actor === id) return m;
  const p = persona(n, a)!; m.t = [p.ambition, p.loyalty, p.charisma, p.competence, p.integrity, p.negotiation, p.leadership].map(r2);
  const v = n.parties.find((q) => q.id === a.party)?.ideo?.v; if (!v) return m; m.pos = a.pos ? [...a.pos] : AX.map((j) => v[j]);
  if (a.cm) { m.cm = a.cm; m.st = [a.cm[2], a.cm[3]]; return m; }
  voice(m, v, new Rng(`${w.seed}/cm/${id}`), o.first ? SEED_K : LATER_K); m.cm = [...m.cm!, ...m.st!]; return m;
}
bindMirror(mirrorOf);
const figFame = (p: LightParty, a: Pol, r: Rng): number => r2(clamp(0.12 + 0.5 * p.support + r.range(0, 0.22) + 0.2 * (a.t![T.cha] - 0.5), 0.05, 0.8));
const figsOf = (E: Elite, pid: string): Pol[] => { const l: Pol[] = []; for (const id in E.p) { const a = E.p[id]; if (a.party === pid && a.role === 'F' && a.t) l.push(a); } return l; };
const wantFigs = (s: number): number => (s < 0.08 ? 2 : s < 0.2 ? 3 : s < 0.35 ? 4 : 5);
const shares = (fac: LightFaction[]): void => { const s = fac.reduce((a, f) => a + f.share, 0) || 1; for (const f of fac) f.share = r3(f.share / s); };
const cohOf = (fac: LightFaction[]): number => r3(fac.reduce((a, f) => a + f.share * f.loyalty, 0));
/**
 * A párt szereplőkhöz tartozó mezői egyszerre, mindig ugyanabban a sorrendben jönnek létre, és később sem törlődnek: így a pártobjektumok alakja egységes marad,
 * és a pártokon futó ciklusok (választói modell, sodródás) nem lassulnak le. (Mérve: a szórványosan, eltérő sorrendben hozzáadott mezők a teljes futást 10–15%-kal lassították.)
 */
export function initParty(p: LightParty): void {
  if (p.lm !== undefined) return;
  p.leader ??= ''; p.fac ??= []; p.coh ??= 0.7; p.pk ??= r4(p.support); p.lb ??= 0; p.la ??= 0; p.lc ??= 0; p.fd ??= 0; p.sd ??= 0; p.lm ??= 0;
}
/** új vezető politikus a pártban (utánpótlás): az adott áramlat irányában */
function rise(w: World, c: Country, p: LightParty, r: Rng, lean?: number[], taken?: Set<string>): Pol {
  const E = c.elite!, a = mkPol(E, c, r, { party: p.id, role: 'F', day: w.day, taken }); profile(a, p.ideo!.v, r, lean, 1); a.fame = figFame(p, a, r); E.s.rise = (E.s.rise ?? 0) + 1; return a;
}

/** Egy párt szereplői: elnök, vezető politikusok és 1–3 áramlat (az élükön kitalált szereplők). A párt mérete adja a számukat. */
function seedParty(w: World, c: Country, E: Elite, p: LightParty, r: Rng, o: { k: number; leader?: Pol; taken?: Set<string>; figs?: number; old?: boolean }): void {
  initParty(p); const x = p.ideo!, v = x.v, s = p.support, nf = s < 0.06 ? 1 : s < 0.22 ? 2 : 3;
  const L = o.leader ?? mkPol(E, c, r, { party: p.id, role: 'L', day: o.old ? w.day - 30 * r.int(3, 90) : w.day, now: w.day, lead: true, taken: o.taken });
  L.party = p.id; L.role = 'L'; if (!L.pos) profile(L, v, r, undefined, o.k); L.fame = r2(clamp(0.35 + 0.9 * s + 0.2 * (L.t![T.cha] - 0.5), 0.2, 0.95)); p.leader = L.id;
  const fac: LightFaction[] = [{ name: 'derékhad', share: r.range(0.5, 0.66), loyalty: r3(r.range(0.68, 0.85)), head: '', lean: [0, 0, 0, 0] }];
  let far = 0; for (const j of AX) if (Math.abs(v[j] - 0.5) > Math.abs(v[far] - 0.5)) far = j;
  for (let i = 1; i < nf; i++) { // a második áramlat a párt legjellegzetesebb tengelyén tér el (a közép vagy a szél felé), a harmadik egy másikon
    const j = i === 1 ? far : (far + 1 + r.int(0, 2)) % 4, sg = r.bool() ? 1 : -1, lean = AX.map((q) => (q === j ? r3(sg * r.range(0.06, 0.13)) : 0)), name = FAC[j][sg > 0 ? 1 : 0];
    fac.push({ name, share: r.range(0.15, 0.3), loyalty: r3(r.range(0.45, 0.72)), head: '', lean });
  }
  shares(fac);
  const n = Math.min(Math.max(fac.length, o.figs ?? 9), Math.max(fac.length, wantFigs(s)));
  for (let i = 0; i < n; i++) { const f = fac[i % fac.length], a = mkPol(E, c, r, { party: p.id, role: 'F', day: o.old ? w.day - 30 * r.int(3, 120) : w.day, now: w.day, taken: o.taken }); profile(a, v, r, f.lean, 1); a.fame = figFame(p, a, r); if (i < fac.length) f.head = a.id; }
  p.fac = fac; p.coh = cohOf(fac); p.pk = r4(p.support); if (L.t) p.lb = r4(appeal(L, w.day));
}
/** Az ország szereplőinek kiinduló állapota. A véletlen országonként külön, a világ magjából származó folyamból jön, ezért nem függ attól, mikor pótlódik (régi mentésnél sem). */
function seedElite(w: World, c: Country): void {
  const r = new Rng(`${w.seed}/elite0/${c.id}`), E: Elite = (c.elite = { p: {}, n: 1, log: [], s: {} }), taken = new Set<string>([c.leader, c.head ?? '']);
  const ps = c.parties.filter((p) => p.ideo && eligible(p)).sort((a, b) => b.support - a.support || (a.id < b.id ? -1 : 1)), govP = ps.filter((p) => p.inGov).sort((a, b) => b.seats - a.seats || b.support - a.support)[0];
  let pre: Pol | undefined;
  if (c.leader) { if (c.leaderQ) E.hog = real(E, c, c.leader, c.leaderQ, 'G', w).id; else { pre = mkPol(E, c, r, { party: govP?.id ?? null, role: govP ? 'L' : 'G', day: Math.min(c.govSince, w.day), now: w.day, lead: true, name: c.leader }); E.hog = pre.id; } }
  if (c.head && c.head !== c.leader) E.hos = (c.headQ ? real(E, c, c.head, c.headQ, 'H', w) : mkPol(E, c, r, { party: null, role: 'H', day: w.day, lead: true, name: c.head })).id;
  else if ((c.head ? c.head === c.leader : sysPres(c)) && E.hog) E.hos = E.hog; // meghatározatlan értékű kulcs nem maradhat: a mentés kihagyja, és a visszatöltött világ kulcssorrendje eltérne
  let left = 34; for (const p of ps) { const n0 = E.n; seedParty(w, c, E, p, r, { k: SEED_K, leader: p === govP ? pre : undefined, taken, figs: Math.max(1, left - 1), old: true }); left -= E.n - n0; }
}
/** Az amerikai mély modell illesztője (src/usa/link.ts) ugyanezekkel a segédekkel vezeti az ország szereplőit. */
export { real as realPol, vacate as leavePol, logE as noteElite, prune as prunePols };
/** Kezdőnap és régi mentés: minden országnak (a játszott kivételével, ott a teljes modell fut) legyenek szereplői. */
export function ensureElite(w: World): void { for (const c of Object.values(w.countries)) if (!c.elite && !isNation(w, c.id)) seedElite(w, c); }

/** Elnök nélküli párt: a szimulációban frissen megjelent pártnak alapítója lesz, akinek a saját profilja adja a párt irányát; régebbi pártnál a teljes vezető kör pótlódik. */
function ensureLeader(w: World, c: Country, p: LightParty, r: Rng): Pol {
  const E = c.elite!; if (!p.ideo) p.ideo = makeIdeo(bornLight(c, p), w.day);
  const x = p.ideo, v = x.v, born = !p.documented && x.hist.length === 1 && w.day - x.hist[0][0] < 45 && !p.fac;
  if (!born) { // régebbi párt: ha van vezető köre, a legismertebb, legjobb vezetői képességű politikusa lép az élére; különben a teljes vezető kör pótlódik
    const figs = figsOf(E, p.id).sort((a, b) => b.fame + b.t![T.lead] - a.fame - a.t![T.lead] || (a.id < b.id ? -1 : 1));
    if (!figs.length || !p.fac?.length) { seedParty(w, c, E, p, r, { k: SEED_K }); return E.p[p.leader!]; }
    const a = figs[0]; a.role = 'L'; a.since = w.day; a.el = [0, 0]; car(a, w.day, 'L'); p.leader = a.id; return a; }
  // az alapító: saját álláspontja a születő párt becsült helye körül szór, és a párt az ő irányát veszi fel (ezért ugyanaz a helyzet más magnál más pártot szül)
  const a = mkPol(E, c, r, { party: p.id, role: 'L', day: w.day, lead: true }); profile(a, v, r, undefined, 1.5); car(a, w.day, 'N');
  for (const j of AX) v[j] = a.pos![j]; v[D.rad] = c01(0.5 * v[D.rad] + 0.5 * a.st![0]); v[D.pop] = c01(0.5 * v[D.pop] + 0.5 * a.st![1]); v[D.dem] = a.cm![0]; v[D.law] = a.cm![1];
  v[D.amb] = clamp(0.45 + 0.3 * a.t![T.amb], 0.2, 0.95); x.v0 = [...v]; x.hist = [snapIdeo(w.day, v)]; x.lab = label(v); delete x.an;
  seedParty(w, c, E, p, r, { k: 1, leader: a, figs: 2 });
  const why = [`elégedettség: ${Math.round(c.satisfaction)}/100`, `az alapító (${fict(a)}) saját irányvonala: ${x.lab}`];
  evI(x, { d: w.day, k: 'founded', t: `Alapító: ${fict(a)}`, why }, logCap(p)); logE(w, c, 'founded', `Új párt: ${p.name} – alapítója ${fict(a)}`, why, p.id, [a.id]);
  return a;
}

/** Valós személy távozásának oka, szó szerint (a harmadik megengedett ok, az „államfő lett”, ezen a rétegen nem fordul elő: itt az új államfő mindig kitalált szereplő). */
export const LEFT = 'távozott a tisztségből', EXPIRED = 'megbízatása lejárt';
export type LeaveReason = typeof LEFT | typeof EXPIRED;
/** Az utód bejegyzésének okai: ha az előd valós személy, az első ok a távozásának megengedett oka, utána csak az országról és az intézményekről szóló okok következnek (a hivatali ideje nem ok). */
const after = (old: Pol | undefined, office: string, reason: LeaveReason, why: string[]): string[] => (old?.q ? [`az előző ${office} ${reason}`, ...why.filter((x) => !x.includes(LEFT) && !/^\d+ éve? /.test(x))] : why);
/** A kormányfő vagy az államfő távozása. Valós személynél semleges, szimulációként jelölt esemény, amelynek egyetlen oka a három megengedett mondat egyike (a visszaadott szöveg az utód bejegyzésébe kerül); a párt nélküli kitalált vezető visszavonul. */
function vacate(w: World, c: Country, old: Pol, code: string, reason: LeaveReason, solo = false): string {
  car(old, w.day, code); if (old.q || !old.party || old.role === 'G' || old.role === 'H') { old.role = 'X'; old.out = w.day; }
  if (!old.q) return ''; const t = `${old.name} távozott hivatalából (szimulált esemény)`;
  logE(w, c, 'exit', `${cap(NM(c.id))}: ${t}`, [reason], null, [old.id], !solo); return `; ${t}`;
}
/**
 * Új személy az államfői tisztségben a rendes választáson kívül (vagy az elnökválasztás győzteseként): a megbízatások számlálója egyről indul, a jelölő párt az utódé. Ahol az országnak nincs saját szabálykészlete,
 * az utód teljes megbízatást kap; `keep`: a megkezdett megbízatás vége marad (személycsere a cikluson belül). Országmodulnál a naptárt a szabály adja, a vége ott mindig marad. Határidő nélküli tisztségnél nincs teendő.
 */
export function freshTerm(w: World, c: Country, partyId: string | null | undefined, keep = false): void {
  if (isView(c) || c.headUntil == null) return; /* a játszott országban az államfő megbízatását a teljes modell vezeti (Nation.president) */ c.headTerms = 1; if (partyId) c.headParty = partyId; else delete c.headParty;
  if (!keep && !c.inst.rules) c.headUntil = addMonths(w.day, c.inst.head.termMonths || 60);
}
/** A kormányfői tisztség betöltése: az ország `leader` neve és a tisztséget viselő szereplő mindig együtt változik. */
function seatHog(w: World, c: Country, a: Pol, why: string[], reason: LeaveReason = LEFT): void {
  const E = c.elite!, old = E.hog ? E.p[E.hog] : undefined; if (old === a) { c.leader = a.name; return; }
  const both = !!old && E.hos === old.id, gone = old ? vacate(w, c, old, 'g', reason) : '';
  E.hog = a.id; c.leader = a.name; if (a.q) c.leaderQ = a.q; else delete c.leaderQ; delete c.leaderActing; delete c.leaderDoubt; car(a, w.day, 'G'); if (a.role !== 'L') { a.role = 'G'; a.since = w.day; }
  if (both || (!E.hos && sysPres(c) && !c.head)) E.hos = a.id;
  // ahol a kormány élén álló személy az államfő is (elnöki rendszer, vagy a parlament által választott, kormányzó elnök), az új személlyel az államfői megbízatás is újraindul
  if (both || (!c.head && !c.inst.rules)) freshTerm(w, c, a.party);
  logE(w, c, 'hog', `${cap(NM(c.id))}: az új ${sysPres(c) ? 'elnök' : 'kormányfő'} ${fict(a)}${gone}`, after(old, sysPres(c) ? 'elnök' : 'kormányfő', reason, why), a.party, old ? [a.id, old.id] : [a.id]);
}
/**
 * Kormányváltás: a győztes párt elnöke lesz a kormányfő – nem új, véletlen név. Ha a pártnak nincsenek szereplői (gyűjtőpárt vagy helykitöltő tömb),
 * új kitalált szereplő lép hivatalba. A visszaadott név kerül az ország `leader` mezőjébe.
 */
export function hogOf(w: World, c: Country, partyId: string | undefined, why: string[], fresh = false, reason: LeaveReason = LEFT): string {
  if (!c.elite) seedElite(w, c);
  const E = c.elite!, r = rngOf(w, 'elite'), p = c.parties.find((q) => q.id === partyId); let a: Pol | undefined;
  if (p && eligible(p)) { a = (p.leader && E.p[p.leader]?.party === p.id ? E.p[p.leader] : undefined) ?? ensureLeader(w, c, p, r);
    // `fresh`: a tisztséget más személynek kell betöltenie (az elnök nem indult újra): ha eddig a párt elnöke volt a kormányfő, a párt új elnököt választ
    if (fresh && E.hog === a.id) { contest(w, c, p, r, { why, resign: true, centre: centreOf(c.parties) }); a = E.p[p.leader!]; } }
  a ??= mkPol(E, c, r, { party: null, role: 'G', day: w.day, lead: true });
  seatHog(w, c, a, why, reason); return a.name;
}
/** A párt államfőjelöltje: a legismertebb, leginkább megbecsült vezető politikusa (nem a pártelnök). */
export function nominee(c: Country, p: LightParty): Pol | undefined {
  const E = c.elite; if (!E) return undefined; let b: Pol | undefined, bs = -1;
  for (const a of figsOf(E, p.id)) { const s = a.fame + 0.4 * a.t![T.int] + 0.4 * a.t![T.neg] + 0.3 * a.t![T.cha]; if (s > bs) { bs = s; b = a; } } return b;
}
/** az államfőjelölt személyéből eredő, korlátos többlet a közvetlen választáson (log-skálán, legfeljebb ±0,2) */
export function nomineeAppeal(c: Country, p: LightParty): number { const a = nominee(c, p); return a ? clamp(0.25 * (a.t![T.cha] - 0.5) + 0.15 * (a.t![T.com] - 0.5), -0.2, 0.2) : 0; }
/** Közvetlen államfőválasztás (két forduló) a pártok támogatottságából és a jelöltek személyes többletéből, kis szórással; a gyűjtősor nem állít jelöltet. */
export function directHead(c: Country, r: Rng): { win?: LightParty; shares: [string, number][]; note: string } {
  const l = c.parties.filter((p) => !isResidual(p)).map((p) => ({ p, v: p.support * dexp(r.n(0, 0.12) + nomineeAppeal(c, p)) })).sort((a, b) => b.v - a.v), sum = l.reduce((a, x) => a + x.v, 0) || 1, shares = l.slice(0, 5).map((x) => [x.p.short, x.v / sum] as [string, number]);
  if (l.length < 2 || l[0].v / sum > 0.5) return { win: l[0]?.p, shares, note: 'az első fordulóban eldőlt' };
  let a = l[0].v, b = l[1].v; for (const x of l.slice(2)) { const k = x.p.inGov === l[0].p.inGov ? 0.68 : 0.32; a += x.v * 0.8 * k; b += x.v * 0.8 * (1 - k); }
  const t = a / (a + b) + r.n(0, 0.012); return { win: t >= 0.5 ? l[0].p : l[1].p, shares, note: `második forduló: ${pct(Math.max(t, 1 - t))}` };
}
/** Államfőválasztás után: a győztes párt jelöltje lép hivatalba (pártsemleges tisztségnél kilép a pártpolitikából). A visszaadott név kerül az ország `head` mezőjébe. */
export function headOf(w: World, c: Country, partyId: string, neutral: boolean, why: string[], reason: LeaveReason = LEFT): string {
  if (isView(c)) return c.head ?? ''; /* a játszott országban az államfőt a teljes modell választja */ if (!c.elite) seedElite(w, c);
  const E = c.elite!, r = rngOf(w, 'elite'), p = c.parties.find((q) => q.id === partyId), old = E.hos ? E.p[E.hos] : undefined;
  const a = (p && eligible(p) ? nominee(c, p) : undefined) ?? mkPol(E, c, r, { party: null, role: 'H', day: w.day, lead: true });
  const off = old && old.id !== E.hog ? old : undefined, gone = off ? vacate(w, c, off, 'h', reason) : '';
  if (p && a.party === p.id) { for (const f of p.fac ?? []) if (f.head === a.id) rehead(w, c, p, f, r); if (neutral) a.party = null; }
  a.role = 'H'; a.since = w.day; car(a, w.day, 'H'); E.hos = a.id;
  logE(w, c, 'head', `${cap(NM(c.id))}: az új ${c.inst.head.title} ${fict(a)}${gone}`, after(off, 'államfő', reason, why), partyId, [a.id]);
  return a.name;
}
/** Az elnöki rendszer hivatalban lévő elnökének újraindulása: az esély a közhangulatból és a pártja támogatottságának változásából adódik. */
export function renominate(c: Country, inc: LightParty): number { return clamp(0.55 + 0.012 * (c.satisfaction - 45) + 1.5 * (inc.support - (inc.ideo?.e?.[1] ?? inc.support)), 0.3, 0.95); }

/** A kormányfő és az államfő neve a szereplőkön kívül is változhat (katonai hatalomátvétel, utódlás a zárt rendszerben): a tisztséget ilyenkor a név szerinti szereplő viseli. */
/** Az ország vezetőinek (kormányfő, államfő) egyeztetése a szereplőkkel, azonnal: olyan változás után, amely a nevet a rétegen kívül írta át (például trónváltás). */
export function syncElite(w: World, c: Country): void { if (c.elite) sync(w, c, c.elite); }
function sync(w: World, c: Country, E: Elite): void {
  const g = E.hog ? E.p[E.hog] : undefined;
  if ((g?.name ?? '') !== (c.leader || '')) {
    const P = c.pol, why = P?.junta && w.day - P.junta < 45 ? ['katonai hatalomátvétel', `összeomlott stabilitás (${p100(c.stability)}/100)`] : P?.last?.succ !== undefined && w.day - P.last.succ < 45 ? ['utódlás a vezetés élén hosszú uralom után'] : ['változás a kormány élén'];
    if (!c.leader) { if (g) vacate(w, c, g, 'g', LEFT, true); delete E.hog; }
    else { let a: Pol | undefined; for (const id in E.p) if (E.p[id].name === c.leader && E.p[id].role !== 'X') a = E.p[id];
      a ??= c.leaderQ ? real(E, c, c.leader, c.leaderQ, 'G', w) : mkPol(E, c, rngOf(w, 'elite'), { party: null, role: 'G', day: w.day, lead: true, name: c.leader });
      const q = c.leaderQ; seatHog(w, c, a, why); if (q && a.q) c.leaderQ = q; }
  }
  const h = E.hos ? E.p[E.hos] : undefined;
  if (c.head && h?.name !== c.head) {
    if (c.head === c.leader) { if (E.hog) E.hos = E.hog; else delete E.hos; }
    else { let a: Pol | undefined; for (const id in E.p) if (E.p[id].name === c.head && E.p[id].role !== 'X') a = E.p[id];
      a ??= c.headQ ? real(E, c, c.head, c.headQ, 'H', w) : mkPol(E, c, rngOf(w, 'elite'), { party: null, role: 'H', day: w.day, lead: true, name: c.head });
      if (h && h.id !== E.hog) vacate(w, c, h, 'h', LEFT, true); a.role = 'H'; E.hos = a.id; }
  }
  // megszűnt vagy a kormányfőivel egyesült államfői tisztség (például áttérés elnöki rendszerre): a korábbi betöltő nem marad a tisztség birtokosaként nyilvántartva; régi mentésben is itt rendeződik
  else if (!c.head && h && h.id !== E.hog) { vacate(w, c, h, 'h', LEFT, true); delete E.hos; }
}

// ---- a hatalmi kör (court.ts) eszközei: a tömbök vezetői és a hatalom birtokosa ennek a rétegnek a (kitalált) szereplői ----
/** Új kitalált szereplő párt nélkül: hatalmi tömb vezetője (B), kinevezett kormányfő (G) vagy ideiglenes államfő (H). `code`: a pálya első állomása. */
export function figure(w: World, c: Country, r: Rng, role: 'B' | 'G' | 'H', code?: string): Pol {
  if (!c.elite) seedElite(w, c); const a = mkPol(c.elite!, c, r, { party: null, role, day: w.day, lead: true }); a.fame = r2(r.range(0.25, 0.55)); if (code) car(a, w.day, code); return a;
}
/**
 * Tisztség betöltése adott szereplővel a választáson kívül (utódlás, hatalomátvétel, kinevezés): G a kormány, H az állam élére. A név és a tisztséget viselő személy együtt változik;
 * a távozó valós személyről csak semleges, szimulációként jelölt bejegyzés készül, a megengedett okkal (távozott a tisztségből).
 */
export function seatRuler(w: World, c: Country, a: Pol, seat: 'G' | 'H', why: string[]): void {
  act(c, { k: 'seat', a, seat });
  if (!c.elite) seedElite(w, c); const E = c.elite!;
  if (seat === 'G') { const both = !!c.head && c.head === c.leader; seatHog(w, c, a, why); if (both) { c.head = a.name; delete c.headQ; delete c.headActing; delete c.headDoubt; } return; }
  const old = E.hos ? E.p[E.hos] : undefined; if (old === a) { c.head = a.name; return; }
  const off = old && old.id !== E.hog ? old : undefined, gone = off ? vacate(w, c, off, 'h', LEFT) : '';
  E.hos = a.id; c.head = a.name; delete c.headQ; delete c.headActing; delete c.headDoubt; car(a, w.day, 'H'); if (a.role !== 'L') { a.role = 'H'; a.since = w.day; }
  freshTerm(w, c, a.party);
  logE(w, c, 'head', `${cap(NM(c.id))}: az új ${c.inst.head.title} ${fict(a)}${gone}`, after(off, 'államfő', LEFT, why), a.party, old ? [a.id, old.id] : [a.id]);
}
/**
 * Törés (megsemmisített választás, rendkívüli jogrend) a hivatalban lévő kormányoldal alatt: az új rendet a program soha nem köti valós személyhez. Ha a hatalom birtokosa a kezdőnapról ismert valós személy,
 * semleges bejegyzéssel távozik, és a kormányoldal egy kitalált politikusa veszi át a tisztséget; a kormány ugyanaz marad. `seat`: a hatalom birtokosa az államfő (H, ilyenkor a kormányfő is) vagy a kormányfő (G).
 * A választott (nem örökletes) államfői tisztség valós betöltője mindkét esetben távozik; ha a tisztség nem a hatalomé (G), az utód pártsemleges. Az államfői megbízatás vége marad,
 * de az új személy első megbízatását tölti, és a jelölő pártja az utódé (a kormányoldal vezető pártja): enélkül az utód az előd megkezdett ciklusait és jelölő pártját örökölte.
 */
export function stepAside(w: World, c: Country, seat: 'H' | 'G'): void {
  if (isView(c)) { act(c, { k: 'aside', seat }); return; } // a teljes modell maga cseréli le a dokumentált tisztségviselőket (politics/turning.ts: leaveOffice)
  const E = c.elite; if (!E || isNation(w, c.id)) return; const r = rngOf(w, 'elite'), why = ['személycsere a kormányoldalon belül (szimulált esemény)'];
  const p = [...c.parties].filter((q) => q.inGov && eligible(q)).sort((a, b) => b.seats - a.seats || (a.id < b.id ? -1 : 1))[0], until = c.headUntil, holder = E.hos ?? E.hog;
  // A nem örökletes államfői tisztség valós betöltője akkor is távozik, ha a hatalom a kormányfőnél van (seat = G): a törés utáni rend egyik csúcstisztségét sem köti a program valós személyhez.
  // Az uralkodó marad: a trónváltás nem a kormányoldal döntése, és a program nem talál ki lemondást.
  if (E.hos && E.hos !== E.hog && E.p[E.hos]?.q && c.inst.head.by !== 'hereditary') { const hw = seat === 'H' ? why : ['változás az államfői tisztségben (szimulált esemény)'];
    if (p) { c.head = headOf(w, c, p.id, seat === 'G', hw); delete c.headQ; delete c.headActing; delete c.headDoubt; } else seatRuler(w, c, figure(w, c, r, 'H'), 'H', hw); }
  if (E.hog && E.p[E.hog]?.q) seatRuler(w, c, p ? ensured(w, c, p, r) : figure(w, c, r, 'G'), 'G', why);
  if (until != null && (E.hos ?? E.hog) !== holder) { freshTerm(w, c, p?.id, true); c.headUntil = until; }
}
const ensured = (w: World, c: Country, p: LightParty, r: Rng): Pol => (p.leader && c.elite!.p[p.leader]?.party === p.id ? c.elite!.p[p.leader] : ensureLeader(w, c, p, r));
/** Az államfői tisztség megszűnése vagy megüresedése (például az uralkodó távozása köztársaság kikiáltásakor): a név törlődik, a személy semleges bejegyzéssel távozik. */
export function unseatHead(w: World, c: Country): void {
  act(c, { k: 'vacant' });
  const E = c.elite, old = E?.hos ? E.p[E.hos] : undefined; if (E && old && old.id !== E.hog) vacate(w, c, old, 'h', LEFT, true);
  if (E) delete E.hos; delete c.head; delete c.headQ; delete c.headActing; delete c.headDoubt; if (!c.inst.rules && !isView(c)) { delete c.headUntil; delete c.headTerms; delete c.headParty; } // a betöltetlen tisztségnek nincs megbízatása
}
/** Kitalált szereplő kikerül a hatalmi körből (leváltás, bukás): visszavonultként marad a krónikában. */
export function dismiss(w: World, c: Country, a: Pol, why: string[], quiet = false): void {
  const E = c.elite; if (!E || a.q || a.role === 'X') return; car(a, w.day, 'P'); a.role = 'X'; a.out = w.day;
  logE(w, c, 'retire', `${fict(a)} kikerült a hatalmi körből`, why, null, [a.id], quiet); prune(E);
}
/** A hatalmi kör egy (kitalált) tagja pártpolitikussá válik: csatlakozik a megadott párthoz, vagy – ha annak még nincs elnöke – az élére áll. A saját álláspontja a párt vonala körül alakul ki. */
export function joinParty(w: World, c: Country, a: Pol, p: LightParty, r: Rng, why: string[]): void {
  const E = c.elite; if (!E || a.q) return; if (!p.ideo) p.ideo = makeIdeo(bornLight(c, p), w.day);
  a.party = p.id; a.since = w.day; car(a, w.day, 'D', p.id); profile(a, p.ideo.v, r, undefined, 1.2);
  if (p.leader && E.p[p.leader]?.party === p.id) { a.role = 'F'; a.fame = r2(clamp(a.fame + 0.15, 0, 0.9)); } else seedParty(w, c, E, p, r, { k: 1, leader: a, figs: 2 });
  logE(w, c, 'defect', `${fict(a)} a hatalmi körből az ellenzékhez csatlakozott: ${p.short}`, why, p.id, [a.id]);
}

/** A megnyitáskor alakult (még elnök nélküli) pártok azonnal megkapják az alapítójukat – nem csak a következő havi lépésben: a párt és az elnöke együtt jelenik meg. */
export function foundLeaders(w: World, c: Country): void {
  const E = c.elite; if (!E || isView(c)) return; /* a játszott országban az új pártokat a lezárás alapítja meg, valódi elnökkel */ const r = rngOf(w, 'elite');
  for (const p of c.parties) if (p.ideo && eligible(p)) { const L = p.leader ? E.p[p.leader] : undefined; if (!L || L.party !== p.id || L.role !== 'L') ensureLeader(w, c, p, r); }
}

/** az áramlat élére új vezető kerül: a hozzá legközelebb álló, áramlatot nem vezető politikus, ennek híján új szereplő */
function rehead(w: World, c: Country, p: LightParty, f: LightFaction, r: Rng): void {
  const E = c.elite!, v = p.ideo!.v, heads = new Set((p.fac ?? []).map((q) => q.head)), tg = AX.map((j) => v[j] + (f.lean?.[j] ?? 0)); let b: Pol | undefined, bd = 9;
  for (const a of figsOf(E, p.id)) if (!heads.has(a.id) && a.id !== p.leader) { const d = d4(a.pos!, tg); if (d < bd) { bd = d; b = a; } }
  f.head = (b ?? rise(w, c, p, r, f.lean)).id;
}
const tenure = (E: Elite, a: Pol, day: number): void => { const m = (day - a.since) / 30.44, s = E.s; s.tn = (s.tn ?? 0) + 1; s.tm = Math.round((s.tm ?? 0) + m); const k = m < 24 ? 't0' : m < 60 ? 't1' : m < 120 ? 't2' : 't3'; s[k] = (s[k] ?? 0) + 1; };
/** a visszavonultak közül a legutóbbi kettő marad meg (a pályájuk még megnézhető; a jellemzőik már nem kellenek), a régebbiek kikerülnek az állapotból */
function prune(E: Elite): void {
  const out: Pol[] = []; for (const id in E.p) { const a = E.p[id]; if (a.role === 'X' && id !== E.hog && id !== E.hos) { out.push(a); delete a.t; delete a.pos; delete a.st; delete a.cm; delete a.el; delete a.gr; } }
  if (out.length <= 2) return; out.sort((a, b) => (a.out ?? 0) - (b.out ?? 0)); for (const a of out.slice(0, out.length - 2)) delete E.p[a.id];
}
function retire(w: World, c: Country, a: Pol, why: string[], centre: number[], r: Rng): void {
  const E = c.elite!, p = a.party ? c.parties.find((q) => q.id === a.party) : undefined, wasL = !!p && p.leader === a.id && a.role === 'L', head = !!p?.fac?.some((f) => f.head === a.id);
  if (wasL) { car(a, w.day, 'l'); tenure(E, a, w.day); }
  a.role = 'X'; a.out = w.day; car(a, w.day, 'X');
  logE(w, c, 'retire', `${fict(a)} visszavonult a közélettől${p ? ` (${p.short})` : ''}`, why, a.party, [a.id], !wasL && !head && a.fame < 0.45);
  if (p?.ideo) { for (const f of p.fac ?? []) if (f.head === a.id) rehead(w, c, p, f, r); if (wasL) contest(w, c, p, r, { why: [`${fict(a)} visszavonult`, ...why], resign: true, centre, out: a }); }
  prune(E);
}

const wf0 = (fac: LightFaction[], a: Pol): string => { const f = fac.find((q) => q.head === a.id); return f ? `${f.name}, súlya ${p100(f.share)}%` : ''; };
export interface Ctx { why: string[]; /** a hivatalban lévő elnök nem indul */ resign: boolean; centre: number[]; /** a legtöbbet nyerő versenytárs profilja: oda távoztak a szavazók */ rival?: number[]; /** a vereség súlya 0…1 */ sev?: number; /** felhatalmazás az irányváltásra 0…1: mekkora vereség vagy visszaesés után választ a párt */ mand?: number; out?: Pol; /** a párt ezen a választáson kikerült a kormányból: a kormányfői tisztségről a kormányváltás dönt, nem a pártelnök-választás */ lost?: boolean }
/**
 * Elnökválasztás egy pártban. A jelöltek a párt legambiciózusabb vezető politikusai (és a hivatalban lévő elnök, ha nem mondott le). A párt testülete dönt:
 * a tagság súlypontjához (az áramlatok súlyával számolt, a párt saját irányában kissé kijjebb eső középhez) való közelség és a választhatóság (közelség ahhoz, ahová a párt szavazói távoztak, ennek híján a választói középhez)
 * között a párt gyakorlatiassága és kormányzati ambíciója súlyoz; ehhez jön a karizma, a vezetői képesség, az ismertség és a saját áramlat súlya. Rögzített irány nincs:
 * hogy a párt mérséklődik vagy élesebb hangra vált, az a győztes saját álláspontjából és stílusából következik. Visszatérési érték: az irány, ha új elnök lett; különben null.
 */
export function contest(w: World, c: Country, p: LightParty, r: Rng, o: Ctx): 'mod' | 'rad' | 'same' | null {
  const E = c.elite!, x = p.ideo!, v = x.v, fac = p.fac ?? [], cur = p.leader ? E.p[p.leader] : undefined, old = cur && cur.role === 'L' && cur.party === p.id ? cur : o.out;
  let figs = figsOf(E, p.id); if (!figs.length) figs = [rise(w, c, p, r)];
  const cand = figs.sort((a, b) => b.t![T.amb] * (0.5 + b.fame) - a.t![T.amb] * (0.5 + a.fame) || (a.id < b.id ? -1 : 1)).slice(0, 3); if (old && !o.resign && old.role === 'L') cand.push(old);
  // a tagság súlypontja: az áramlatok súlyával számolt közép, a párt saját irányában valamivel kijjebb (a tagság elvhűbb a párt nyilvános vonalánál – annál inkább, minél kevésbé gyakorlatias és minél radikálisabb a párt);
  // a tagság a párt hangjánál élesebbet vár, ha mély az elégedetlenség, szelídebbet, ha nyugodt az ország
  const K = crisisOf(c), act = 0.02 + 0.07 * (1 - v[D.prag]) + 0.05 * v[D.rad]; let on = 0; for (const j of AX) on += (v[j] - o.centre[j]) ** 2; on = Math.sqrt(on) + 0.05;
  const mem = AX.map((j) => v[j] + fac.reduce((s, f) => s + f.share * (f.lean?.[j] ?? 0), 0) + act * (v[j] - o.centre[j]) / on), mRad = v[D.rad] + 0.4 * act + 0.12 * (K - 0.3), tgt = o.rival ? AX.map((j) => v[j] + 0.5 * (o.rival![j] - v[j])) : o.centre;
  let mr = 0, ms = 0; for (const q of c.parties) if (q.ideo) { mr += q.support * q.ideo.v[D.rad]; ms += q.support; }
  const tRad = o.rival ? v[D.rad] + 0.5 * (o.rival[D.rad] - v[D.rad]) : ms ? mr / ms : v[D.rad], wM = 0.35 + 1.1 * (1 - v[D.prag]), wE = 0.25 + 0.8 * v[D.prag] + 0.5 * v[D.amb] * (p.inGov ? 0.6 : 1);
  const sc = cand.map((a) => { const f = fac.find((q) => q.head === a.id), inc = a === old;
    const m = -4 * wM * (d4(a.pos!, mem) + 0.5 * Math.abs(a.st![0] - mRad)), e = -4 * wE * (d4(a.pos!, tgt) + 0.5 * Math.abs(a.st![0] - tRad)), per = 0.5 * a.t![T.cha] + 0.4 * a.t![T.lead] + 0.2 * a.fame, back = inc ? 0.4 * (fac[0]?.share ?? 0.5) + 0.3 * (standing(a, w.day) - 0.5) - 0.35 * (o.sev ?? 0.3) : f ? 0.6 * f.share : 0;
    return { a, m, e, per, back, s: m + e + per + back + r.n(0, 0.07) }; }).sort((a, b) => b.s - a.s);
  const win = sc[0].a, second = sc[1]; p.lc = w.day; E.s.contest = (E.s.contest ?? 0) + 1;
  if (win === old) { // a kihívott elnök megvédte a tisztségét
    if (second) { second.a.gr = w.day; car(second.a, w.day, 'C'); const f = fac.find((q) => q.head === second.a.id); if (f) f.loyalty = r3(clamp(f.loyalty - 0.08, 0.05, 0.95)); }
    logE(w, c, 'challenge', `${p.short}: ${fict(win)} megtartotta a párt vezetését${second ? `; kihívója ${fict(second.a)} volt` : ''}`, [...o.why, `az elnök tekintélye a pártban: ${p100(standing(win, w.day))}/100`], p.id, second ? [win.id, second.a.id] : [win.id]);
    return null;
  }
  if (old && old.role === 'L') { car(old, w.day, 'l'); tenure(E, old, w.day); old.role = 'F'; old.since = w.day; if (!o.resign) old.gr = w.day; }
  if (second && second.a !== old) { second.a.gr = w.day; car(second.a, w.day, 'C'); }
  win.role = 'L'; win.since = w.day; win.el = [0, 0]; if (win.gr) win.gr = 0; car(win, w.day, 'L'); win.fame = r2(clamp(win.fame + 0.2, 0, 0.95)); p.leader = win.id;
  // vereség vagy tartós visszaesés után az új elnök felhatalmazást kap az irányváltásra: a megbízatása első két évében erősebben húzza a pártot (stepElite)
  if (o.mand && o.mand > 0.05) p.lm = r2(o.mand); else if (p.lm) p.lm = 0; // (a pártok mezőit nem töröljük: a törlés lassú elérésűvé tenné az objektumot)
  // a stílus alapvonala az új elnökével együtt mozdul; a korábbi irányváltás lendülete megszűnik
  const an = (x.an ??= [x.v0[D.rad], x.v0[D.pop]]); an[0] = clamp(an[0] + 0.6 * (win.st![0] - v[D.rad]), 0.05, 0.95); an[1] = clamp(an[1] + 0.6 * (win.st![1] - v[D.pop]), 0.05, 0.95); if (x.mo) { delete x.mo; delete x.mt; }
  // az áramlatok: a győztesé megerősödik, a tőle távol állók hűsége csökken
  const wl = AX.map((j) => win.pos![j] - v[j]), wf = fac.find((f) => f.head === win.id);
  for (const f of fac) { if (f === wf) { f.share += 0.08; f.loyalty = Math.max(f.loyalty, 0.78); } else f.loyalty = r3(clamp(f.loyalty - clamp(2.4 * (2 * d4(f.lean ?? [0, 0, 0, 0], wl) - 0.04), -0.05, 0.25), 0.05, 0.95)); } shares(fac); p.coh = cohOf(fac);
  // az irány: a győztes hangja élesebb vagy szelídebb a pártjáénál, és a választói középtől távolabb vagy ahhoz közelebb áll-e (előjeles vetület)
  const turn = win.st![0] - v[D.rad] + along(win.pos!, v, o.centre), kind = turn > 0.035 ? 'rad' : turn < -0.035 ? 'mod' : 'same';
  // a döntő szempont: miben volt a legnagyobb az előnye a második helyezetthez képest
  const dm = second ? sc[0].m - second.m : 0, de = second ? sc[0].e - second.e : 0, dp = second ? sc[0].per - second.per : 0, db = second ? sc[0].back - second.back : 0, top = Math.max(dm, de, dp, db);
  const why = [...o.why, !second ? 'egyetlen jelöltként választották meg' : top === dp ? `személyes tekintélye döntött (karizma ${p100(win.t![T.cha])}/100, vezetői képesség ${p100(win.t![T.lead])}/100, ismertség ${p100(win.fame)}/100)` : top === db ? `a párt legerősebb szervezett áramlata állt mögötte${wf0(fac, win) ? ` (${wf0(fac, win)})` : ''}` : top === dm ? `a tagság súlypontjához ő állt a legközelebb (${v[D.prag] < 0.45 ? 'elvhű, alkura kevéssé hajló párt' : K > 0.5 ? 'mély elégedetlenség: a tagság élesebb hangot vár' : 'az áramlatok erőviszonya'})` : o.rival ? 'a választhatóság döntött: ő áll a legközelebb ahhoz, ahová a párt szavazói távoztak' : 'a választhatóság döntött: ő áll a legközelebb a választói középhez'];
  const dir = kind === 'mod' ? ' – mérsékeltebb irány' : kind === 'rad' ? ' – élesebb hang, a saját tábor felé' : '';
  evI(x, { d: w.day, k: 'leader', t: `Új pártelnök: ${fict(win)}${dir}`, why: [why[0], why[why.length - 1]] }, logCap(p));
  logE(w, c, 'leader', `${p.short}: az új pártelnök ${fict(win)}${dir}`, why, p.id, old ? [win.id, old.id] : [win.id]); E.s[kind] = (E.s[kind] ?? 0) + 1;
  if (p.support >= 0.2) tell(w, c, 0.5, `${cap(NM(c.id))}: új elnök ${p.short} élén`, why);
  // a kormány vezető pártjának új elnöke veszi át a kormányt, ha addig is a párt elnöke volt a kormányfő (elnöki rendszerben az elnök megbízatása a választásig szól)
  if (old && E.hog === old.id && p.inGov && !sysPres(c) && leadGov(c) === p) seatHog(w, c, win, [`a kormány vezető pártjának (${p.short}) új elnöke lett`]);
  // parlamentáris rendszerben a kezdőnap óta hivatalban lévő (dokumentált) kormányfő megbízatása is a pártjáé: ha a kormányt vezető párt a visszaesése vagy a veresége miatt
  // választ új elnököt, az új elnök veszi át a kormányt (a távozás semleges, szimulációként jelölt esemény; a pártelnök életkor miatti visszavonulása nem érinti a kormányfőt)
  else if (o.mand !== undefined && !o.lost && p.inGov && leadGov(c) === p && (c.inst.system === 'parliamentary' || c.inst.system === 'monarchy') && E.hog && E.p[E.hog]?.q && !E.p[E.hog].party)
    seatHog(w, c, win, [`a kormányt vezető párt (${p.short}) a visszaesése után új elnököt választott`, 'parlamentáris rendszerben a kormányfő a pártja bizalmából van hivatalban']);
  return kind;
}

/** Egy áramlat a vezetője mögött kiválik, és új pártot alapít: az áramlat irányát és a támogatottság egy részét viszi magával, a szülőpárt elkötelezettségét örökli. */
function splitOff(w: World, c: Country, p: LightParty, f: LightFaction, r: Rng, why: string[]): boolean {
  const E = c.elite!, x = p.ideo!, head = E.p[f.head], lean = f.lean ?? [0, 0, 0, 0]; if (!head?.pos || head.id === p.leader || c.parties.length >= 9) return false;
  const v = [...x.v], y = ymd(w.day).y; for (const j of AX) v[j] = c01(0.6 * (x.v[j] + 1.6 * lean[j]) + 0.4 * head.pos[j]);
  v[D.rad] = c01(0.5 * x.v[D.rad] + 0.5 * head.st![0] + 0.25 * (extreme(v) - extreme(x.v))); v[D.pop] = c01(0.5 * x.v[D.pop] + 0.5 * head.st![1]); v[D.amb] = 0.6;
  let bi = 0; for (const j of AX) if (Math.abs(lean[j]) > Math.abs(lean[bi])) bi = j;
  const nm = NEWP[bi], hi = lean[bi] > 0 ? 2 : 0, take = clamp(f.share * (0.7 + 0.6 * head.fame + 0.4 * (head.t![T.cha] - 0.5)), 0.08, 0.45);
  let id = `${c.id}-s${y}${c.parties.length}`, short = nm[hi + 1]; while (c.parties.some((q) => q.id === id)) id += '0'; for (let i = 2; c.parties.some((q) => q.short === short); i++) short = nm[hi + 1] + i;
  const fnd = `Kiválás ${p.short} pártból: ${f.name}, ${fict(head)} vezetésével`;
  const q: LightParty = { id, name: `${nm[hi]} (${p.short})`, short, color: r.pick(COLORS), seats: 0, support: p.support * take, inGov: false, documented: false, ideo: { v, s: 'e'.repeat(ND), ref: `a szimulációban alakult: kivált ${p.short} pártból`, v0: [...v], hist: [snapIdeo(w.day, v)], log: [{ d: w.day, k: 'founded', t: fnd, why }], lab: label(v) } };
  initParty(q); q.dc = 0; q.low = 0; q.born = w.day; q.leader = head.id; q.coh = 0.8; c.parties.push(q); p.support *= 1 - take; p.sd = w.day;
  head.party = id; head.role = 'L'; head.since = w.day; head.el = [0, 0]; if (head.gr) head.gr = 0; car(head, w.day, 'S', id); head.fame = r2(clamp(head.fame + 0.15, 0, 0.95)); q.lb = r4(appeal(head, w.day));
  // akik közelebb állnak az új párthoz, vele tartanak (legfeljebb ketten); a szülőpártban az áramlat megszűnik
  const movers = figsOf(E, p.id).filter((a) => a.id !== head.id && !(p.fac ?? []).some((g) => g.head === a.id) && d4(a.pos!, v) + 0.03 < d4(a.pos!, x.v)).slice(0, 2); for (const a of movers) { a.party = id; car(a, w.day, 'D', id); }
  q.fac = [{ name: 'derékhad', share: 1, loyalty: 0.8, head: (movers[0] ?? rise(w, c, q, r)).id, lean: [0, 0, 0, 0] }];
  p.fac = (p.fac ?? []).filter((g) => g !== f); for (const g of p.fac) g.loyalty = r3(clamp(g.loyalty + 0.05, 0.05, 0.95)); shares(p.fac); p.coh = cohOf(p.fac);
  for (const j of AX) addI(x, 'faction', j, -0.4 * f.share * lean[j]);
  evI(x, { d: w.day, k: 'split', t: `Pártszakadás: kivált ${f.name} (${fict(head)})`, why }, logCap(p));
  logE(w, c, 'split', `Pártszakadás ${inCountry(NM(c.id))}: ${p.short} pártból kivált ${f.name}, ${fict(head)} új pártot alapított (${q.name})`, why, p.id, [head.id]);
  tell(w, c, 0.4, `Pártszakadás ${inCountry(NM(c.id))}: kettévált ${p.short}`, why);
  return true;
}
/** Képviselet nélkül maradt, elenyésző támogatottságú (a szimulációban alakult) párt beolvad a hozzá legközelebb álló pártba; ha ilyen nincs, megszűnik. */
function fold(w: World, c: Country, p: LightParty, r: Rng, reason = 'a legutóbbi választáson nem szerzett képviselői helyet'): string | null {
  const E = c.elite!, v = p.ideo!.v; let q: LightParty | undefined, qd = 0.12; for (const o of c.parties) if (o !== p && o.ideo && o.leader && eligible(o)) { const d = d4(v, o.ideo.v); if (d < qd) { qd = d; q = o; } }
  const why = [`támogatottsága ${pc(p.support)}`, reason, q ? `a hozzá legközelebb álló párt: ${q.short} (távolság ${p100(2 * qd)}/100)` : 'nincs hozzá közel álló párt'];
  let moved = 0; for (const id in E.p) { const a = E.p[id]; if (a.party !== p.id || a.role === 'X' || id === E.hog || id === E.hos) continue;
    if (q && a.t && a.pos && moved < 2 && (a.role === 'L' || d4(a.pos, q.ideo!.v) < 0.12)) { if (a.role === 'L') { car(a, w.day, 'l'); tenure(E, a, w.day); } a.party = q.id; a.role = 'F'; a.since = w.day; car(a, w.day, 'D', q.id); moved++; }
    else { a.role = 'X'; a.out = w.day; car(a, w.day, 'X'); E.s.retire = (E.s.retire ?? 0) + 1; } }
  if (q) { q.support += p.support; evI(q.ideo!, { d: w.day, k: 'merge', t: `Beolvadt: ${p.short}`, why }, logCap(q)); }
  c.parties.splice(c.parties.indexOf(p), 1); prune(E); void r;
  logE(w, c, 'merge', q ? `${p.name} beolvadt: ${q.short} része lett` : `${p.name} megszűnt`, why, q?.id ?? null); return q?.id ?? null;
}
/** Tartósan életképtelen párt beolvadása vagy megszűnése (a pártrendszer megújulása hívja: src/polity/renewal.ts); a visszaadott érték a befogadó párt azonosítója. */
export const foldParty = fold;
/** Egy párt kiesett a pártrendszerből (a választói modellben új erő lépett a helyére): a szereplői visszavonulnak; a hivatalban lévő kormány- vagy államfő párt nélkül marad a tisztségében. */
export function partyGone(w: World, c: Country, p: LightParty): void {
  const E = c.elite; if (!E) return;
  for (const id in E.p) { const a = E.p[id]; if (a.party !== p.id || a.role === 'X') continue;
    if (id === E.hog || id === E.hos) { a.party = null; if (a.role !== 'H') a.role = 'G'; continue; }
    if (a.role === 'L') { car(a, w.day, 'l'); tenure(E, a, w.day); } a.role = 'X'; a.out = w.day; car(a, w.day, 'X'); E.s.retire = (E.s.retire ?? 0) + 1; }
  if (p.leader) logE(w, c, 'merge', `${p.name} kiesett a pártrendszerből`, [`támogatottsága ${pc(p.support)}-ra esett`, `elégedetlenség (${Math.round(c.satisfaction)}/100): a helyén új politikai erő jelent meg`], null);
  prune(E);
}
/** a legkevésbé hű, elég nagy súlyú áramlat (a derékhadon és az elnök saját áramlatán kívül) */
function weakest(E: Elite, p: LightParty, minShare: number): LightFaction | undefined {
  let b: LightFaction | undefined; for (const f of (p.fac ?? []).slice(1)) if (f.share >= minShare && f.head !== p.leader && E.p[f.head]?.pos && (!b || f.loyalty < b.loyalty)) b = f; return b;
}
/** a kiválás esélyének szorzója: kis pártból, illetve a bejutási küszöb alá eső várható támogatottsággal ritkán válik ki áramlat */
const viable = (c: Country, p: LightParty, f: LightFaction): number => (p.support < 0.1 ? 0 : p.support * f.share < Math.max(0.03, c.inst.electoral.threshold) ? 0.3 : 1);
/** Eldöntetlen irányvita vereség után: ha van elégedetlen, elég erős áramlat, a vezetője mögött kiválhat. Az esély az áramlat hűségéből és a vezetője jelleméből adódik. */
export function splitWing(w: World, c: Country, p: LightParty, why: string[]): boolean {
  const E = c.elite; if (!E || !p.fac || !p.ideo) return false; const f = weakest(E, p, 0.15); if (!f) return false;
  const h = E.p[f.head], pS = clamp(0.15 + 1.5 * (0.5 - f.loyalty) + 0.3 * (h.t![T.amb] - 0.5) - 0.3 * (h.t![T.loy] - 0.5), 0, 0.7) * viable(c, p, f), r = rngOf(w, 'elite');
  return r.f() < pS && splitOff(w, c, p, f, r, [...why, `${f.name}: a párthoz való hűsége ${p100(f.loyalty)}/100, súlya ${p100(f.share)}%`]);
}

/**
 * Választás után, pártonként: az elnök mérlege, és – világos vereség vagy a kormány elvesztése után – lemondás vagy kihívás. Az esély a vereség súlyából, az ismételt vereségből,
 * az elnök tekintélyéből és a párt egységéből adódik. Ha új elnök lett, a párt irányváltása az ő személyéből következik (a visszatérési érték az irány), és a vesztes áramlat kiválhat;
 * ha nincs elnökválasztás (null), a párt személytelen válasza érvényes (regime.ts: respond).
 */
export function eliteAfterElection(w: World, c: Country, p: LightParty, o: { was: number; rel: number; lostGov: boolean; gains: { id: string; ideo?: Ideo; gain: number }[]; centre: number[]; year: number }): 'mod' | 'rad' | 'same' | null {
  const E = c.elite, x = p.ideo; if (!E || !x || !p.leader || !eligible(p)) return null; const L = E.p[p.leader]; if (!L || !L.t) return null;
  const defeat = o.rel <= -0.18 && o.was - p.support >= 0.025, el = (L.el ??= [0, 0]); if (defeat) el[1]++; else if (o.rel >= 0.15 || (p.inGov && !o.lostGov && leadGov(c) === p)) el[0]++;
  if (!defeat && !o.lostGov) return null;
  const r = rngOf(w, 'elite'), sev = defeat ? clamp(-o.rel * 2, 0.3, 1) : 0.3, lost = (x.lost ?? 0) + (defeat ? 1 : 0), S = standing(L, w.day), coh = p.coh ?? 0.7;
  const pC = clamp(0.1 + 0.6 * sev + (o.lostGov ? 0.2 : 0) + 0.15 * Math.min(2, lost) - 0.5 * S - 0.25 * (coh - 0.5), 0.03, 0.95);
  if (r.f() >= pC) return null;
  const resign = r.f() < clamp(0.25 + 0.5 * sev + 0.3 * (L.t[T.int] - 0.5) - 0.4 * (L.t[T.amb] - 0.5) + (o.lostGov ? 0.15 : 0), 0.1, 0.9);
  const top = o.gains.filter((q) => q.id !== p.id && q.ideo && q.gain > 0.015).sort((a, b) => b.gain - a.gain)[0];
  const why = [defeat ? `választási vereség ${o.year}: ${pc(o.was)} → ${pc(p.support)}` : `a párt ${o.year}-ben kikerült a kormányból`, ...(defeat && o.lostGov ? ['a párt elvesztette a kormányzást'] : []), ...(lost >= 2 ? ['ismételt vereség'] : []), resign ? `${fict(L)} lemondott` : `${fict(L)} nem mondott le, kihívója akadt (a párt egysége ${p100(coh)}/100)`];
  const kind = contest(w, c, p, r, { why, resign, centre: o.centre, rival: top?.ideo?.v, sev, mand: defeat ? sev : 0.3, lost: o.lostGov });
  if (!kind) return null;
  if (defeat) x.lost = lost;
  // a vesztes oldal: az új elnöktől távol álló, hűségét vesztett áramlat a vezetője mögött kiválhat
  const f = weakest(E, p, 0.18);
  if (f && f.loyalty < 0.32 && w.day - (p.sd ?? -99999) > 1000) { const h = E.p[f.head], pS = clamp(1.6 * (0.32 - f.loyalty) + 0.3 * (h.t![T.amb] - 0.5) - 0.3 * (h.t![T.loy] - 0.5) + (lost >= 2 ? 0.12 : 0), 0, 0.6) * viable(c, p, f);
    if (r.f() < pS) splitOff(w, c, p, f, r, [`az elnökválasztás után ${f.name} hűsége ${p100(f.loyalty)}/100-ra esett (súlya ${p100(f.share)}%)`, why[0]]); }
  return kind;
}

/**
 * A dokumentált kormányfői tisztség rendes forgása: évi esély rendszertípusonként, a választáson, a pártelnökváltáson és a hatalmi fordulatokon kívül. TISZTSÉGI szabály, nem a személyről szól: egyetlen bemenete az ország
 * kormányformája (sem a személy, sem a hivatali ideje, sem a párt támogatottsága nem számít bele). Levezetés (docs/TESZTEREDMENYEK.md, „A dokumentált kormányfők hivatali ideje”): a játék keltezett tisztségtáblájában
 * (data/people/world.json, 2017–2026) a kormányfők évi kilépési rátája mínusz az, amit a szimuláció a többi úton már előállít. Parlamentáris: 22,4% − 8,6%; félelnöki: 44,0% − 17,3%; elnöki, külön kormányfővel: 17,7% − 8,8%.
 * A mért ráta a hivatali idővel nem változik kimutathatóan (0–6 év: 23%, 6 év felett: 21%), ezért az esély állandó. Ahol az elnök maga a kormányfő, a megbízatás a határidejéig szól (constitution.ts: headElection);
 * a 2-nél magasabb rezsimtípusokban a kormányfő sorsáról a hatalmi kör modellje dönt (court.ts).
 */
export const OFFICE_EXIT = { parl: 0.137, semi: 0.267, pres: 0.089 };
export function officeExit(c: Country, /** a játszott országban az államfő a teljes modell szereplője, ezért a hívó mondja meg, hogy az elnök maga a kormányfő-e; a hatalmi kör modellje ott nem fut, ezért a szabály a versengő rendszerre (3) is érvényes (a mért és a szimulált ráta különbsége ott is ekkora: 12,9%) */ home?: { same: boolean }): number {
  const P = c.pol, s = c.inst.system; if (!P || P.junta || P.unel || P.regime > (home ? 3 : 2) || !elected(c) || c.inst.rules?.head.by === 'college') return 0;
  return s === 'semipresidential' ? OFFICE_EXIT.semi : s === 'presidential' ? ((home ? home.same : !c.head || c.head === c.leader) ? 0 : OFFICE_EXIT.pres) : OFFICE_EXIT.parl;
}
/**
 * Határidő nélküli (élethossziglani vagy meg nem szabott idejű) tisztség megüresedésének évi esélye a betöltő életkorából és a hivatalban töltött éveiből: 60 éves korig alacsony, utána gyorsan nő, 89 éves kor felett évi 26%
 * (plusz évi 0,2 százalékpont a hivatalban töltött évenként). Kitalált és dokumentált személyre ugyanaz a szabály: a dokumentált személy születési éve adat (Wikidata), a szöveg az életkorát soha nem említi, a távozás
 * oka nála mindig a megengedett semleges mondat, és a modell az okot (visszavonulás, lemondás, halál) nem állítja. Ismeretlen születési évnél (`age` = 0) csak a hivatali idő számít, évi 9%-os felső korláttal.
 */
export const lifeExit = (age: number, T: number): number => (age > 0 ? 0.004 + 0.1 * clamp((age - 60) / 18, 0, 1.6) ** 2 + 0.002 * T : Math.min(0.09, 0.008 + 0.003 * T));
/** a fenti évi ráta esélye `months` hónapra */
export const exitChance = (rate: number, months: number): number => 1 - dexp((-rate * months) / 12);
/** A dokumentált kormányfői tisztség féléves kérdése (officeExit). Az utód a kormány vezető pártjának elnöke, ennek híján párt nélküli kitalált szereplő. */
function realExit(w: World, c: Country, E: Elite, r: Rng): void {
  const g = E.hog ? E.p[E.hog] : undefined, rate = officeExit(c); if (!g?.q || !rate || (c.pol!.rc?.own && c.pol!.rc.r === g.id)) return; // ahol a hatalom birtokosának távozásáról a hatalmi kör modellje dönt, ott nem ez a szabály érvényes
  if (r.f() >= exitChance(rate, 6)) return;
  const why = ['a tisztséget a kormányoldal politikusa veszi át'], name = g.name; c.leader = hogOf(w, c, leadGov(c)?.id, why);
  tell(w, c, 0.4, `${cap(NM(c.id))}: ${name} távozott a tisztségből, az új kormányfő ${fict(E.p[E.hog!])}`, after(g, 'kormányfő', LEFT, why));
}

/** Féléves lépés országonként: visszavonulás, utánpótlás, kihívás tartós visszaesés után, új áramlat, szakadás, átlépés. Minden esély az állapotból számolt. */
function careers(w: World, c: Country, E: Elite, centre: number[]): void {
  const r = rngOf(w, 'elite'), y = ymd(w.day).y, ids = new Set(c.parties.map((p) => p.id));
  realExit(w, c, E, r);
  for (const a of Object.values(E.p)) { if (a.q || a.role === 'X' || !a.t) continue;
    if (a.party && !ids.has(a.party)) { if (a.id === E.hog || a.id === E.hos) { a.party = null; if (a.role !== 'H') a.role = 'G'; } else retire(w, c, a, ['a pártja megszűnt (kiesett a pártrendszerből)'], centre, r); continue; }
    if (a.role === 'H' || a.role === 'G' || a.id === c.pol?.rc?.r) continue; // a hivatal a megbízatás végéig vagy a kormányváltásig szól; a hatalmi kör élén állóról a court.ts dönt
    const age = y - a.born, bitter = !!a.gr && w.day - a.gr < 800, h = 0.07 * clamp((age - 58) / 14, 0, 1.6) ** 2 + (bitter ? 0.03 + 0.06 * (1 - a.t[T.amb]) : 0);
    if (h > 0 && r.f() < h) retire(w, c, a, [...(age > 58 ? [`${age} éves`] : []), ...(bitter ? ['alulmaradt a párt vezetéséért folyó versenyben'] : [])], centre, r);
    else if (a.pos && a.role === 'F') { const v = c.parties.find((p) => p.id === a.party)?.ideo?.v; if (v) for (const j of AX) a.pos[j] = r2(c01(a.pos[j] + 0.04 * a.t[T.loy] * (v[j] - a.pos[j]))); } // a hűséges szereplő lassan a párt vonalához igazodik
    else if (a.st && a.role === 'L' && w.day - a.since >= 730) { // a megbízatása első két évében a párt követi az elnökét; később az elnök hangja is alkalmazkodik a pártja hangulatához: az ambiciózusé gyorsabban, az elveihez ragaszkodóé (magas integritás) lassabban
      const v = c.parties.find((p) => p.id === a.party)?.ideo?.v, q = 0.25 * clamp(0.5 + 0.8 * (a.t[T.amb] - 0.5) - 0.8 * (a.t[T.int] - 0.5), 0.1, 1);
      if (v) { a.st[0] = r2(c01(a.st[0] + q * (v[D.rad] - a.st[0]))); a.st[1] = r2(c01(a.st[1] + q * (v[D.pop] - a.st[1]))); } }
  }
  const by = new Map<string, Pol[]>(); for (const id in E.p) { const a = E.p[id]; if (a.party && a.role === 'F' && a.t) { const l = by.get(a.party); if (l) l.push(a); else by.set(a.party, [a]); } }
  for (const p of [...c.parties]) { const x = p.ideo; if (!x || !p.leader) continue; const L = E.p[p.leader]; if (!L?.t) continue;
    const v = x.v, pk = p.pk ?? p.support, decline = clamp(1 - p.support / pk, 0, 0.6), fac = p.fac ?? [], coh = p.coh ?? 0.7, figs = (by.get(p.id) ?? []).filter((a) => a.party === p.id && a.role === 'F'), heads = new Set(fac.map((f) => f.head));
    // beolvadás vagy megszűnés: a szimulációban alakult, képviselet nélkül maradt, elenyésző támogatottságú párt
    if (!p.documented && p.seats === 0 && !p.inGov && p.support < 0.03 && w.day - x.hist[0][0] > 1100 && c.lastElection > x.hist[0][0] + 200 && c.parties.length > 3 && !c.upper?.seats[p.id]
      && r.f() < clamp(0.25 + 0.5 * (0.03 - p.support) / 0.03 + 0.3 * (0.5 - L.t[T.amb]), 0.05, 0.8)) { fold(w, c, p, r); continue; }
    // utánpótlás: a párt méretéhez illő vezető kör
    if (figs.length < wantFigs(p.support) && r.f() < 0.5) figs.push(rise(w, c, p, r));
    // kihívás az elnökkel szemben: tartós visszaesés, megosztott párt, hosszú hivatali idő és ellenzéki lét, kopó tekintély és ambiciózus vetélytárs együtt adja az esélyt
    if (w.day - L.since > 550 && w.day - (p.lc ?? -99999) > 700) { let amb = 0; for (const a of figs) amb = Math.max(amb, a.t![T.amb]);
      const ten = (w.day - L.since) / 365, opp = p.inGov ? 0 : Math.min(ten, (x.og ?? 0) / 12), S = standing(L, w.day);
      const pCh = clamp(0.5 * Math.max(0, decline - 0.2) + 0.25 * (0.6 - coh) + 0.12 * (amb - 0.55) - 0.3 * (S - 0.5) + 0.04 * clamp((ten - 5) / 5, 0, 2) + 0.04 * clamp((opp - 4) / 4, 0, 2), 0, 0.5);
      if (pCh > 0 && r.f() < pCh) { const why = [decline > 0.2 ? `tartós visszaesés: a támogatottság ${pc(pk)} → ${pc(p.support)}` : opp > 4 ? `${Math.round(opp)} éve ellenzékben a mostani elnökkel` : `${Math.round(ten)} éve vezeti a pártot, tekintélye ${p100(S)}/100`, `a párt egysége ${p100(coh)}/100`, `a legambiciózusabb vetélytárs ambíciója ${p100(amb)}/100`];
        contest(w, c, p, r, { why, resign: false, centre, sev: clamp(decline * 1.5, 0.3, 1), mand: clamp(decline * 1.5, 0, 1) }); continue; } }
    // új áramlat: vesztes vagy megosztott pártban, befolyásos, a vonaltól eltérő, ambiciózus politikus körül
    const trouble = decline + 0.25 * Math.min(2, x.lost ?? 0) + (coh < 0.55 ? 0.15 : 0);
    if (trouble > 0.1 && fac.length < 4 && w.day - (p.fd ?? -99999) > 700) { let b: Pol | undefined, bs = 0; for (const a of figs) if (!heads.has(a.id)) { const s = (a.t![T.amb] - 0.45) * d4(a.pos!, v) * (0.5 + a.fame); if (s > bs) { bs = s; b = a; } }
      if (b) { const dev = d4(b.pos!, v) * 2; if (dev > 0.07 && r.f() < clamp(3 * (b.t![T.amb] - 0.45) * (dev / 0.12) * trouble, 0, 0.35)) { const lean = AX.map((j) => r3(b!.pos![j] - v[j])); let bi = 0; for (const j of AX) if (Math.abs(lean[j]) > Math.abs(lean[bi])) bi = j;
        const nm = FAC[bi][lean[bi] > 0 ? 1 : 0], share = clamp(0.08 + 0.25 * b.fame + 0.1 * (b.t![T.cha] - 0.5), 0.08, 0.28); for (const f of fac) f.share *= 1 - share;
        fac.push({ name: fac.some((f) => f.name === nm) ? nm + ' (új)' : nm, share, loyalty: 0.5, head: b.id, lean, by: b.id, since: w.day }); shares(fac); p.fac = fac; p.coh = cohOf(fac); p.fd = w.day; car(b, w.day, 'A'); b.fame = r2(clamp(b.fame + 0.1, 0, 0.95));
        const why = [decline > 0.1 ? `a párt visszaesése: ${pc(pk)} → ${pc(p.support)}` : (x.lost ?? 0) > 0 ? 'választási vereség után' : `megosztott párt (egység ${p100(coh)}/100)`, `${fict(b)} álláspontja eltér a párt vonalától (távolság ${p100(dev)}/100), ambíciója ${p100(b.t![T.amb])}/100`];
        evI(x, { d: w.day, k: 'faction', t: `Új áramlat: ${nm} (${fict(b)})`, why }, logCap(p)); logE(w, c, 'faction', `${p.short}: új áramlat szerveződött – ${nm}, ${fict(b)} körül`, why, p.id, [b.id]); heads.add(b.id); } } }
    // szakadás: tartósan hűtlen, elég nagy áramlat a vezetője mögött kiválik
    const f = weakest(E, p, 0.18);
    if (f && f.loyalty < 0.3 && w.day - (p.sd ?? -99999) > 1000 && w.day - (f.since ?? -99999) > 360) { const h = E.p[f.head];
      if (r.f() < clamp(1.2 * (0.3 - f.loyalty) + 0.3 * (h.t![T.amb] - 0.5) - 0.3 * (h.t![T.loy] - 0.5), 0, 0.5) * viable(c, p, f) && splitOff(w, c, p, f, r, [`${f.name} hűsége a párthoz ${p100(f.loyalty)}/100 (súlya ${p100(f.share)}%)`, decline > 0.1 ? `a párt visszaesése: ${pc(pk)} → ${pc(p.support)}` : `az elnök (${fict(L)}) iránya távol áll az áramlatétól`])) continue; }
    // átlépés: sérelmet hordozó, kevéssé hűséges politikus a hozzá közelebb álló pártba megy
    for (const a of figs) { if (a.party !== p.id) continue; const hf = fac.find((g) => g.head === a.id), gr = (!!a.gr && w.day - a.gr < 1100 ? 1 : 0) + (decline > 0.3 ? 0.5 : 0) + (hf && hf.loyalty < 0.35 ? 0.5 : 0); if (!gr) continue;
      let q: LightParty | undefined, qd = d4(a.pos!, v) - 0.02; for (const o of c.parties) if (o !== p && o.ideo && o.leader && eligible(o) && o.support >= 0.03) { const d = d4(a.pos!, o.ideo.v); if (d < qd) { qd = d; q = o; } }
      if (!q || r.f() >= clamp(0.25 * gr * (1 - a.t![T.loy]) * ((d4(a.pos!, v) - qd) / 0.05), 0, 0.25)) continue;
      const take = 0.02 * a.fame * p.support, why = [`álláspontja közelebb áll ${q.short} vonalához (távolság ${p100(2 * qd)}/100), mint a saját pártjáéhoz (${p100(2 * d4(a.pos!, v))}/100)`, !!a.gr && w.day - a.gr < 1100 ? 'alulmaradt a párt vezetéséért folyó versenyben' : hf ? `áramlata (${hf.name}) elvesztette a hűségét a párthoz` : `a párt visszaesése: ${pc(pk)} → ${pc(p.support)}`];
      if (hf) { if (hf.share < 0.2 || fac.length <= 1) rehead(w, c, p, hf, r); else { p.fac = fac.filter((g) => g !== hf); shares(p.fac); p.coh = cohOf(p.fac); } }
      a.party = q.id; if (a.gr) a.gr = 0; car(a, w.day, 'D', q.id); p.support -= take; q.support += take;
      logE(w, c, 'defect', `${fict(a)} átlépett: ${p.short} → ${q.short}`, why, p.id, [a.id]); break; }
  }
}

/**
 * Lépés egy országban (a pártprofilok havi sodródása előtt). Havonta: a tisztségek és a nevek egyeztetése, elnök az új pártoknak. Negyedévente (országonként eltolva): az elnök a saját álláspontja,
 * stílusa és elkötelezettsége felé húzza a pártját (erősebben, ha nagy a tekintélye és egységes a párt, a megbízatása első két évében, és ha vereség után kapott felhatalmazást);
 * az áramlatok hűsége az elnök irányától, a párt sorsától és az elnök tárgyalókészségétől függ; megosztott pártot az áramlatok a saját súlypontjuk felé visznek. Félévente: pályák (careers).
 */
/** A hónap közben született pártok (megnyitás, szakadás, új mozgalom) azonnal elnököt kapnak, hogy a szereplők és a pártok mindig összhangban legyenek. */
export function adoptParties(w: World, c: Country): void {
  const E = c.elite; if (!E) return;
  for (const p of c.parties) if (p.ideo && eligible(p)) { const L = p.leader ? E.p[p.leader] : undefined; if (!L || L.party !== p.id || L.role !== 'L') ensureLeader(w, c, p, rngOf(w, 'elite')); }
}
export function stepElite(w: World, c: Country, centre: number[]): void {
  const E = c.elite; if (!E) return; sync(w, c, E);
  const mi = Math.round((w.day - w.start) / 30.44) + hashString(c.id), qt = mi % 3 === 0;
  for (const p of c.parties) { const x = p.ideo; if (!x || (!p.leader && !eligible(p))) continue;
    let L = p.leader ? E.p[p.leader] : undefined; if (!L || L.party !== p.id || L.role !== 'L') L = ensureLeader(w, c, p, rngOf(w, 'elite')); if (!qt) continue;
    const v = x.v, pk = (p.pk = r4(Math.max(p.support, (p.pk ?? p.support) * 0.982))), fac = p.fac, coh0 = p.coh ?? 0.7, pos = L.pos;
    if (pos && L.st && L.cm) { const young = w.day - L.since < 730; if (!young && p.lm) p.lm = 0;
      // a hang (radikalizmus, populizmus) az elnökével együtt gyorsan változik, a program ugyanilyen ütemben, a demokratikus és jogállami elkötelezettség feleolyan gyorsan
      const k = 0.033 * (0.4 + 0.6 * standing(L, w.day)) * (0.5 + 0.5 * coh0) * (young ? 2.4 + 5 * (p.lm ?? 0) : 1), h = 0.5 * k; let d = 0;
      for (let j = 0; j < 4; j++) { d = pos[j] - v[j]; if (d > 0.012 || d < -0.012) addI(x, 'leader', j, k * d); }
      d = L.st[0] - v[D.rad]; if (d > 0.015 || d < -0.015) addI(x, 'leader', D.rad, k * d); d = L.st[1] - v[D.pop]; if (d > 0.015 || d < -0.015) addI(x, 'leader', D.pop, k * d);
      d = L.cm[0] - v[D.dem]; if (d > 0.015 || d < -0.015) addI(x, 'leader', D.dem, h * d); d = L.cm[1] - v[D.law]; if (d > 0.015 || d < -0.015) addI(x, 'leader', D.law, h * d); }
    if (fac?.length) { const decline = clamp(1 - p.support / pk, 0, 0.6), neg = L.t ? L.t[T.neg] - 0.5 : 0, gov = p.inGov ? 0.05 : 0; let coh = 0, px = 0, py = 0, pz = 0, pw = 0;
      for (const f of fac) { const ln = f.lean ?? Z4, n2 = ln[0] * ln[0] + ln[1] * ln[1] + ln[2] * ln[2] + ln[3] * ln[3]; let base = 0.74 + 0.25 * neg - 0.5 * decline + gov;
        if (n2 >= 1e-5) { let dot = 0, m2 = 0; if (pos) for (let j = 0; j < 4; j++) { const d = pos[j] - v[j]; dot += d * ln[j]; m2 += d * d; }
          base = 0.62 + 0.25 * neg + 0.15 * (m2 > 1e-5 ? dot / Math.sqrt(n2 * m2) : 0) - 0.7 * decline - Math.sqrt(n2) + gov;
          if (coh0 < 0.6) { const q = f.share * (1.3 - f.loyalty); px += q * ln[0]; py += q * ln[1]; pz += q * ln[2]; pw += q * ln[3]; } }
        f.loyalty = r3(clamp(f.loyalty + 0.09 * (base - f.loyalty), 0.05, 0.95)); coh += f.share * f.loyalty; }
      p.coh = r3(coh); if (coh0 < 0.6) { const q = 0.15 * (0.6 - coh0); addI(x, 'faction', 0, q * px); addI(x, 'faction', 1, q * py); addI(x, 'faction', 2, q * pz); addI(x, 'faction', 3, q * pw); } }
    // az elnök személyéből eredő támogatottsági többlet: a következő három hónapban havonta `la` érvényesül (regime.ts: lightAppeal)
    if (L.t) { const tg = appeal(L, w.day), lb = p.lb ?? tg, la = r4(0.14 * (tg - lb)); if (la) { p.la = la; p.lb = r4(lb + 3 * la); } else { if (p.la) p.la = 0; p.lb ??= r4(lb); } }
  }
  if (mi % 6 === 0) careers(w, c, E, centre);
}

/**
 * A kormányfő személye a kormányoldal elkötelezettségében: a kitalált kormányfő saját demokratikus és jogállami elkötelezettsége és stílusa beleszámít a pártok mandátummal súlyozott értékébe
 * (annál inkább, minél erősebb a vezetői képessége; elnöki rendszerben jobban). Valós kormányfőnél csak a pártok értékei számítanak. Ha az eltérés érdemi, az ok szövegesen is megjelenik.
 */
export function hogBlend(c: Country, g: Gov): Gov {
  const E = c.elite, a = E?.hog ? E.p[E.hog] : undefined; if (!a || a.q || !a.cm || !a.st || !a.t) return g;
  const b = clamp(0.2 + 0.25 * a.t[T.lead] + (sysPres(c) ? 0.1 : 0), 0.15, 0.5), dd = a.cm[0] - g.dem, dl = a.cm[1] - g.law, out: Gov = { ...g, dem: g.dem + b * dd, law: g.law + b * dl, pop: g.pop + b * (a.st[1] - g.pop) };
  const own = a.party ? c.parties.find((p) => p.id === a.party)?.ideo?.v : undefined, m = own ? (a.cm[0] - own[D.dem] + a.cm[1] - own[D.law]) / 2 : (dd + dl) / 2;
  if (Math.abs(m) >= 0.04) { out.hd = b * (dd + dl) / 2; out.hog = `a kormányfő (${a.name}, kitalált szereplő) elkötelezettsége ${m < 0 ? 'gyengébb' : 'erősebb'} a pártjáénál`; }
  return out;
}

/**
 * A sodródás naplózása (flushI) úgy, hogy közben a radikalizmus és a populizmus naplózott elmozdulása a fő oka szerint összegződik (`Ideo.dr`, a mérésekhez):
 * minden frissen naplózott elmozdulás a bejegyzésben elsőként megnevezett (legnagyobb) okhoz adódik.
 */
export function flushT(x: Ideo, day: number, max: number): string | null {
  const log = x.log, last = log[log.length - 1], out = flushI(x, day, max);
  for (let i = log.length - 1; i >= 0 && log[i] !== last && log[i].d === day; i--) { const e = log[i], dv = e.dv?.[0]; if (e.k !== 'drift' || !dv || (dv[0] !== D.rad && dv[0] !== D.pop)) continue;
    const a = ((x.dr ??= {})[e.why?.[0] ?? 'egyéb'] ??= [0, 0]), j = dv[0] === D.rad ? 0 : 1; a[j] = r3(a[j] + dv[1]); }
  // a naplózáshoz gyűjtött, még ki nem írt elmozdulás öt tizedesre kerekítve marad az állapotban, az üres (már naplózott) okok kikerülnek belőle (a mentés mérete miatt; a profilt nem érinti); elég ritkábban, a napok negyedében
  const cum = x.cum; if (cum && day % 4 === 0) for (const k in cum) { const a = cum[k]; let any = false; for (let i = 0; i < ND; i++) if (a[i]) { a[i] = r5(a[i]); if (a[i]) any = true; } if (!any) delete cum[k]; }
  return out;
}
