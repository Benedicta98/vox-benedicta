/**
 * Illesztés a globális motorhoz. A mély modell a tulajdonosa az amerikai politikának; ez a modul tükrözi az állapotot a motor országsorába (`w.countries.USA`), hogy a világ többi
 * része (diplomácia, gazdaság, hírek, kapcsolati háló, intézményi mutatók) változatlanul működjön, és ez adja tovább a kiemelt eseményeket a világ híreibe.
 *
 * Szerződés (amíg `usOn(w)` igaz, az amerikai ország politikai mezőinek egyetlen írója ez a modul):
 *  - pártok: a motor pártjai közt legfeljebb CAPS.engParties amerikai párt; azonosítójuk közös és soha nem változik; a párt profilját (irány és stílus) a mély modell írja,
 *    az áramlatok befolyással súlyozott átlagából; a motor pártvezetője mindig kitalált pártelnök. A be nem jegyzett pártok és a frakció nélküli függetlenek helyei gyűjtősorban állnak (`EGYEB`);
 *  - kormány: az államfő és a kormányfő az elnök; valós elnök csak dokumentált Wikidata-azonosítóval tükröződik; elnökváltáskor a teljes kormányváltási tranzakció lefut;
 *  - törvényhozás: a két kamara ülésező összetétele pártonként (a betöltetlen hely az utolsó betöltő pártjánál számít, jelölve: `vacant`); a felsőház osztályai a soron következővel az élen;
 *  - a motor általános amerikai választásai, elitrétege és pártalakulási lépései ki vannak kapcsolva; a puccs- és összeomlási ágak megmaradnak: ha a motor megszakítja az
 *    alkotmányos rendet, a szövetségi réteg felfüggesztődik (`us.on = 0`, semleges távozási bejegyzések, üres szövetségi tisztségek), és csak a következő törvényes szövetségi
 *    választáson, kitalált személyekkel indul újra; a tagállami és helyi élet közben megy tovább;
 *  - hírek: a mély napló kiemelt tételeiből háttérben évente legfeljebb hat kerül a világ megőrzött hírei közé, a többi alacsonyabb súllyal.
 * Az adatcsomag és a mentés eltérésekor a mély modell leválik (`usDetach`): a motor általános amerikai modellje viszi tovább az országot következetes naptárral.
 *
 * Írt mezők: `us.on`, `us.off`, `us.log.fw`, `us.log.fy`, `us.x.link` (benne a motor pártjai közé bejegyzett pártok; a `UsParty.eng` a parties.ts mezője, ezt a modul nem írja és nem olvassa: a tükrözés nem hat vissza a mély modellre); a motor amerikai országsora és pártjai.
 * Felfüggesztéskor a szövetségi folyamatok megszakítása (`us.nx`, `us.el.ec`, `us.el.nom`, `us.fed.lead`, `.com`, `.msr`, `.imp`, `.ctl`) is itt történik, mert egyetlen tranzakció.
 * Események: `init`, `load`, `sync`, `day`, `month`.
 *
 * A mérőkörnyezet (lab.ts) a kormányváltás közhangulati hatását maga számolja, ugyanazzal a feltétellel és képlettel; a havi lépés ott már kész állapotot talál, ezért nem számol kétszer.
 */
import type { Country, LightFaction, LightParty, PartyId, Pol, PolityEvent, World } from '../world/types.ts';
import { CAPS, UNKNOWN, type Pid, type UsCycle, type UsPerson, type UsSeat, type UsSenSeat, type UsState } from './types.ts';
import { clamp, keys, lawful, r4, usOf, usOn, usPlay, usRng, yearOf } from './util.ts';
import { note, on } from './hooks.ts';
import { checker } from './check.ts';
import { FIC_MARK, isReal, personEvent, render, usLog } from './log.ts';
import { DC, OF, USPS, levelOf, parseOffice } from './office.ts';
import { realAt, realByKey, realNames } from './data.ts';
import { alsoReal, isPackName } from './realkeys.ts';
import { nextDue } from './calendar.ts';
import { congressStart, fedNum, nextRegular } from './rules.ts';
import { caucusOf, holder, seat, setSpecial, vacate } from './seats.ts';
import { create, isFict, nameOf, ownPos, ownSty, person, traits } from './people.ts';
import { caucusWith, currents, live, majors } from './parties.ts';
import { baseline } from './voters.ts';
import { college, lastCycle } from './elect-federal.ts';
import { structural, unified } from './congress.ts';
import { endCrisis, health } from './evolution.ts';
import { packDigest } from './start.ts';
import { dlog } from '../core/dmath.ts';
import { ymd } from '../core/calendar.ts';
import { ROW } from '../world/data.ts';
import { record, startRow } from '../world/archive.ts';
import { WORLD } from '../people/db.ts';
import { knownRealNames } from '../people/realnames.ts';
import { makeName, poolOf } from '../actors/names.ts';
import { addShock, news, relKey } from '../game/context.ts';
import { addMonths, nextRegular as nextGeneric } from '../institutions/rules.ts';
import { seatPower } from '../institutions/derive.ts';
import { ensurePolity, makeIdeo } from '../polity/seed.ts';
import { addI, addInd } from '../polity/regime.ts';
import { I, ND } from '../polity/dims.ts';
import { EXPIRED, LEFT, adoptParties, initParty, leavePol, noteElite, prunePols, realPol } from '../polity/elite.ts';

// ================================================================ állandók
/** Ennyi országos szavazataránytól, illetve egyetlen szövetségi helytől kerül egy párt a motor pártjai közé; ez alatt (hely nélkül) kikerül onnan (modellfeltevés; csak a tükrözést érinti, mérce nincs). */
const ENTER_V = 0.05, LEAVE_V = 0.02;
/** A kormányváltás általános hatása a motor minden országában: a közhangulat javulása (world/diplomacy.ts: elect), az irányvonal és a viszonyok újrarendeződése. */
const CHANGE_SAT = 7;
/**
 * Az új kormány költségvetési irányvonala a motor skáláján (economy/model.ts: autoFiscal; egységnyi irányvonal = a GDP 1%-a az elsődleges egyenlegben). `per`: a mély modell szerkezeti egyenlegének átváltása ugyanerre a skálára; `own`, `half`:
 * az elnök pártja a programja és a hatályos szabályozás közti eltérés mekkora részét érvényesíti egységes, illetve megosztott kormányzásnál; `sd`: a maradék, az állapotból nem következő rész szórása (a motor minden más országban
 * 0,6-os szórást használ: itt a helyét részben a mély modell állapota veszi át). Modellfeltevés, dokumentált mérce nincs. A szerkezetátalakítási irányvonal (`reform`: termelékenység, közberuházás) továbbra is csak véletlen: a pártok gazdasági
 * iránya és a növekedés között az adatcsomag nem dokumentál összefüggést, ezért a modell sem állít ilyet.
 */
const STANCE = { per: 0.01, own: 0.5, half: 0.2, sd: 0.4 } as const;
/** A pártelnök legfeljebb ennyi idős, és elnökválasztás után ennyi napi hivatali idő felett adja át a helyét a legbefolyásosabb áramlat vezetőjének (modellfeltevés, mérce nincs). */
const CHAIR_AGE = 76, CHAIR_MIN = 1400;
/** Az intézményi mutatók elmozdulása a mély modell állapotmutatóinak (evolution.ts: health) egységnyi változására (modellfeltevés, dokumentált mérce nincs; belső mérce: a mély modell saját kezdeti beállása – az ellensúlyok mutatója az első években kb. 0,2-t emelkedik – legfeljebb 5 ponttal térítse el a dokumentált kiinduló szintet). */
const IND_K = 0.25;
/** Kormányzati leállás havi hatása a teljes leállás hónapjára: keresleti és bizalmi sokk (részlegesnél a fele), illetve az adósságplafon-válság kockázati és bizalmi hatása teljes súlyosságnál (modellfeltevés; az adatcsomagban nincs hozzá dokumentált mérce). */
const SHUT_D = -0.0015, SHUT_C = -0.008, DEBT_P = 0.006, DEBT_C = -0.03;
/** A világ híreibe kerülő naplótételek: a küszöbsúly háttérben és amerikai játszmában; a megőrzött (legalább 0,62 súlyú) hírek évi kerete; a megőrizhető tételek legkisebb naplósúlya (háttérben, játszmában). */
const NEWS_BG = 0.8, NEWS_PLAY = 0.6, KEEP_BG = 6, KEEP_PLAY = 24, KEEP_W = 0.9, KEEP_WP = 0.75;
/** A gyűjtősor: be nem jegyzett pártok és frakció nélküli függetlenek. */
const LUMP = 'EGYEB';
/** A két dokumentált párt neve a motor országsorában (world/known.ts). */
const DOC_NAMES: Record<string, [string, string]> = { 'USA-0': ['Democratic Party', 'Demokraták'], 'USA-1': ['Republican Party', 'Republikánusok'] };

interface LinkExt {
  /** a tükrözött elnök személye, a ciklus sorszáma */
  pr: Pid; tn: number;
  /** az archívumba írt utolsó választási nap; a tükrözéskor látott tisztségszámláló */
  cy: number; sv: number;
  /** tükrözött kitalált személyek: személyazonosító → a motor szereplőjének azonosítója */
  m: Record<Pid, string>;
  /** az intézmények állapotmutatói a legutóbbi tükrözéskor [választás, ellensúlyok, normák] */
  hp: [number, number, number];
  /** a motor pártjai között álló amerikai pártok */
  rg: PartyId[];
  /** betöltetlen helyek, amelyek az utolsó betöltő pártjánál számítanak [Képviselőház, Szenátus] */
  vacant: [number, number];
  /** az utolsó havi lépés óta eltelt leállási napok (a részleges leállás napja fél) */
  sh?: number;
  /** a hatályos szabályozás szerkezeti egyenlegének az országsor irányvonalába már átvezetett része (a GDP arányában) */
  fe?: number;
}
declare module './types.ts' { interface UsExt { link?: LinkExt } }
const fresh = (us: UsState): LinkExt => { const h = health(us).parts; return { pr: us.fed.pres.h, tn: us.fed.term.no, cy: us.d0, sv: -1, m: {}, hp: [h.elect, h.checks, h.norms], rg: [], vacant: [0, 0] }; };
/** Írásra: a hiányzó saját állapot pótlása (csak lépésben hívható). */
const ext = (us: UsState): LinkExt => ((us.x ??= {}).link ??= fresh(us));
const huDay = (d: number): string => { const t = ymd(d); return `${t.y}. ${t.m}. ${t.d}.`; };
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

// ================================================================ valós nevek
// más országok vezetőinek és a magyar közszereplőknek a nevét sem kaphatja kitalált amerikai szereplő
alsoReal(() => { const world = new Set(WORLD.people.flatMap((p) => [p.n, p.an, p.en].filter((x): x is string => !!x))); return { world, hu: [...knownRealNames()].filter((n) => !world.has(n)) }; });
let NAMED = false, EXTRA: string[] | null = null;
/**
 * A motor névkészletének szűrője (people/realnames.ts: knownRealNames) mély modellel futó világban az adatcsomag valós neveivel bővül, más világban nem: a motor minden belépési pontja
 * (új játék, nap, parancs, betöltés) a saját világával hívja, ezért két világ felváltva is futtatható. A készlet tagsága ilyenkor névkulcs szerint is érvényes (namekey.ts): az ékezet, a becenév vagy a középső név eltérése nem kibúvó,
 * és a 2026-os jelöltek neve is kizárt.
 */
export function useNames(w: World | null): void {
  const want = !!w?.us; if (want === NAMED) return; const K = knownRealNames();
  EXTRA ??= realNames().filter((n) => !K.has(n)); for (const n of EXTRA) if (want) K.add(n); else K.delete(n); NAMED = want;
  if (want) K.has = (n: string): boolean => Set.prototype.has.call(K, n) || isPackName(n); else delete (K as Partial<Set<string>>).has;
}
/** A mély modell előtt létrejött kitalált szereplők közül azok új nevet kapnak, akiknek a neve az adatcsomag valamelyik valós személyéével egyezik (saját véletlenfolyamból: a világ többi sorsolása nem változik). */
export function renameReal(w: World): void {
  const K = knownRealNames(), r = usRng(w, 'us:names');
  const other = (id: string, sex: 0 | 1, taken: Set<string>): string | null => { const n = makeName(r, poolOf(id, ROW.get(id)?.sub), sex, taken); return n === 'N. N.' ? null : n; };
  for (const c of Object.values(w.countries)) {
    const E = c.elite; if (!E) continue; let taken: Set<string> | undefined;
    for (const a of Object.values(E.p)) {
      if (a.q || !K.has(a.name)) continue; taken ??= new Set(Object.values(E.p).map((x) => x.name)); const n = other(c.id, a.sex, taken); if (!n) continue;
      if (c.leader === a.name && !c.leaderQ) c.leader = n; if (c.head === a.name && !c.headQ) c.head = n; a.name = n;
    }
  }
  const N = w.nation, by = new Map<string, string>(); let taken: Set<string> | undefined;
  for (const a of Object.values(N.actors)) { if (a.q || !K.has(a.name)) continue; taken ??= new Set(Object.values(N.actors).map((x) => x.name)); const n = other(N.id, a.sex, taken); if (n) { a.name = n; by.set(a.id, n); } }
  for (const m of N.mps) { if (m.actor !== undefined) { const n = by.get(m.actor); if (n) m.name = n; } else if (!m.q && !m.unknown && !m.vacant && K.has(m.name)) { const n = other(N.id, 0, new Set()); if (n) m.name = n; } }
}
/** Amerikai játszmában az országsor intézményi mutatói, pártprofiljai és szereplői ugyanúgy jönnek létre, mint amikor az USA háttérország (ott a motor ezt már elvégezte). */
export function seedRow(w: World): void { if (usPlay(w) && !w.countries.USA.pol) ensurePolity(w); }

// ================================================================ pártok és helyek
/** Az országsor pártjainak köre: a két nagy párt, a szövetségi helyet vagy érdemi szavazatarányt szerző pártok; a bejegyzett párt marad, amíg élő és nem tűnik el. */
function register(us: UsState, x: LinkExt): Set<PartyId> {
  const M = new Set<PartyId>(majors(us).map((p) => p.id)), n: Record<PartyId, number> = {};
  for (const s of [...us.fed.hou, ...us.fed.sen]) if (s.h && s.p) n[s.p] = (n[s.p] ?? 0) + 1;
  const gov = us.fed.pres.h ? us.fed.pres.p : '', rank = (p: { id: PartyId; v: number }): number => (M.has(p.id) ? 1e6 : 0) + (p.id === gov ? 1e5 : 0) + 100 * (n[p.id] ?? 0) + p.v;
  const want = live(us).filter((p) => M.has(p.id) || p.id === gov || (n[p.id] ?? 0) > 0 || p.v >= (x.rg.includes(p.id) ? LEAVE_V : ENTER_V)).sort((a, b) => rank(b) - rank(a) || (a.id < b.id ? -1 : 1)).slice(0, CAPS.engParties);
  const ids = want.map((p) => p.id); if (!same(x.rg, ids)) x.rg = ids; return new Set(ids);
}
/** Melyik sorban számít egy hely: a párt saját sora, ennek híján a frakcióé, különben a gyűjtősor. Betöltetlen helynél az utolsó betöltő pártja. */
function home(us: UsState, reg: ReadonlySet<PartyId>, s: UsSeat | UsSenSeat): PartyId {
  const p = s.p && s.p !== UNKNOWN ? s.p : s.h ? caucusOf(us, s.h) : ''; if (!p) return LUMP; if (reg.has(p)) return p;
  const q = us.par.some((x) => x.id === p && x.end === undefined) ? caucusWith(us, p) : ''; return q && reg.has(q) ? q : LUMP;
}
function newParty(w: World, us: UsState, id: PartyId): LightParty {
  if (id === LUMP) return { id, name: 'Egyéb és független', short: 'Egyéb', color: '#8a8f98', seats: 0, support: 0, inGov: false, documented: false, rest: 1 /* gyűjtősor, nem párt: world/residual.ts */ };
  const p = us.par.find((x) => x.id === id)!, d = DOC_NAMES[id], v = profileOf(p.pos, p.sty);
  const mk = p.fic ? FIC_MARK : '', L: LightParty = { id, name: p.n.slice(0, 60) + mk /* a részletes modell magyar neve; a rövid név a megszokott magyar alak */, short: d?.[1] ?? p.s + mk, color: p.col, seats: 0, support: r4(Math.max(0.004, p.v)), inGov: false, documented: p.real === 1, bias: 0, ideo: makeIdeo({ v, s: 'e'.repeat(ND), ref: 'az amerikai mély modell pártja: a belső áramlatok befolyással súlyozott átlaga' }, w.day) };
  initParty(L); L.dc = r4(p.dis); L.low = 0; L.born = p.real ? 0 : w.day; return L;
}
/** A 11 dimenziós profil a mély modell irányából [gazdaság, társadalom, rend, nemzet] és stílusából [demokratikus, népre hivatkozó, radikális, jogállami]; a maradék három dimenzió közepes alapértékről a stílussal mozdul (`styleRest`). */
const profileOf = (pos: readonly number[], sty: readonly number[]): number[] => [pos[0], pos[1], pos[2], pos[3], sty[0], sty[3], sty[2], sty[1], 0.55, 0.5, 0.8].map((x) => clamp(x, 0.02, 0.98));
/**
 * A mély modellben nem szereplő három dimenzió (megegyezési készség, gyakorlatiasság, kormányzati ambíció) a kezdőértékhez képest a stílussal együtt mozog: a demokratikus elkötelezettség erősíti,
 * a radikalizmus gyengíti az első kettőt (modellfeltevés, mérce nincs); az ambíció állandó.
 */
const styleRest = (v0: readonly number[], sty: readonly number[]): [number, number, number] => { const d = sty[0] - v0[4], r = sty[2] - v0[6]; return [clamp(v0[8] + 0.5 * d - 0.5 * r, 0.02, 0.98), clamp(v0[9] - 0.5 * r, 0.02, 0.98), v0[10]]; };

/** A következő rendes szövetségi választás napja (Képviselőház, Szenátus bármely osztálya vagy elnök), a mai nap után; 0, ha nincs. */
function nextFed(w: World): number {
  const F = usOf(w).fed, h = F.hou[0], K = [OF.P, ...(h ? [OF.house(h.st, h.d)] : [])]; for (const cl of [1, 2, 3]) { const s = F.sen.find((q) => q.cl === cl); if (s) K.push(OF.sen(s.st, cl)); }
  let nx = 0; for (const of of K) { const d = nextRegular(w, of, w.day); if (d > w.day && (!nx || d < nx)) nx = d; } return nx;
}
/** Tisztségek, helyek, naptár: minden szövetségi tisztségváltás napján és havonta. */
function offices(w: World, us: UsState, c: Country, x: LinkExt): void {
  const F = us.fed, reg = register(us, x), H: Record<PartyId, number> = {}, S: Record<PartyId, number> = {}, vac: [number, number] = [0, 0];
  for (const s of F.hou) { const k = home(us, reg, s); H[k] = (H[k] ?? 0) + 1; if (!s.h) vac[0]++; }
  const by: [number, Record<PartyId, number>][] = [1, 2, 3].map((cl) => { const o: Record<PartyId, number> = {}; let at = 0; for (const s of F.sen) if (s.cl === cl) { const k = home(us, reg, s); o[k] = (o[k] ?? 0) + 1; S[k] = (S[k] ?? 0) + 1; if (!s.h) vac[1]++; if (!at) at = nextRegular(w, OF.sen(s.st, cl), w.day); } return [at || Infinity, o]; });
  // a párt sorának megszűnése: a kitalált szereplői visszavonulnak (a hivatalban lévő elnöké megmarad)
  const ids = [...reg, ...(H[LUMP] || S[LUMP] ? [LUMP] : [])], gone = c.parties.filter((p) => !ids.includes(p.id));
  if (gone.length) { c.parties = c.parties.filter((p) => ids.includes(p.id)); for (const g of gone) for (const a of Object.values(c.elite?.p ?? {})) if (a.party === g.id) { if (a.id === c.elite!.hog) a.party = null; else drop(w, a); } }
  for (const id of ids) if (!c.parties.some((p) => p.id === id)) c.parties.push(newParty(w, us, id));
  const gov = F.pres.h ? F.pres.p : ''; for (const p of c.parties) { p.seats = H[p.id] ?? 0; p.inGov = p.id === gov; }
  // a sor a részletes modell magyar pártnevét viseli (az országadat angol neve helyett), hogy ugyanabban a játszmában a párt mindenütt ugyanazon a néven szerepeljen
  for (const p of c.parties) { const P = p.id === LUMP ? undefined : us.par.find((q) => q.id === p.id); if (P) { const nm = P.n.slice(0, 60) + (P.fic ? FIC_MARK : ''); if (p.name !== nm) p.name = nm; } }
  c.inst.lower.seats = F.hou.length; if (c.inst.upper) c.inst.upper.seats = F.sen.length; if (c.inst.rules) { c.inst.rules.head.size = college(w).n; c.inst.rules.head.maxTerms = fedNum(w, 'pres.limit'); }
  const sorted = (o: Record<PartyId, number>): Record<PartyId, number> => Object.fromEntries(c.parties.filter((p) => o[p.id]).map((p) => [p.id, o[p.id]]));
  const up = { seats: sorted(S), classes: by.sort((a, b) => a[0] - b[0]).map((q) => sorted(q[1])) }; if (!same(c.upper, up)) c.upper = up; // a dokumentált, illetve szimulált összetétel nem becslés; saját választási napja nincs
  if (!same(x.vacant, vac)) x.vacant = vac;
  president(w, us, c, x);
  const nx = nextFed(w); c.nextElection = nx || nextGeneric(c, w.day); c.headUntil = F.term.until; x.sv = us.sv;
}

// ================================================================ az elnöki tisztség
const fictional = (a: Pol): string => `${a.name}${a.q || a.name.endsWith(FIC_MARK) ? '' : ' (kitalált szereplő)'}`;
/** A személy neve a motor országsorában, híreiben és krónikájában: a fiktív világmodul szereplője jelölést kap. */
const rowName = (us: UsState, pid: Pid): string => nameOf(us, pid) + (isFict(pid) && person(us, pid)?.fic ? FIC_MARK : '');
/** Kitalált személy a közéletből kilépőként marad a krónikában; a párt nélküli valós személyhez nem nyúl. */
function drop(w: World, a: Pol): void { if (a.q || a.role === 'X') return; a.role = 'X'; a.out = w.day; }
/** A mély modell kitalált személyének jellemzői a motor szereplőjében (a számoknak egyetlen forrása a mély modell). */
function copyTo(c: Country, a: Pol, p: UsPerson, party: PartyId | null): void {
  const s = ownSty(p), r2 = (x: number): number => Math.round(x * 100) / 100, line = party ? c.parties.find((q) => q.id === party)?.ideo : undefined; // a jogállami elkötelezettség a mély modellben pártszintű
  a.party = party; a.fame = r2(p.fame); a.t = traits(p).map(r2); a.pos = ownPos(p).map(r2); a.st = [r2(s[2]), r2(s[1])]; a.cm = [r2(s[0]), line ? r2(line.v[5]) : a.cm?.[1] ?? 0.5];
}
/** A mély modell személye a motor szereplői között: valós személy csak dokumentált Wikidata-azonosítóval, a motor saját függvényével; kitalált személy a saját jellemzőivel. */
function polOf(w: World, us: UsState, c: Country, x: LinkExt, pid: Pid, role: string, party: PartyId | null): Pol | undefined {
  const E = c.elite!;
  if (isReal(pid)) { const q = realAt(realByKey(pid.slice(1)))?.wikidata; if (!q) return undefined; for (const a of Object.values(E.p)) if (a.q === q) { a.role = role; delete a.out; return a; } return realPol(E, c, nameOf(us, pid), q, role, w); }
  const p = person(us, pid); if (!p || !isFict(pid)) return undefined; let a = x.m[pid] ? E.p[x.m[pid]] : undefined;
  if (!a) { const id = 'e' + E.n++; a = E.p[id] = { id, name: rowName(us, pid), sex: p.sx, born: p.b, party, role, fame: 0.3, since: w.day }; x.m[pid] = id; }
  if (a.role !== role) { a.role = role; a.since = w.day; delete a.out; } copyTo(c, a, p, party); return a;
}
/** Az elnök a motor országsorában. Személycsere a tisztségváltás napján; a kormányváltás közhangulati és külügyi hatása a havi lépésben (`newGov`). */
function president(w: World, us: UsState, c: Country, x: LinkExt): void {
  const P = us.fed.pres, E = c.elite, gov = P.h && P.p && P.p !== UNKNOWN ? P.p : '', reg = c.parties.some((p) => p.id === gov) ? gov : null;
  if (!E) return; const old = E.hog ? E.p[E.hog] : undefined, start = w.day === us.d0;
  const a = P.h ? polOf(w, us, c, x, P.h, 'G', isReal(P.h) ? null : reg) : undefined;
  if (gov) c.headParty = gov; else delete c.headParty;
  if (P.h !== x.pr || (a && E.hog !== a.id) || (!a && E.hog)) {
    const e = us.el.ec, why = P.by === 'succ' ? ['a tisztséget az alkotmányos utódlási rend töltötte be'] : e?.win && P.by === 'el' ? [`elnökválasztás ${e.y}: ${us.par.find((p) => p.id === e.win)?.s ?? ''} jelöltje ${Object.keys(e.ev).length ? `${e.ev[e.win] ?? 0} elektori szavazattal` : 'az országos szavazáson'} nyert`] : ['változás az elnöki tisztségben'];
    if (old && old !== a) { leavePol(w, c, old, 'g', old.q ? EXPIRED : LEFT /* valós személynél csak a megengedett ok: megbízatása lejárt */, !a); drop(w, old); }
    if (a) { E.hog = a.id; E.hos = a.id; if (!start) { c.govNo++; noteElite(w, c, 'hog', `Egyesült Államok: az új elnök ${fictional(a)}`, why, a.party, old && old !== a ? [a.id, old.id] : [a.id]); } } else { delete E.hog; delete E.hos; }
    if (!start) c.headTerms = 1; x.pr = P.h; x.tn = us.fed.term.no; prunePols(E); tidy(E.p, x);
  } else if (x.tn !== us.fed.term.no) { x.tn = us.fed.term.no; c.headTerms = (c.headTerms ?? 1) + 1; }
  // a név és a tisztséget viselő szereplő mindig együtt változik; betöltetlen tisztségnél üres
  c.leader = a?.name ?? ''; if (a?.q) c.leaderQ = a.q; else delete c.leaderQ; if (a) c.head = a.name; else delete c.head; if (a?.q) c.headQ = a.q; else delete c.headQ;
  delete c.leaderActing; delete c.leaderDoubt; delete c.headActing; delete c.headDoubt;
}
/** A személyek megfeleltetéséből kikerülnek azok, akik a motor szereplői közül már törlődtek. */
function tidy(p: Record<string, Pol>, x: LinkExt): void { for (const k of Object.keys(x.m)) if (!p[x.m[k]]) delete x.m[k]; }
/**
 * Kormányváltás: az elnöki tisztség másik párthoz került. Ugyanaz a tranzakció, mint a motor többi országában (world/diplomacy.ts), a mély modell saját véletlenfolyamán: a kormányzás kopása újraindul,
 * a közhangulat javul, a gazdaságpolitikai irányvonal és a kétoldalú viszonyok újrarendeződnek, a legfontosabb partnerek üzleti bizalma megrezzen. Azonos párti utódnál a kopás tovább halad.
 */
function newGov(w: World, us: UsState, c: Country): void {
  const h = us.x?.voters?.hold; if (!h || !h.p || c.govSince === h.d) return; c.govSince = h.d; if (h.d <= us.d0) return;
  turnoverOf(w, us, c, h.p);
}
/** A kormányváltás hatásai a motor országsorára és a viszonyokra. `p`: az új elnök pártja. */
function turnoverOf(w: World, us: UsState, c: Country, p: PartyId): void {
  const r = usRng(w, 'us:link'), s = c.policyStance, now = structural(us), aim = us.par.some((q) => q.id === p) ? (structural(us, p) - now) * (unified(us) ? STANCE.own : STANCE.half) : 0; c.lever.mood = 0;
  c.policyStance = { fiscal: clamp(s.fiscal * 0.2 + aim / STANCE.per + r.n(0, STANCE.sd), -1, 1), reform: clamp(s.reform * 0.2 + r.n(0, 0.6), -1, 1) }; c.satisfaction = clamp(c.satisfaction + CHANGE_SAT, 5, 90);
  const shake = (id: string, keep: number, sd: number): void => { const k = relKey('USA', id); w.rel[k] = clamp((w.rel[k] ?? 0) * keep + r.n(0, sd), -100, 100); };
  if (w.focus !== 'USA') shake(w.focus, 0.5, 12);
  for (const [id, share] of c.partners.slice(0, 5)) { if (!w.countries[id] || share < 0.04) continue; addShock(w, 'confidence', (r.bool(0.5) ? 1 : -1) * Math.min(0.012, 0.08 * share), 5, id); if (id !== w.focus) shake(id, 0.7, 6); }
}

// ================================================================ pártprofilok, személyek, mutatók
/** A támogatottság, a profil, az áramlatok és a pártelnökök. */
function parties(w: World, us: UsState, c: Country, x: LinkExt): void {
  const E = c.elite, L = c.parties.filter((p) => p.id !== LUMP), ids = L.map((p) => p.id), s = us.x?.voters ? baseline(w, 'us', ids, 'mid').s : ids.map(() => 1 / ids.length);
  const lump = c.parties.find((p) => p.id === LUMP), rest = lump ? clamp(lump.seats / Math.max(1, c.inst.lower.seats), 0.004, 0.2) : 0; let t = 0; if (lump) lump.support = r4(rest);
  L.forEach((p, i) => { p.support = Math.max(0.004, s[i] * (1 - rest)); t += p.support; }); for (const p of L) p.support = (p.support / t) * (1 - (lump?.support ?? 0));
  const B: Record<string, number> = {}; for (const p of c.parties) B[p.id] = r4(p.support); c.base = B; delete c.acc; // a motor választói modellje nem fut: a tábor a pillanatnyi támogatottság
  const used = new Set<string>();
  for (const q of L) {
    const p = us.par.find((z) => z.id === q.id)!; if (q.dc !== undefined) q.dc = r4(p.dis); q.pk = Math.max(r4(q.support), q.pk ?? 0);
    const X = q.ideo!, v = profileOf(p.pos, p.sty); [v[8], v[9], v[10]] = styleRest(X.v0, p.sty); for (let k = 0; k < ND; k++) if (Math.abs(v[k] - X.v[k]) > 1e-9) addI(X, 'us-current', k, v[k] - X.v[k]);
    if (!E) continue; people(w, us, c, x, q, used);
  }
  if (!E) return;
  for (const pid of Object.keys(x.m)) { const a = E.p[x.m[pid]]; if (!a || used.has(a.id) || a.id === E.hog || a.role === 'X') continue; drop(w, a); }
  adoptParties(w, c); prunePols(E); tidy(E.p, x);
}
/** Egy párt elnöke és áramlatai. Az áramlatok a mély modell áramlatai (a három legbefolyásosabb; a többi a maradék sorban), az élükön a mély modell kitalált vezető alakjai; amíg nincs ilyen, a motor kezdőnapi kitalált szereplői. */
function people(w: World, us: UsState, c: Country, x: LinkExt, q: LightParty, used: Set<string>): void {
  const E = c.elite!, p = us.par.find((z) => z.id === q.id)!, cur = currents(p).slice().sort((a, b) => b.w - a.w || (a.id < b.id ? -1 : 1)), mapped = new Set(Object.values(x.m));
  const ready = (pid: Pid | undefined): UsPerson | undefined => { const h = pid && isFict(pid) ? person(us, pid) : undefined; return h && h.dead === undefined && h.out === undefined && h.p === p.id && pid !== us.fed.pres.h ? h : undefined; };
  for (const a of Object.values(E.p)) if (a.party === q.id && a.role === 'F' && !mapped.has(a.id) && yearOf(w.day) - a.born > CHAIR_AGE) drop(w, a); // a kezdőnapi szereplők kiöregednek
  // pártelnök: kitalált szereplő, aki nem az elnök; lecserélődik, ha már nem elérhető, kiöregedett, vagy elnökválasztás után, ha a legbefolyásosabb áramlatnak van másik vezető alakja
  const now = q.leader ? E.p[q.leader] : undefined, nowPid = now ? Object.keys(x.m).find((k) => x.m[k] === now.id) : undefined, top = cur.find((z) => ready(z.head)), last = lastCycle(us, 'pres');
  const ok = !!now && now.role === 'L' && now.party === q.id && !now.q && (nowPid ? !!ready(nowPid) : true) && yearOf(w.day) - now.born <= CHAIR_AGE;
  const turn = ok && top?.head !== undefined && top.head !== nowPid && last !== undefined && now!.since < last.d && last.d - now!.since >= CHAIR_MIN;
  if (!ok || turn) {
    const pid = top?.head, a = pid ? polOf(w, us, c, x, pid, 'L', q.id) : Object.values(E.p).filter((z) => z.party === q.id && z.role === 'F' && !z.q && !mapped.has(z.id) && z.t && yearOf(w.day) - z.born < CHAIR_AGE - 8).sort((m, n) => n.fame - m.fame || (m.id < n.id ? -1 : 1))[0];
    if (a && a !== now) {
      if (now && now.role === 'L') drop(w, now); a.role = 'L'; a.since = w.day; q.leader = a.id; q.lc = w.day;
      if (w.day > us.d0) noteElite(w, c, 'leader', `${q.short}: az új pártelnök ${fictional(a)}`, [turn ? `elnökválasztás után a legbefolyásosabb áramlat (${top!.n}, súlya ${Math.round(100 * top!.w)}%) vezetője került a párt élére` : pid ? `a megüresedett tisztséget a legbefolyásosabb áramlat (${top!.n}, súlya ${Math.round(100 * top!.w)}%) vezetője tölti be` : 'a megüresedett tisztséget a párt legismertebb vezető politikusa tölti be'], q.id, [a.id]);
    } else if (!ok && now && now.role === 'L') { drop(w, now); q.leader = ''; } // a lépés végén a motor saját függvénye ad új kitalált elnököt (elite.ts: adoptParties)
  }
  const chair = q.leader ? E.p[q.leader] : undefined; if (chair) { used.add(chair.id); const h = Object.keys(x.m).find((k) => x.m[k] === chair.id); const z = h ? person(us, h) : undefined; if (z) copyTo(c, chair, z, q.id); }
  const spare = Object.values(E.p).filter((z) => z.party === q.id && z.role === 'F' && !z.q && !mapped.has(z.id)).map((z) => z.id), fac: LightFaction[] = [], r3 = (v: number): number => Math.round(v * 1000) / 1000, three = cur.slice(0, 3); let sum = 0;
  for (const z of three) {
    const h = ready(z.head); let id = ''; if (h) { const a = x.m[h.id] && x.m[h.id] === q.leader ? E.p[q.leader!] : polOf(w, us, c, x, h.id, 'F', q.id); id = a?.id ?? ''; } else id = spare.shift() ?? '';
    if (id) used.add(id); const lean = z.pos.map((v, j) => r3(v - p.pos[j])), far = Math.sqrt(lean.reduce((a, v) => a + v * v, 0)) / 2; sum += z.w;
    // az áramlat hűsége a motor skáláján: csökkenti a választói súlyához képest kisebb befolyás, az elvesztett jelölési küzdelmek és a párt vonalától való távolság (modellfeltevés, csak megjelenítés; mérce nincs)
    fac.push({ name: z.n, share: r3(z.w), loyalty: r3(clamp(0.8 - 1.5 * Math.max(0, z.wb - z.w) - 0.08 * (z.lost ?? 0) - 0.8 * far, 0.05, 0.95)), head: id, lean });
  }
  fac.unshift({ name: 'derékhad', share: r3(Math.max(0, 1 - sum)), loyalty: 0.75, head: spare.shift() ?? q.leader ?? '', lean: [0, 0, 0, 0] }); if (fac[0].head) used.add(fac[0].head);
  if (!same(q.fac, fac)) q.fac = fac; q.coh = r3(fac.reduce((a, f) => a + f.share * f.loyalty, 0));
}
/** Az intézményi mutatók a mély modell választási, ellensúly- és normamutatójának változását követik; a szint a motor dokumentált kiindulópontja marad. */
function indicators(us: UsState, c: Country, x: LinkExt): void {
  const P = c.pol, h = health(us).parts, now: [number, number, number] = [h.elect, h.checks, h.norms]; if (!P) return;
  const go = (why: string, d: number, ks: readonly [number, number][]): void => { if (d) for (const [k, f] of ks) addInd(P, why, k, IND_K * f * d); };
  go('us-elect', now[0] - x.hp[0], [[I.elect, 1], [I.opp, 0.4]]); go('us-checks', now[1] - x.hp[1], [[I.checks, 1], [I.parl, 0.5], [I.courts, 0.5]]); go('us-norms', now[2] - x.hp[2], [[I.rights, 0.5], [I.auton, 0.5], [I.parl, 0.5]]);
  if (!same(x.hp, now)) x.hp = now;
}
/** A hatályos adó-, jóléti és egészségügyi szabályozás változása havonta átkerül az irányvonalba: a törvényhozás költségvetési döntése így éri el a motor államadósságát. */
function fiscalLine(us: UsState, c: Country, x: LinkExt): void {
  const now = structural(us), d = now - (x.fe ?? now); if (x.fe !== undefined && Math.abs(d) < 1e-4) return; x.fe = r4(now); if (d) c.policyStance = { ...c.policyStance, fiscal: clamp(c.policyStance.fiscal + d / STANCE.per, -1, 1) };
}
/** A kormányzati leállás és az adósságplafon-válság gazdasági hatása: a motor sokkjain keresztül, havonta. A leállás az utolsó havi lépés óta eltelt napjai arányában hat (`x.sh`, a napi lépés számolja), akkor is, ha közben véget ért. */
function shocks(w: World, us: UsState, x: LinkExt): void {
  const b = us.fed.bud; if (x.sh) { const k = clamp(x.sh / 30, 0, 1); delete x.sh; if (k > 0) { addShock(w, 'demand', SHUT_D * k, 2, 'USA', 'kormányzati leállás'); addShock(w, 'confidence', SHUT_C * k, 3, 'USA', 'kormányzati leállás'); } }
  if (b.dlc) { const k = b.dlc.sev; addShock(w, 'premium', DEBT_P * k, 4, 'USA', 'adósságplafon-válság'); addShock(w, 'confidence', DEBT_C * k, 6, 'USA', 'adósságplafon-válság'); }
}

// ================================================================ választási archívum
const shortOf = (us: UsState, c: Country, id: PartyId): string => (id ? c.parties.find((p) => p.id === id)?.short ?? DOC_NAMES[id]?.[1] ?? markS(us, id) ?? id : 'Független');
const markS = (us: UsState, id: PartyId): string | undefined => { const p = us.par.find((q) => q.id === id); return p && p.s + (p.fic ? FIC_MARK : ''); };
const table = (us: UsState, c: Country, o: Record<PartyId, number> | undefined): [string, number][] => keys(o ?? {}).filter((k) => o![k] > 0).sort((a, b) => o![b] - o![a] || (a < b ? -1 : 1)).map((k) => [shortOf(us, c, k), o![k]]);
/** A szövetségi választás sorai a motor archívumában a választás napján; a még eldöntetlen versenyek lezárásáig a sor követi a végeredményt. */
function archive(w: World, us: UsState, c: Country, x: LinkExt): void {
  const y = us.el.hist, last = lastCycle(us); if (!last) return;
  for (let i = y.length - 1; i >= 0 && (y[i].d > x.cy || (y[i].d === x.cy && w.day - y[i].d <= 90)); i--) { const e = y[i]; if ((e.k !== 'pres' && e.k !== 'mid') || !e.h) continue; rows(w, us, c, e); if (e.d > x.cy) voted(us, c, e); }
  for (const e of y) if (e.d > x.cy && (e.k === 'pres' || e.k === 'mid') && e.h) x.cy = e.d;
}
function rows(w: World, us: UsState, c: Country, e: UsCycle): void {
  const gov = c.headParty ? shortOf(us, c, c.headParty) : '', put = (r: Parameters<typeof record>[2]): void => { const l = w.archive?.USA, i = l ? l.findIndex((q) => q.sim && q.day === r.day && q.kind === r.kind) : -1; if (i < 0) record(w, 'USA', r); else if (!same(l![i], r)) l![i] = { ...r, ...(l![i].gov !== undefined ? { gov: l![i].gov } : {}), ...(l![i].leader !== undefined ? { leader: l![i].leader } : {}) }; };
  const now = e.d === w.day || !w.archive?.USA?.some((q) => q.sim && q.day === e.d && q.kind === 'lower'), why = (e.why ?? []).slice(0, 4);
  put({ day: e.d, kind: 'lower', sim: true, seats: table(us, c, e.h), shares: table(us, c, e.hv).slice(0, 6), ...(now ? { gov, leader: c.leader } : {}), ...(e.k === 'mid' ? { note: 'félidős választás' } : {}), ...(why.length ? { why } : {}) });
  put({ day: e.d, kind: 'upper', sim: true, seats: table(us, c, e.s), note: 'részleges megújulás' });
  if (e.k !== 'pres' || !e.pv) return; const p = e.pw && person(us, e.pw), ec = us.el.ec?.y === e.y ? us.el.ec : undefined, win = ec?.win ?? (p ? p.p : undefined), n = Object.values(e.ev ?? {}).reduce((a, b) => a + b, 0);
  put({ day: e.d, kind: 'head', sim: true, ...(n ? { seats: [...table(us, c, e.ev), ...(ec?.faith ? [['eltérő elektor', ec.faith] as [string, number]] : [])] } : {}), shares: table(us, c, e.pv).slice(0, 5), ...(p ? { leader: rowName(us, p.id) } : {}), note: `${n ? 'elektori szavazatok' : 'országos népszavazat'}${win ? `; ${shortOf(us, c, win)} jelöltje` : ''}` });
}
/** A választás napja, a pártok eredménye és a szavazat–mandátum viszony az országsorban (a leváló vagy felfüggesztett modell után a motor ebből folytatja). */
function voted(us: UsState, c: Country, e: UsCycle): void {
  c.lastElection = e.d; c.lastContest = e.d; const n = Object.values(e.h!).reduce((a, b) => a + b, 0) || 1, k = seatPower(c.inst.electoral.kind);
  for (const p of c.parties) { if (p.ideo) p.ideo.e = [e.d, r4(e.hv?.[p.id] ?? p.support)]; if (p.id !== LUMP) p.bias = r4(clamp(dlog(Math.max(0.002, (e.h![p.id] ?? 0) / n)) - k * dlog(Math.max(0.004, e.hv?.[p.id] ?? p.support)), -2, 2)); }
  void us;
}

// ================================================================ kiírás
/** Az állapot kiírása a motor országsorába (idempotens: kétszer hívva ugyanazt adja). */
export function sync(w: World): void {
  const us = w.us, c = w.countries.USA; if (!us || !c || !usOn(w)) return; const x = ext(us);
  offices(w, us, c, x); archive(w, us, c, x); parties(w, us, c, x); indicators(us, c, x);
}
/** A tisztségek számlálójának az az értéke, amelynél a szövetségi helyek már megvizsgálva változatlanok: a helyi és tagállami változások után így nem kell naponta újra végignézni őket (az állapotból bármikor újraszámolható). */
const QUIET = new WeakMap<UsState, number>();
/** Kell-e ma kiírás a havi lépésen kívül: szövetségi választási nap volt, vagy a tisztségek számlálója óta szövetségi változás történt. */
export function afterDay(w: World): boolean {
  const us = w.us, c = w.countries.USA, x = us?.x?.link; if (!us || !c || !x || !usOn(w)) return false;
  if (us.el.hist.length && us.el.hist[us.el.hist.length - 1].d > x.cy && us.el.hist[us.el.hist.length - 1].d === w.day) return true; // választási nap
  if (us.fed.pres.h !== x.pr || us.fed.term.no !== x.tn || us.fed.term.until !== c.headUntil || c.nextElection <= w.day) return true;
  if (us.sv === x.sv || QUIET.get(us) === us.sv) return false; let h = 0, s = 0; for (const q of us.fed.hou) if (!q.h) h++; for (const q of us.fed.sen) if (!q.h) s++; // helyi és tagállami változás nem indít kiírást
  if (h !== x.vacant[0] || s !== x.vacant[1] || us.fed.cong.from === w.day || us.fed.hou.length !== c.inst.lower.seats || us.fed.sen.length !== c.inst.upper?.seats) return true;
  QUIET.set(us, us.sv); return false;
}
/** A mély modell kormányképe a motor országsorából (az elnök, a pártja, megosztott-e a kormányzás, mióta vezeti a párt a végrehajtó hatalmat); a polity/regime.ts `govOf` függvénye ugyanebből a sorból számol. */
export function usGov(w: World): { head: string; parties: string[]; divided: boolean; since: number } {
  const c = w.countries.USA, g = c.parties.filter((p) => p.inGov), h = g.reduce((a, p) => a + p.seats, 0), u = Object.values(c.upper?.seats ?? {}).reduce((a, b) => a + b, 0), s = g.reduce((a, p) => a + (c.upper?.seats[p.id] ?? 0), 0);
  return { head: c.leader, parties: g.map((p) => p.id), divided: !(2 * h > c.inst.lower.seats && 2 * s >= u), since: c.govSince };
}

// ================================================================ felfüggesztés és újraindulás
const fedOf = (us: UsState): string[] => [OF.P, OF.VP, ...us.fed.cab.map((q) => OF.cab(q.k)), ...us.fed.sc.j.map((_, i) => OF.just(i)), ...us.fed.hou.map((s) => OF.house(s.st, s.d)), ...us.fed.del.map((s) => OF.del(s.st)), ...us.fed.sen.map((s) => OF.sen(s.st, s.cl))];
const seatKey = (us: UsState, s: UsSeat | UsSenSeat): string => ('cl' in s ? OF.sen(s.st, s.cl) : us.fed.del.includes(s) ? OF.del(s.st) : OF.house(s.st, s.d));
/** Az alkotmányos rend megszakadt: a szövetségi tisztségek megüresednek (semleges távozás), a folyamatban lévő szövetségi eljárások megszűnnek; a tagállami és a helyi élet megy tovább. */
function suspend(w: World, us: UsState): void {
  const c = w.countries.USA, P = c.pol, why = [`a motor intézményi mutatói szerint a szövetségi választások rendje megszakadt (a választások mutatója ${Math.round(100 * (P?.i[I.elect] ?? 0))}/100)`, `az ország stabilitása ${Math.round(100 * c.stability)}/100`];
  if (us.evo.cr) endCrisis(w, why); us.on = 0; us.off = { d: w.day, why }; let n = 0; const d0 = (since: number): string => `a hivatali idő ${Math.max(0, w.day - since)} nap volt`;
  for (const of of fedOf(us)) {
    const h = holder(us, of); if (!h?.h) continue; n++;
    vacate(w, of, 'exit', { quiet: 1 }); if ((of === OF.P || of === OF.VP) && isFict(h.h)) personEvent(w, 'exit', h.h, of, { why: [d0(h.since)] }); // valós személyt ilyen eseménnyel egy napra eső bejegyzés sem nevez meg: a pályaállomása őrzi a semleges távozást
  }
  for (const s of [...us.fed.hou, ...us.fed.del, ...us.fed.sen]) if (s.sp !== undefined) setSpecial(w, seatKey(us, s), 0); // a kiírt időközi választások elmaradnak
  us.nx = us.nx.filter((e) => !(e.of === OF.bodyCong || (!e.of.startsWith('B:') && levelOf(e.of) === 'F'))); us.sv++;
  const F = us.fed; delete us.el.ec; us.el.nom = []; F.msr = []; delete F.imp; F.lead = {}; F.com = []; F.ctl = { h: [], s: [] }; delete F.bud.shut; delete F.bud.dlc; F.sc.doc = [];
  usLog(w, { k: 'suspend', lv: 'F', t: 'Megszakadt a szövetségi alkotmányos rend: a szövetségi tisztségek megüresedtek, a tagállami és helyi önkormányzatok működnek.', why, fx: [`megüresedett szövetségi tisztségek: ${n}`, 'a szövetségi réteg a következő törvényes szövetségi választáson indulhat újra'] });
  const x = ext(us); x.pr = ''; x.m = {}; delete x.sh; note(w, 'suspend');
}
/** A következő törvényes szövetségi választás előestéje, ha az alkotmányos rend helyreállt: a réteg újraindul, a másnapi választáson kizárólag kitalált személyek indulnak. */
function resume(w: World, us: UsState): void {
  const c = w.countries.USA, P = c.pol, x = ext(us), d = us.off?.d ?? w.day; us.on = 1; delete us.off;
  if (P) { delete P.tr; delete P.sus; delete P.junta; delete P.pre; P.last = { ...P.last, resume: w.day }; }
  // az átmenet kitalált vezetője megbízottként viszi az elnöki hivatalt, amíg a választásból vagy az utódlási rendből elnök lesz
  const E = c.elite, old = E?.hog ? E.p[E.hog] : undefined, party = old?.party && live(us).some((p) => p.id === old.party) ? old.party : '';
  const p = create(w, { st: DC, party, key: 'P@resume' + w.day, fame: 0.6, ...(old && !old.q ? { name: old.name.replace(FIC_MARK, ''), sx: old.sex, b: old.born } : {}) }) ?? create(w, { st: DC, party, key: 'P@resume' + w.day, fame: 0.6 })!;
  const why = [`a szövetségi réteg ${w.day - d} napig szünetelt`, `a következő szövetségi választás napja: ${nextDue(us, 'gen') - w.day} nap múlva`];
  usLog(w, { k: 'suspend', lv: 'F', t: 'Helyreállt a szövetségi alkotmányos rend: a holnapi szövetségi választással a szövetségi intézmények újraindulnak.', why });
  if (old && !old.q) { old.role = 'G'; x.m[p.id] = old.id; x.pr = p.id; } x.tn = us.fed.term.no; x.cy = Math.max(x.cy, w.day);
  const until = Math.max(us.fed.term.until, w.day + 1); seat(w, OF.P, p.id, party, { by: 'succ', act: 1, until, quiet: 1 }); // nem az utódlási rend töltötte be: saját, semleges bejegyzést kap
  usLog(w, { k: 'succ', lv: 'F', a: [p.id], o: [OF.P], ...(party ? { p: [party] } : {}), wt: 0.9, t: 'Az átmenet idejére megbízottként {p0} viszi az elnöki hivatalt.', why: ['az átmeneti vezetés a választott elnök hivatalba lépéséig folytatja a hivatal vitelét', `a hivatali idő legkésőbbi vége ${until - w.day} nap múlva`] });
  note(w, 'resume');
  // a holnap nem soros kongresszusi helyek betöltését (kinevezés, időközi választás) a tisztségváltás szokásos értesítése indítja el
  for (const s of [...us.fed.sen, ...us.fed.del, ...us.fed.hou]) { const of = seatKey(us, s); if (!s.h && nextRegular(w, of, w.day) !== w.day + 1) note(w, 'seated', of); }
  sync(w);
}
/** A szövetségi réteg állapota az országsor intézményeihez igazodik. */
function transition(w: World): void {
  const us = usOf(w); if (!w.countries.USA) return; const ok = lawful(w);
  if (us.on === 1 && !ok) suspend(w, us);
  else if (us.on === 0 && us.off && ok) {
    const nx = nextFed(w); if (nx === w.day + 1 && nextDue(us, 'gen') === nx) { resume(w, us); return; }
    if (nx && w.countries.USA.nextElection !== nx) w.countries.USA.nextElection = nx; // a helyreállt rend első választása a törvényes szövetségi választás: a motor saját alapító választást nem tart (util.ts: usIdle)
  }
}

// ================================================================ leválás
/** Egyezik-e a mentés az adatcsomaggal (az azonosítótáblák mentett hosszáig számolt ujjlenyomat alapján). */
export function packOk(w: World): boolean { const us = w.us; if (!us) return true; const p = packDigest(us.pk.n); return same([us.pk.v, us.pk.n, us.pk.dig], [p.v, p.n, p.dig]); }
/**
 * A már megtartott, de még hivatalba nem lépett választás átvezetése leválás előtt. A motor általános modellje a választás napján cseréli az elnököt és a két kamarát (world/diplomacy.ts: electCollege), és a mély modell nélkül senki sem ültetné
 * be a megválasztottakat: a kitalált győztes ezért most kerül az országsorba, a hivatali idő a következő ciklus végéig tart, a valós elnök megbízatása így nem nyúlik túl a cikluson. Visszaadja a következmények szövegét.
 */
function handOver(w: World, us: UsState, c: Country): string[] {
  const x = ext(us), out: string[] = [], F = us.fed, last = lastCycle(us), row = (id: PartyId): LightParty => c.parties.find((p) => p.id === id) ?? (c.parties.push(newParty(w, us, id)), c.parties[c.parties.length - 1]);
  if (last?.h && us.nx.some((e) => e.of === OF.bodyCong)) {
    const known = new Set(c.parties.filter((p) => p.id !== LUMP).map((p) => p.id)), at = (o: Record<PartyId, number>): Record<PartyId, number> => { const q: Record<PartyId, number> = {}; for (const id of keys(o)) if (o[id] > 0) { const k = known.has(id) ? id : LUMP; q[k] = (q[k] ?? 0) + o[id]; } return q; };
    const H = at(last.h), won = new Map(us.nx.filter((e) => e.h && e.by === 'el').map((e) => [e.of, e])), next = c.nextElection, S: Record<PartyId, number> = {};
    const cls = [1, 2, 3].map((cl): [number, Record<PartyId, number>] => { const o: Record<PartyId, number> = {}; let day = 0; for (const s of F.sen) if (s.cl === cl) { const of = OF.sen(s.st, cl), e = won.get(of), k = home(us, known, e ? { ...s, h: e.h, p: e.p } : s); o[k] = (o[k] ?? 0) + 1; S[k] = (S[k] ?? 0) + 1; if (!day) day = nextRegular(w, of, next - 1); } return [day || Infinity, o]; });
    for (const id of [...keys(H), ...keys(S)]) row(id); for (const p of c.parties) p.seats = H[p.id] ?? 0; c.upper = { seats: S, classes: cls.sort((a, b) => a[0] - b[0]).map((q) => q[1]) };
    out.push(`a két kamara a ${last.y}. évi választás eredménye szerint ül össze`);
  }
  const e = us.el.ec, wait = us.nx.find((q) => q.of === OF.P && q.h), old = c.headUntil ?? 0; if (!wait && !(e && w.day >= e.d && w.day < old && yearOf(old) === e.y + 1)) return out;
  const cyc = us.el.hist.find((q) => q.k === 'pres' && q.y === (e?.y ?? 0)), pid = wait?.h ?? cyc?.pw, pa = wait?.p ?? e?.win ?? e?.tk.find((t) => t.p === pid)?.pa ?? ''; if (!pid || !isFict(pid) || !c.elite) return out;
  const E = c.elite, was = E.hog ? E.p[E.hog] : undefined, same = pid === F.pres.h, gov = c.headParty ?? '', reg = pa ? row(pa).id : null, a = polOf(w, us, c, x, pid, 'G', reg); if (!a) return out;
  c.headUntil = addMonths(old, c.inst.head.termMonths);
  if (same) c.headTerms = (c.headTerms ?? 1) + 1;
  else {
    if (was && was !== a) { leavePol(w, c, was, 'g', was.q ? EXPIRED : LEFT, false); drop(w, was); }
    E.hog = a.id; E.hos = a.id; c.govNo++; c.headTerms = 1; noteElite(w, c, 'hog', `Egyesült Államok: az új elnök ${fictional(a)}`, [`a ${e?.y ?? yearOf(old) - 1}. évi elnökválasztáson szerzett többséget`], a.party, was && was !== a ? [a.id, was.id] : [a.id]);
    c.leader = a.name; c.head = a.name; delete c.leaderQ; delete c.headQ; delete c.leaderActing; delete c.leaderDoubt; delete c.headActing; delete c.headDoubt;
    if (reg) c.headParty = reg; else delete c.headParty; for (const p of c.parties) p.inGov = p.id === reg; if (reg !== gov) { c.govSince = old; turnoverOf(w, us, c, pa); }
  }
  out.push(`az elnöki hivatalt a ${e?.y ?? yearOf(old) - 1}. évi elnökválasztás győztese viszi tovább: ${fictional(a)}`); return out;
}
/** A mély modell leválasztása: a `w.us` törlődik, a motor általános modellje következetes választási naptárral viszi tovább az országot. `why` a krónikába kerül. */
export function usDetach(w: World, why: string): void {
  if (!w.us) return; const c = w.countries.USA, over = c && usOn(w) ? handOver(w, w.us, c) : []; delete w.us; if (w.player?.us) delete w.player.us; for (const k of Object.keys(w.rng)) if (k.startsWith('us:')) delete w.rng[k]; useNames(w); if (!c) return;
  for (let d = c.lastElection, n = 0; c.nextElection <= w.day && n < 200; n++) { d = nextGeneric(c, d); c.nextElection = d; }
  while (c.headUntil !== undefined && c.headUntil <= w.day) c.headUntil += Math.round(c.inst.head.termMonths * 30.4375);
  const t = 'Egyesült Államok: a részletes amerikai modell helyett az általános országmodell fut tovább';
  if (c.pol) pushLog(c, { d: w.day, k: 'us', t, why: [why], fx: [...over, 'a választási naptár változatlan'] }); news(w, { topic: 'world', w: 0.5, title: t, body: `Ok: ${why}. ${over.length ? `Következmények: ${over.join('; ')}. ` : ''}A választási naptár változatlan.`, country: 'USA', tone: 0 });
}

// ================================================================ hírek és krónika
/** Egy tisztség rövid megnevezése a világ híreiben. */
function title(of: string): string {
  const r = parseOffice(of), st = r.st >= 0 ? USPS[r.st] : '';
  return r.k === 'P' ? 'az Egyesült Államok elnöke' : r.k === 'VP' ? 'az Egyesült Államok alelnöke' : r.k === 'J' ? 'a Legfelsőbb Bíróság bírája' : r.k === 'C' ? 'szövetségi kormánytag' : r.k === 'H' ? `képviselő (${st}-${r.i})` : r.k === 'S' ? `szenátor (${st})` : r.k === 'D' ? `küldött a Képviselőházban (${st})` : 'amerikai tisztségviselő';
}
/** A motor intézményi krónikája (legfeljebb 40 bejegyzés; a besorolásváltások maradnak meg legtovább, mint a polity/regime.ts `logEv` függvényében). */
function pushLog(c: Country, e: PolityEvent): void { const L = c.pol!.log; L.push(e); while (L.length > 40) L.splice(Math.max(0, L.findIndex((q) => q.k !== 'up' && q.k !== 'down')), 1); }
/**
 * A nap kiemelt szövetségi bejegyzései a világ hírei közé, az esemény napjával keltezve, az intézményi események a motor krónikájába. A nap végén fut (index.ts: usDay), ezért a választás
 * eredménye már a választás napján olvasható. `L.fd`: az utolsó nap, amelynek a bejegyzései már átkerültek; régi mentésben az előző napiak is most kerülnek át (addig egy nap késéssel jártak).
 */
export function forwardDay(w: World): void {
  const us = w.us; if (!us) return;
  const L = us.log, play = usPlay(w), from = (L.fd ?? w.day - 2) + 1, out = []; for (let i = L.e.length - 1; i >= 0 && L.e[i].d >= from; i--) { const e = L.e[i]; if (e.d <= w.day && e.lv === 'F' && e.src !== 'user' && e.wt >= (play ? NEWS_PLAY : NEWS_BG)) out.push(e); }
  for (const e of out.reverse()) {
    const y = yearOf(e.d); if (L.fy !== y) { L.fy = y; L.fw = 0; }
    const show = (t: string): string => render(t, e, (p) => rowName(us, p), title), head = show(e.t).replace(/\.$/, ''), keep = L.fw < (play ? KEEP_PLAY : KEEP_BG) && e.wt >= (play ? KEEP_WP : KEEP_W), wt = keep ? 0.62 + 0.3 * clamp(e.wt - 0.6, 0, 0.4) : Math.min(0.6, 0.3 + 0.3 * e.wt); if (keep) L.fw++;
    const item = news(w, { topic: play ? 'politics' : 'world', w: wt, title: `${play || /Egyesült Államok/.test(head) ? '' : 'Egyesült Államok: '}${head}`, body: `${e.why.length ? `Okok: ${e.why.map(show).join('; ')}. ` : ''}${e.fx?.length ? `Következmények: ${e.fx.map(show).join('; ')}. ` : ''}${e.src === 'pend' ? '(A kezdőnap előtt eldőlt változás.)' : '(Szimulált esemény.)'}`, country: 'USA', tone: 0 }); item.day = e.d;
  }
  const c = w.countries.USA; if (c?.pol) for (const e of us.evo.h) if (e.d >= from && e.d <= w.day && e.lv === 'F' && e.k !== 'party') pushLog(c, { d: e.d, k: 'us', t: `Egyesült Államok: ${e.t}`, why: [...e.why], fx: [...e.fx] });
  L.fd = w.day;
}

// ================================================================ események
on('init', 'link', (w) => {
  const us = usOf(w), c = w.countries.USA; if (!c) return; ext(us);
  // az archívum kezdő sora a dokumentált választási eredményből készül, mielőtt az ülésező (még a korábbi) Kongresszus összetétele az országsorba kerül
  if (!w.archive?.USA) (w.archive ??= {}).USA = [{ ...startRow(c, w.start), ...(w.start < congressStart(w, yearOf(w.start)) ? { note: `a ${yearOf(c.lastElection)}. novemberi választás dokumentált eredménye; az új összetétel hivatalba lépésének napja: ${huDay(congressStart(w, yearOf(w.start)))}` } : {}) }]; newGov(w, us, c); ext(us).fe = r4(structural(us)); sync(w);
});
on('load', 'link', (w) => { const us = usOf(w); if (w.countries.USA && !us.x?.link) { ext(us); sync(w); } });
on('day', 'link', (w) => { transition(w); const us = usOf(w), s = us.fed.bud.shut; if (s && us.on === 1) { const x = ext(us); x.sh = (x.sh ?? 0) + (s.k === 'full' ? 1 : 0.5); } });
on('month', 'link', (w) => { const us = usOf(w), c = w.countries.USA; if (!c || !usOn(w)) return; const x = ext(us); newGov(w, us, c); fiscalLine(us, c, x); shocks(w, us, x); });
on('sync', 'link', sync);

// ================================================================ ellenőrzők
checker('link:row', (w, us, bad) => {
  const c = w.countries.USA, x = us.x?.link; if (!c || !x || !usOn(w)) return; const sum = (o: Record<string, number>): number => Object.values(o).reduce((a, b) => a + b, 0);
  const h = c.parties.reduce((a, p) => a + p.seats, 0); if (h !== c.inst.lower.seats) bad(`az országsor képviselőházi helyeinek összege ${h}, a kamara mérete ${c.inst.lower.seats}`);
  const s = sum(c.upper?.seats ?? {}), k = (c.upper?.classes ?? []).reduce((a, q) => a + sum(q), 0); if (s !== c.inst.upper?.seats || k !== s) bad(`az országsor szenátusi helyeinek összege ${s}, osztályonként ${k}, a kamara mérete ${c.inst.upper?.seats}`);
  if (c.upper?.next !== undefined) bad('a Szenátusnak saját választási napja van az országsorban'); if (!(c.nextElection > w.day)) bad(`a következő választás napja elmúlt (${c.nextElection})`);
  const t = c.parties.reduce((a, p) => a + p.support, 0); if (Math.abs(t - 1) > 0.002) bad(`a pártok támogatottságának összege ${t}`); if (c.parties.filter((p) => p.id !== LUMP).length > CAPS.engParties) bad('túl sok amerikai párt a motor pártjai között');
  if (us.sv === x.sv) {
    if (c.headUntil !== us.fed.term.until) bad('az elnöki megbízatás vége eltér az országsorban'); if (us.fed.pres.h !== x.pr) bad('az országsor elnöke nem a hivatalban lévő elnök');
    const name = us.fed.pres.h ? rowName(us, us.fed.pres.h) : ''; if (c.leader !== name && !(isReal(us.fed.pres.h) && !c.leader)) bad('az országsor vezetőjének neve eltér az elnökétől');
  }
});
checker('link:elite', (w, us, bad) => {
  const c = w.countries.USA, E = c?.elite; if (!E || !us.x?.link || !usOn(w)) return; const n = Object.keys(E.p).length; if (n > 40) bad(`${n} szereplő az országsorban`);
  for (const p of c.parties) { if (p.id === LUMP) continue; const L = p.leader ? E.p[p.leader] : undefined; if (!L || L.q || L.role !== 'L' || L.party !== p.id) bad(`${p.id}: a pártelnök hiányzik vagy nem kitalált szereplő`); if ((p.fac?.length ?? 0) > 4) bad(`${p.id}: ${p.fac!.length} áramlat az országsorban`); for (const f of p.fac ?? []) if (f.head && !E.p[f.head]) bad(`${p.id}: az áramlat vezetője hiányzik`); }
  for (const a of Object.values(E.p)) if (a.q && (a.t || a.pos || a.st || a.cm || a.party || a.gr !== undefined || a.el)) bad('valós személy szimulált jellemzővel az országsorban');
  const g = E.hog ? E.p[E.hog] : undefined; if ((g?.name ?? '') !== c.leader || (g?.q ?? undefined) !== c.leaderQ || E.hos !== E.hog) bad('az elnök szereplője és az országsor vezetője eltér');
});
