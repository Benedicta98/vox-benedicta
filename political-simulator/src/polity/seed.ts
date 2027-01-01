/**
 * Kiinduló értékek: az országok intézményi mutatói a V-Dem országos adatsorából, a pártok profilja a V-Party szakértői felméréséből.
 * Ahol nincs forrásadat, a program jelölt modellbecslést ad (pártcsalád a név alapján, vagy középérték), és ezt minden dimenziónál nyilvántartja.
 * Valós személyhez a program nem rendel sem ideológiai eltérést, sem jellemvonást: a valós politikus a pártja irányvonalán áll.
 */
import { isResidual } from '../world/residual.ts';
import { isNation } from '../usa/util.ts';
import type { Actor, Country, Ideo, LightParty, Nation, Party, Polity, World } from '../world/types.ts';
import { ROW, VDEM, VPARTY } from '../world/data.ts';
import { clamp } from '../core/dmath.ts';
import { hashString } from '../core/rng.ts';
import { dayOf, parseDay, ymd } from '../core/calendar.ts';
import { AXES, D, I, INDS, ND, NI, classify, extreme, label, scores } from './dims.ts';
import { ensureElite } from './elite.ts';
import { seedHeadTerms } from './constitution.ts';
import { WORLD } from '../people/db.ts';
import { hostOf } from './host.ts';

const c01 = (x: number): number => clamp(x, 0.02, 0.98);
/** névből származó, ismételhető szórás −1…1 (nem fogyasztja a szimuláció véletlenszám-folyamait) */
export const jit = (key: string, k = 0): number => ((hashString(key + '#' + k) % 2001) / 1000) - 1;
const snap = (day: number, v: number[]): number[] => [day, ...v.map((x) => Math.round(x * 100))];

// ---- országok ----
const FORM = (id: string): Polity['form'] => { const g = (ROW.get(id)?.gov ?? '').toLowerCase(); return /theocra/.test(g) ? 'theocracy' : /monarch|kingdom|sultanate|emirate|principality|duchy/.test(g) ? 'monarchy' : 'republic'; };
/** A V-Dem adatsor értéke a megadott évre (0…1); ha abban az évben hiányzik, legfeljebb tíz évvel korábbról. */
export function vdemAt(id: string, key: string, year: number): number | null {
  const r = VDEM.rows[id]?.[key]; if (!r) return null;
  for (let y = Math.min(year, VDEM.y1); y >= Math.max(VDEM.y0, year - 10); y--) { const x = r[y - VDEM.y0]; if (x != null) return key === 'row' ? x : x / 100; }
  return null;
}
/**
 * A dokumentált közelmúlt: a kilenc intézményi mutató (a korrupció nélkül) átlagának változása a kezdőév előtti öt évben; forrás nélkül 0. Ebből látszik, hogy a kezdőnapon
 * hivatalban lévő kormányzat alatt éppen zajlott-e leépítés vagy helyreállítás: a modell ezt nem találgatja, hanem a dokumentált idősorból veszi.
 */
export function vdemTrend(id: string, start: number): number {
  const year = clamp(ymd(start).y - 1, VDEM.y0, VDEM.y1); if (!VDEM.rows[id]) return 0; let s = 0, n = 0;
  for (const k of INDS) { if (k === 'corr') continue; const a = vdemAt(id, k, year - 5), b = vdemAt(id, k, year); if (a == null || b == null) continue; s += b - a; n++; }
  return n ? s / n : 0;
}
/** A dokumentált idősor egy országra a kezdőévig (a felület ezt a szimulált szakasztól elkülönítve mutatja). */
export function vdemSeries(id: string, untilYear: number): { y: number; v: (number | null)[] }[] {
  const R = VDEM.rows[id]; if (!R) return []; const out: { y: number; v: (number | null)[] }[] = [];
  for (let y = VDEM.y0; y <= Math.min(untilYear, VDEM.y1); y++) out.push({ y, v: INDS.map((k) => { const x = R[k]?.[y - VDEM.y0]; return x == null ? null : x / 100; }) });
  return out;
}
const PAST = new Map<string, { age: number; bd: number }>();
/**
 * A dokumentált múlt két adata a kezdőév előtti idősorból (a játék saját besorolásával és tehetetlenségével, 1990-től): hány éve tartozik az ország a kezdőnapi osztályába (`age`), és hány éve
 * történt az utolsó hirtelen összeomlás, azaz egy év alatt legalább két osztálynyi romlás vagy zárt autokráciába esés (`bd`; 99, ha a forrás 1990 óta nem rögzít ilyet). Forrás nélkül: ismeretlen (age 12, bd 99).
 * Nem tárolódik a mentésben: a forrásadatból bármikor újraszámolható.
 */
export function vdemPast(id: string, start: number): { age: number; bd: number } {
  const y1 = clamp(ymd(start).y - 1, VDEM.y0, VDEM.y1), key = id + ':' + y1, hit = PAST.get(key); if (hit) return hit;
  const out = { age: 12, bd: 99 }, R = VDEM.rows[id];
  if (R) { const last: (number | null)[] = INDS.map(() => null); let reg = -1, since = -99, moved = false, changed = VDEM.y0, bd = -99;
    for (let y = VDEM.y0; y <= y1; y++) { INDS.forEach((k, j) => { const x = R[k]?.[y - VDEM.y0]; if (x != null) last[j] = x / 100; }); if (last.some((x) => x === null)) continue; const v = last as number[];
      if (reg < 0) { reg = classify(v); changed = y; continue; }
      const mg = 0.025 + 0.025 * (moved ? clamp(1 - (y - since) / 5, 0, 1) : 0), sh = (m: number): number[] => v.map((x, k) => clamp(k === I.corr ? x : x + m, 0, 1));
      const strict = classify(sh(-mg)), loose = classify(sh(mg)), now = strict < reg ? strict : loose > reg ? loose : reg;
      if (now !== reg) { if (now - reg >= 2 || (now > reg && now >= 4)) bd = y; reg = now; since = y; moved = true; changed = y; } }
    if (reg >= 0) { out.age = y1 - changed + (changed === VDEM.y0 ? 10 : 0); out.bd = bd > -99 ? y1 - bd : 99; } } // az idősor elején már fennálló besorolás legalább tíz évvel régebbi
  PAST.set(key, out); return out;
}
/** A mostani besorolás kora években: a szimulációban történt utolsó váltás óta, vagy ha még nem volt, a dokumentált idősor szerint a kezdőnapig, azóta továbbszámolva. */
export const orderAge = (w: World, id: string, P: Polity): number => (P.since > w.start ? (w.day - P.since) / 365.25 : vdemPast(id, w.start).age + (w.day - w.start) / 365.25);
// —— hangolható állandók (dokumentált mérce: V-Dem v16 1990–2025; a felfüggesztett rendek meghatározása és évi 14,5%-os kilépési aránya: tools/bench/suspended-documented.ts) ——
/** megszűnt a választás: a választások tisztasága ez alatt van; a törés előtt még volt: legalább ennyi; ennyi éven belül; a törés évének számít az az év, amelyben a mutató az előző évi érték ekkora hányada alá esik */
export const SUS_NOW = 0.03, SUS_WAS = 0.12, SUS_YEARS = 12, SUS_BREAK = 0.6;
const SUSP = new Map<string, { y: number; pre: number[] } | null>();
/**
 * Felfüggesztett alkotmányos rend a kezdőnapon, a dokumentált idősorból, szabály szerint: a választások tisztasága most gyakorlatilag nulla, de az előző tizenkét év valamelyikében
 * még legalább 0,12 volt. A törés éve az az év, amelyben a mutató összeomlott; a törés előtti szintek a megelőző év értékei. Forrás nélkül, illetve ha nem volt ilyen törés: null.
 */
export function vdemSuspended(id: string, start: number): { y: number; pre: number[] } | null {
  const y1 = clamp(ymd(start).y - 1, VDEM.y0, VDEM.y1), key = id + ':' + y1, hit = SUSP.get(key); if (hit !== undefined) return hit;
  const el = (y: number): number => vdemAt(id, 'elect', y) ?? 0; let out: { y: number; pre: number[] } | null = null;
  if (VDEM.rows[id] && vdemAt(id, 'elect', y1) !== null && el(y1) < SUS_NOW) {
    let y = y1 - 1; const lo = Math.max(VDEM.y0, y1 - SUS_YEARS); while (y >= lo && el(y) < SUS_WAS) y--;
    if (y >= lo) { const b = y > VDEM.y0 && el(y) < SUS_BREAK * el(y - 1) ? y : y + 1, pre = INDS.map((k) => vdemAt(id, k, b - 1)); if (pre.every((v) => v !== null)) out = { y: b, pre: pre as number[] }; } }
  SUSP.set(key, out); return out;
}
/** Ahol az alkotmányos rend maga ruházza a hatalmat egyetlen pártra, uralkodóra vagy vallási vezetésre, ott nem felfüggesztett választásról, hanem más rendről van szó. */
const OTHER_ORDER = new Set(['oneparty', 'absolute', 'theocratic']), ENDED = ['restore', 'opening', 'pressed', 'pact', 'revolt', 'entrench', 'coup', 'annul', 'resume'];
/** a kezdőnapon hivatalban lévő kormányfő hivatalba lépésének napja a forrásolt tisztségadatokból (ha nincs adat: nagyon régi) */
export function headSince(id: string, start: number): number { let d = -1e9; for (const x of WORLD.offices[id] ?? []) if (x[0] === 'hog') { const a = parseDay(x[2]), z = x[3] ? parseDay(x[3]) : 1e9; if (a <= start && z >= start && a > d) d = a; } return d; }
/** A felfüggesztett rend állapotának beállítása a dokumentált múltból (kezdőnapon, illetve régi mentésben, ha ott azóta sem besorolásváltás, sem a rendet érintő fordulat nem történt). */
function seedSuspended(c: Country, start: number): void {
  const P = c.pol!; if (P.regime < 4 || P.hist.length || P.sus || P.junta || P.tr || P.src !== 'vdem' || P.i[I.elect] >= SUS_WAS || OTHER_ORDER.has(c.inst.system) || ENDED.some((k) => P.last?.[k] !== undefined)) return;
  // ha a játék saját, keltezett tisztségadatai szerint az idősor utolsó éve után új kormányfő lépett hivatalba, az idősor vége már nem írja le a kezdőnapi helyzetet: ekkor a program nem állít felfüggesztett rendet
  const s = vdemSuspended(c.id, start); if (!s || headSince(c.id, start) >= dayOf(clamp(ymd(start).y - 1, VDEM.y0, VDEM.y1) + 1, 1, 1)) return;
  P.sus = { d: dayOf(s.y, 7, 1), k: 'doc', y: s.y }; P.pre = [...s.pre];
}
export function seedPolity(c: Country, start: number): Polity {
  const year = clamp(ymd(start).y - 1, VDEM.y0, VDEM.y1), has = !!VDEM.rows[c.id];
  const sys = c.inst.system, open = c.inst.lower.elected && c.inst.electoral.kind !== 'none';
  // forrás nélkül: a kormányforma és az intézményi bizalom alapján adott, jelölt becslés
  const base = sys === 'oneparty' || sys === 'absolute' ? 0.1 : sys === 'theocratic' ? 0.16 : sys === 'transitional' ? 0.22 : open ? clamp(0.3 + 0.62 * c.eco.trust, 0.3, 0.9) : 0.2;
  const i = INDS.map((k, n) => { const x = has ? vdemAt(c.id, k, year) : null; return x != null ? x : k === 'corr' ? clamp(1 - base - 0.05, 0.05, 0.9) : clamp(base + 0.05 * jit(c.id, n), 0.03, 0.95); });
  const row = has ? vdemAt(c.id, 'row', year) : null, unel = (row === 0 && classify(i) < 3) || (!has && (sys === 'absolute' || sys === 'theocratic')), regime = classify(i, unel);
  return { i, i0: [...i], src: has ? 'vdem' : 'est', ...(has ? { y: year } : {}), ...(row != null ? { row } : {}), ...(unel ? { unel: 1 as const } : {}), regime, r0: regime, since: start, hist: [], log: [], ser: [snap(start, i)], mob: 0, form: FORM(c.id) };
}

// ---- pártok ----
const FAMILIES: [RegExp, string, number, number, number][] = [
  [/communist|marxist|workers.? party|kommunista|munkáspárt/i, 'kommunista', 0.12, 0.45, 0.5],
  [/green|ecolog|zöld/i, 'zöld', 0.3, 0.2, 0.25],
  [/social.?democrat|socialist|labou?r|szocialista|szociáldemokrata/i, 'szociáldemokrata vagy szocialista', 0.3, 0.38, 0.4],
  [/christian|kereszténydemokrata/i, 'kereszténydemokrata', 0.58, 0.68, 0.5],
  [/conservative|konzervatív/i, 'konzervatív', 0.68, 0.68, 0.6],
  [/liberal|liberális|szabad demokrat/i, 'liberális', 0.6, 0.3, 0.3],
  [/nationalist|national|patriot|nemzeti|freedom party|hazánk/i, 'nemzeti', 0.55, 0.7, 0.78],
  [/islam|justice and development/i, 'vallási konzervatív', 0.5, 0.82, 0.62],
  [/farmer|agrarian|peasant|kisgazda|agrár/i, 'agrárpárt', 0.52, 0.66, 0.6],
];
/**
 * A játék magyar pártjai közül azok, amelyeket a V-Party (2019-ig) nem tartalmaz: pártcsalád szerinti, jelölt becslés.
 * Az alap ellenőrizhető tény (európai parlamenti frakció vagy a párt saját besorolása), az értékek modellbecslések.
 */
const HU_EST: Record<string, { fam: string; why: string; v: [number, number, number]; pop?: number; rad?: number; dem?: number; law?: number }> = {
  TISZA: { fam: 'jobbközép néppárti', why: 'az Európai Néppárt frakciójának tagja (2024-től)', v: [0.58, 0.55, 0.42], pop: 0.5, rad: 0.25, dem: 0.82, law: 0.82 },
  MH: { fam: 'nemzeti radikális', why: 'a Szuverén Nemzetek Európája frakció tagja (2024-től)', v: [0.5, 0.86, 0.92], pop: 0.78, rad: 0.78, dem: 0.45, law: 0.35 },
  MKKP: { fam: 'viccpárt, zöld-liberális irányokkal', why: 'a párt saját meghatározása', v: [0.4, 0.2, 0.28], pop: 0.45, rad: 0.3, dem: 0.88, law: 0.85 },
  MOM: { fam: 'liberális', why: 'a Renew Europe frakció tagja volt (2019–2024)', v: [0.58, 0.2, 0.2], pop: 0.3, rad: 0.22, dem: 0.9, law: 0.9 },
};
type Seed = { v: number[]; s: string; ref: string };
/** Profil összeállítása: `doc` a V-Party-vektor [gazdaság, értékrend, nemzet, dem., jogállam, radikalizmus, populizmus, antipluralizmus] vagy null. */
function compose(key: string, doc: (number | null)[] | null, est: { e: number; s: number; n: number; dem: number; law: number; pop: number; rad?: number }, o: { seatShare: number; inGov: boolean }): { v: number[]; s: string } {
  const v = new Array<number>(ND).fill(0.5), s = new Array<string>(ND).fill('e');
  const put = (k: number, x: number | null | undefined, alt: number): void => { if (x != null) { v[k] = c01(x / 100); s[k] = 'd'; } else v[k] = c01(alt); };
  put(D.econ, doc?.[0], est.e); put(D.soc, doc?.[1], est.s); put(D.nat, doc?.[2], est.n); put(D.dem, doc?.[3], est.dem); put(D.pop, doc?.[6], est.pop);
  // Jogállami (intézményi) elkötelezettség: a V-Party saját összetett antipluralizmus-indexének fordítottja (négy tétel: pluralizmus, kisebbségi jogok, az erőszak elutasítása,
  // az ellenfél tisztelete). Egyetlen tétel (a kisebbségi jogok) önmagában félrevezet: a többségi elvű parlamenti hagyomány pártjait jogállam-ellenesnek mutatná, miközben az index
  // szerint nem azok, és a dokumentált intézményi adatsor szerint kormányon sem építették le a korlátokat. Ahol az index hiányzik, a kisebbségi jogok tétele marad.
  put(D.law, doc?.[7] != null ? 100 - doc[7]! : doc?.[4], est.law);
  const ex = extreme(v), rd = doc?.[5];
  v[D.rad] = c01(rd != null ? 0.55 * (rd / 100) + 0.45 * ex : est.rad ?? 0.15 + 0.7 * ex); s[D.rad] = rd != null ? 'c' : 'e';
  v[D.auth] = c01(0.4 * v[D.soc] + 0.25 * v[D.nat] + 0.35 * (1 - (v[D.dem] + v[D.law]) / 2)); s[D.auth] = doc ? 'c' : 'e';
  v[D.comp] = c01(0.86 - 0.5 * v[D.rad] - 0.22 * v[D.pop] + 0.12 * (v[D.dem] - 0.5) + 0.04 * jit(key, 8)); s[D.comp] = doc ? 'c' : 'e';
  v[D.prag] = c01(0.62 - 0.35 * ex - 0.15 * v[D.rad] + (o.inGov ? 0.1 : 0) + 0.05 * jit(key, 9));
  v[D.amb] = clamp(0.3 + 1.1 * o.seatShare + (o.inGov ? 0.2 : 0) + 0.04 * jit(key, 10), 0.15, 0.95);
  return { v, s: s.join('') };
}

/**
 * Más országok nagyobb pártjai, amelyeket a V-Party (2019-ig) nem tartalmaz: pártcsalád szerinti, jelölt becslés.
 * A besorolás alapja a párt közismert pártcsaládja vagy európai parlamenti frakciója; az értékek a pártcsalád jellemző helyei, nem mérések.
 * [gazdaság, kultúra, nemzet, populizmus, radikalizmus, demokratikus és jogállami elkötelezettség]
 */
export const ARCH: Record<string, { fam: string; v: [number, number, number]; pop: number; rad: number; dem: number; law: number }> = {
  radbal: { fam: 'radikális baloldal', v: [0.16, 0.24, 0.38], pop: 0.6, rad: 0.52, dem: 0.82, law: 0.7 },
  bal: { fam: 'baloldal', v: [0.24, 0.3, 0.42], pop: 0.5, rad: 0.38, dem: 0.85, law: 0.74 },
  szocdem: { fam: 'szociáldemokrata balközép', v: [0.33, 0.3, 0.35], pop: 0.3, rad: 0.22, dem: 0.92, law: 0.86 },
  zoldbal: { fam: 'zöld és baloldali szövetség', v: [0.28, 0.18, 0.25], pop: 0.32, rad: 0.3, dem: 0.92, law: 0.86 },
  liberalis: { fam: 'liberális közép', v: [0.58, 0.28, 0.24], pop: 0.25, rad: 0.2, dem: 0.93, law: 0.9 },
  centrum: { fam: 'centrista, kereszténydemokrata vagy agrár közép', v: [0.54, 0.55, 0.45], pop: 0.3, rad: 0.2, dem: 0.9, law: 0.86 },
  jobbkozep: { fam: 'jobbközép néppárti', v: [0.65, 0.6, 0.48], pop: 0.3, rad: 0.22, dem: 0.9, law: 0.84 },
  konz: { fam: 'nemzeti konzervatív jobboldal', v: [0.63, 0.74, 0.72], pop: 0.58, rad: 0.45, dem: 0.76, law: 0.6 },
  radjobb: { fam: 'nemzeti radikális, populista jobboldal', v: [0.56, 0.8, 0.9], pop: 0.82, rad: 0.68, dem: 0.62, law: 0.42 },
  libjobb: { fam: 'piacpárti, libertárius jobboldal', v: [0.9, 0.52, 0.5], pop: 0.6, rad: 0.5, dem: 0.76, law: 0.66 },
  balpop: { fam: 'baloldali populista', v: [0.22, 0.48, 0.62], pop: 0.78, rad: 0.5, dem: 0.7, law: 0.5 },
  vallasi: { fam: 'vallási konzervatív', v: [0.48, 0.88, 0.62], pop: 0.5, rad: 0.5, dem: 0.62, law: 0.5 },
  vallnac: { fam: 'vallási nacionalista jobboldal', v: [0.58, 0.9, 0.94], pop: 0.7, rad: 0.82, dem: 0.45, law: 0.3 },
};
const ROW_EST: Record<string, [string, string, string][]> = {
  FRA: [['New Popular Front', 'bal', 'baloldali pártok választási szövetsége'], ['Ensemble', 'liberalis', 'pártjai a Renew Europe frakció tagjai']],
  ITA: [['Brothers of Italy', 'konz', 'jobboldali koalíció; pártjai az ECR, a Patrióták Európáért és az Európai Néppárt frakcióiban'], ['Democratic Party–AVS', 'szocdem', 'a Demokrata Párt a Szocialisták és Demokraták frakciójának tagja'], ['Action–Italia Viva', 'liberalis', 'a Renew Europe pártcsaládja']],
  ESP: [['SUMAR', 'radbal', 'baloldali választási platform']],
  POL: [['Third Way', 'centrum', 'a Lengyel Néppárt (Európai Néppárt) és a Polska 2050 (Renew Europe) szövetsége'], ['The New Left', 'szocdem', 'a Szocialisták és Demokraták frakciójának tagja'], ['Confederation', 'radjobb', 'nemzeti és piacpárti radikális szövetség']],
  GBR: [['Reform UK', 'radjobb', 'a Brexit Párt utódja']],
  PRT: [['Social Democratic Party (PPD/PSD)', 'jobbkozep', 'az Európai Néppárt tagja; a neve ellenére jobbközép párt'], ['Chega', 'radjobb', 'a Patrióták Európáért frakció tagja']],
  NLD: [['Green Left - Labour Party', 'zoldbal', 'közös lista; tagjai a Zöldek és a Szocialisták és Demokraták frakcióiban'], ['JA21', 'konz', 'konzervatív-liberális jobboldali párt']],
  CHE: [['Centre Party', 'centrum', 'a kereszténydemokrata CVP és a BDP egyesüléséből (2021)']],
  CZE: [['SPOLU', 'jobbkozep', 'az ODS, a KDU-ČSL és a TOP 09 szövetsége'], ['Motorists for Themselves', 'konz', 'a Patrióták Európáért frakció tagja']],
  SVK: [['Progressive Slovakia', 'liberalis', 'a Renew Europe frakció tagja'], ['Hlas', 'szocdem', 'a Smerből kivált szociáldemokrata párt (2020)']],
  ROU: [['Alliance for the Union of Romanians', 'radjobb', 'az Európai Konzervatívok és Reformerek frakciójának tagja'], ['S.O.S. Romania', 'radjobb', 'nemzeti radikális párt'], ['Party of Young People', 'radjobb', 'szuverenista párt']],
  BGR: [['GERB', 'jobbkozep', 'az Európai Néppárt tagja'], ['PP–DB', 'liberalis', 'reformpárti, Európa-párti szövetség'], ['Vazrazhdane', 'radjobb', 'a Szuverén Nemzetek Európája frakció tagja']],
  DNK: [['Moderaterne', 'liberalis', 'a Renew Europe frakció tagja'], ['Danmarksdemokraterne', 'konz', 'az Európai Konzervatívok és Reformerek frakciójának tagja']],
  NOR: [['Red Party', 'radbal', 'radikális baloldali párt']],
  SRB: [['Aleksandar Vučić', 'konz', 'a Szerb Haladó Párt listája; a párt az Európai Néppárt társult tagja']],
  AUS: [['Liberal–National Coalition', 'jobbkozep', 'a Liberális Párt és a Nemzeti Párt tartós koalíciója']],
  KOR: [['People Power Party', 'konz', 'a konzervatív tábor fő pártja'], ['Rebuilding Korea Party', 'bal', 'reformpárti balközép párt']],
  TUR: [['Good Party', 'konz', 'az MHP-ből kivált nemzeti párt (2017)'], ['Green and the Left Party of the Future', 'bal', 'kurdbarát baloldali párt']],
  BRA: [['Workers’ Party federation', 'bal', 'a Munkáspárt vezette baloldali föderáció'], ['União Progressista', 'jobbkozep', 'jobbközép pártok föderációja']],
  ARG: [['Freedom Advances', 'libjobb', 'a párt saját meghatározása: libertárius'], ['Homeland Force', 'balpop', 'a peronista szövetség']],
  ISR: [['Otzma Yehudit', 'vallnac', 'vallási nacionalista párt'], ['Religious Zionism', 'vallnac', 'vallási nacionalista párt'], ['Ra’am', 'vallasi', 'iszlám konzervatív arab párt'], ['The Democrats', 'szocdem', 'a Munkapárt és a Merec egyesüléséből (2024)']],
  THA: [['People’s Party', 'zoldbal', 'reformpárti progresszív párt, a Move Forward utódja']],
  COL: [['Historic Pact', 'bal', 'baloldali pártszövetség']],
  ZAF: [['uMkhonto weSizwe', 'balpop', 'az ANC-ből kivált populista párt (2023)'], ['Inkatha Freedom Party', 'konz', 'konzervatív, zulu bázisú párt']],
  CHL: [['Chile Podemos', 'jobbkozep', 'jobbközép pártszövetség'], ['New Social Pact', 'szocdem', 'balközép pártszövetség'], ['Approving Dignity', 'radbal', 'baloldali pártszövetség'], ['Christian Social Front', 'konz', 'konzervatív jobboldali szövetség']],
  PER: [['Free Peru', 'radbal', 'marxista baloldali párt'], ['Popular Renewal', 'vallasi', 'vallási konzervatív jobboldali párt']],
  NZL: [['ACT', 'libjobb', 'klasszikus liberális, piacpárti párt']],
  ECU: [['Citizen Revolution Movement', 'balpop', 'a „polgári forradalom” baloldali mozgalma'], ['National Democratic Action', 'jobbkozep', 'jobbközép elnöki párt']],
  TWN: [['Taiwan People’s Party', 'centrum', 'a két nagy tábor közötti centrista párt']],
};
const rowEst = (cid: string, name: string): { fam: string; why: string; v: [number, number, number]; pop: number; rad: number; dem: number; law: number } | undefined => {
  const hit = ROW_EST[cid]?.find(([k]) => name.startsWith(k)), arch = hit ? ARCH[hit[1]] : undefined; return hit && arch ? { ...arch, why: hit[2] } : undefined;
};
const family = (name: string): [string, number, number, number] | null => { for (const [re, f, e, s, n] of FAMILIES) if (re.test(name)) return [f, e, s, n]; return null; };
function vpartyRow(e: { n: string; t: (number | null)[][] } | undefined, year: number): { y: number; r: (number | null)[]; n: string } | null {
  if (!e) return null; let best: (number | null)[] | null = null; for (const t of e.t) if ((t[0] as number) <= year) best = t;
  return best ? { y: best[0] as number, r: best.slice(1), n: e.n } : null;
}
/** Párt kezdő profilja egy országban; `gov`: kormányon van-e, `long`: három évnél régebben. */
function seedFor(c: Country, o: { key: string; name: string; id: string; seatShare: number; inGov: boolean; long: boolean; year: number; hu?: boolean; fict?: boolean }): Seed {
  const { E, L } = scores(c.pol!.i), key = c.id + '/' + o.key;
  // a játék 70 karakterre rövidíti a pártneveket: a hosszabb nevű pártot a név elejéről találja meg
  const rows = VPARTY.rows[c.id], hit = o.hu ? VPARTY.hu[o.id] : rows?.[o.name] ?? (rows && o.name.length >= 70 ? Object.entries(rows).find(([k]) => k.startsWith(o.name))?.[1] : undefined);
  const vp = o.fict ? null : vpartyRow(hit, o.year);
  const hu = vp || o.fict ? undefined : o.hu ? HU_EST[o.id] : rowEst(c.id, o.name), fam = !vp && !hu ? family(o.name) : null;
  // forrás nélkül: a demokratikus és jogállami elkötelezettség becslése az ország mutatóiból és a párt szerepéből indul
  const est = { e: hu?.v[0] ?? fam?.[1] ?? 0.5 + 0.07 * jit(key, 0), s: hu?.v[1] ?? fam?.[2] ?? 0.5 + 0.07 * jit(key, 1), n: hu?.v[2] ?? fam?.[3] ?? 0.5 + 0.07 * jit(key, 2),
    dem: hu?.dem ?? (o.inGov ? 0.12 + 0.92 * E : 0.5 + 0.38 * E), law: hu?.law ?? (o.inGov ? 0.12 + 0.92 * L : 0.5 + 0.35 * L), pop: hu?.pop ?? (o.inGov ? 0.34 : 0.44) + 0.08 * jit(key, 3), rad: hu?.rad };
  const { v, s } = compose(key, vp?.r ?? null, est, o), ss = s, note = '';
  const ref = vp ? `V-Party: ${vp.n}, ${vp.y}. évi választás${note}` : hu ? `becslés pártcsalád alapján (${hu.fam}; ${hu.why})${note}` : fam ? `becslés a párt neve alapján (${fam[0]})${note}` : o.fict ? 'a szimulációban létrejött párt' : `forrás nélkül: középérték körüli modellbecslés${note}`;
  return { v, s: ss, ref };
}
export const makeIdeo = (x: Seed, day: number): Ideo => ({ v: [...x.v], s: x.s, ref: x.ref, v0: [...x.v], hist: [snap(day, x.v)], log: [], lab: label(x.v) });
export const snapIdeo = snap;

/** Kezdőnap: minden ország rendszere és minden párt profilja. Régi mentésnél (ahol ezek hiányoznak) ugyanez pótol, a mentés kezdőnapjának adataiból. */
export function ensurePolity(w: World): void {
  const year = ymd(w.start).y, fresh = w.day - w.start < 45;
  for (const c of Object.values(w.countries)) {
    if (!c.pol) c.pol = seedPolity(c, w.start);
    if (!w.sus0 && !isNation(w, c.id)) seedSuspended(c, w.start); // egyszer dől el: a kezdőnapon, illetve régi mentés első lépésében (a dokumentált idősor később nem hat vissza a szimulációra)
    const all = c.parties.reduce((a, p) => a + p.seats, 0) || 1, long = w.start - c.govSince > 1100;
    for (const p of c.parties) if (!p.ideo && !isResidual(p)) {
      // a keltezett kezdőpontból épült sor (build.ts: DatedChamber) pártjai a saját azonosítójukat viselik: a profiljuk ugyanazzal a kulccsal és ugyanabból a táblából jön, mint amikor az ország a játszott
      const own = !isNation(w, c.id) && p.documented && !p.id.startsWith(c.id + '-');
      const born = !fresh && !p.documented && /-(n|s|d)\d+$/.test(p.id);
      p.ideo = makeIdeo(born ? bornLight(c, p) : seedFor(c, { key: own ? p.id : p.name, name: p.name, id: p.id, seatShare: p.seats / all, inGov: p.inGov, long, year, hu: own, fict: !p.documented && /^(Új Mozgalom|Kormányzó erők|Egyéb erők)/.test(p.name) }), born ? w.day : w.start);
    }
  }
  w.sus0 = 1;
  if (!w.sus1 && hostOf(w)) { if (isNation(w, w.focus)) seedSuspended(w.countries[w.focus], w.start); w.sus1 = 1; } // a játszott ország dokumentált felfüggesztett rendje (polity/host.ts): egyszer dől el, a megváltozott országot a seedSuspended kihagyja
  const n = w.nation, c = w.countries[n.id], hu = n.id === 'HUN', seats = Math.max(1, n.mps.length), gov = new Set(n.government?.parties ?? []), long = w.start - (n.effect.leadSince ?? n.government?.since ?? w.start) > 1100;
  for (const P of n.parties) {
    if (isResidual(P)) continue;
    if (!P.ideo) {
      const light = c.parties.find((q) => q.id === P.id && q.ideo), mine = n.mps.reduce((a, m) => a + (m.party === P.id ? 1 : 0), 0);
      if (light?.ideo && !hu && (P.real || fresh)) P.ideo = { ...makeIdeo({ v: light.ideo.v0, s: light.ideo.s, ref: light.ideo.ref ?? '' }, w.start) };
      else if (P.real || fresh) P.ideo = makeIdeo(seedFor(c, { key: P.id, name: P.name, id: P.id, seatShare: mine / seats, inGov: gov.has(P.id), long: long && P.id === n.government?.parties[0], year, hu, fict: !P.real }), w.start);
      else P.ideo = makeIdeo(bornParty(n, P, c), w.day); // a játszma közben alakult párt: a szülőpárt, illetve az alapító iránya (nem az ország átlagából vett becslés)
      P.ideo.ld = P.leader;
    }
    ensureFactions(n, P);
  }
  for (const a of Object.values(n.actors)) if (a.kind === 'politician' && a.active && !a.q && !a.pos && a.party) { const P = n.parties.find((x) => x.id === a.party); if (P?.ideo) a.pos = personalPos(P, a); }
  ensureElite(w); // a többi ország szereplői (elnökök, vezető politikusok, áramlatok, kormány- és államfő): elite.ts
  seedHeadTerms(w); // az államfői megbízatások vége a keltezett tisztségtáblából (egyszer): constitution.ts
}
/** A szimulációban alakult párt (játszott ország): a kiváló áramlat, illetve az alapító saját álláspontja adja az irányt. */
function bornParty(n: Nation, P: Party, c: Country): Seed {
  const L = n.actors[P.leader], old = P.from ? n.parties.find((x) => x.id === P.from) : undefined, base = old?.ideo?.v ?? new Array<number>(ND).fill(0.5), v = [...base], key = n.id + '/' + P.id;
  const pos = L && !L.q ? L.pos : undefined;
  AXES.forEach((k, j) => { v[D[k]] = c01(pos ? pos[j] : base[D[k]] + 0.1 * jit(key, j)); });
  if (L && !L.q) { v[D.rad] = c01(0.5 * base[D.rad] + 0.25 * extreme(v) + 0.25 * L.traits.temper); v[D.pop] = c01(0.6 * base[D.pop] + 0.4 * (0.25 + 0.5 * L.traits.charisma)); v[D.comp] = c01(0.5 * base[D.comp] + 0.5 * (0.2 + 0.6 * L.traits.patience)); v[D.prag] = c01(0.5 * base[D.prag] + 0.5 * L.traits.pragmatism); }
  v[D.amb] = clamp(0.45 + 0.3 * (L && !L.q ? L.traits.ambition : 0.5), 0.2, 0.95);
  // Szülőpárt nélküli, új szerveződés: az elkötelezettsége abból a közegből jön, amelyben létrejön (az ország intézményi szintje), az alapító jellemével árnyalva;
  // a radikális, illetve erősen populista alapítás gyengébb demokratikus és jogállami elkötelezettséggel indul. (Kiválásnál a szülőpárt értékei öröklődnek.)
  if (!old && c.pol) { const { E, L: Lw } = scores(c.pol.i), integ = L && !L.q ? L.traits.integrity : 0.5;
    v[D.dem] = c01(0.4 + 0.45 * E + 0.08 * jit(key, 6) - 0.3 * Math.max(0, v[D.rad] - 0.45)); v[D.law] = c01(0.38 + 0.45 * Lw + 0.08 * jit(key, 7) - 0.3 * Math.max(0, v[D.pop] - 0.5) + 0.15 * (integ - 0.5)); }
  return { v, s: 'e'.repeat(ND), ref: old ? `a szimulációban alakult: kivált ${old.short} pártból` : 'a szimulációban alakult párt' };
}
/** A szimulációban megjelent új erő egy másik országban: a kormány fő pártjával szemközti oldalról, a válság mélységéhez mért populizmussal. */
export function bornLight(c: Country, p: LightParty): Seed {
  const g = [...c.parties].filter((q) => q.inGov && q.ideo).sort((a, b) => b.seats - a.seats)[0]?.ideo?.v, key = c.id + '/' + p.id, K = clamp((46 - c.satisfaction) / 22, 0, 1), v = new Array<number>(ND).fill(0.5);
  const { E, L } = scores(c.pol!.i);
  AXES.forEach((k, j) => { v[D[k]] = c01(g ? 0.5 - 0.55 * (g[D[k]] - 0.5) + 0.16 * jit(key, j) : 0.5 + 0.2 * jit(key, j)); });
  v[D.pop] = c01(0.45 + 0.4 * K + 0.08 * jit(key, 5)); v[D.rad] = c01(0.25 + 0.35 * K + 0.3 * extreme(v)); v[D.dem] = c01(0.55 + 0.3 * E + 0.12 * jit(key, 6)); v[D.law] = c01(0.5 + 0.3 * L + 0.12 * jit(key, 7));
  v[D.comp] = c01(0.8 - 0.5 * v[D.rad] - 0.2 * v[D.pop]); v[D.prag] = c01(0.5 + 0.1 * jit(key, 9)); v[D.amb] = 0.6;
  return { v, s: 'e'.repeat(ND), ref: 'a szimulációban megjelent új párt' };
}
/** Az áramlatok iránya a párt vonalához képest: a derékhad a vonalon áll, a többi áramlat kis, ismételhető eltéréssel. */
export function ensureFactions(n: Nation, P: Party): void {
  P.factions.forEach((f, i) => { if (!f.lean) { const key = n.id + '/' + P.id + '/' + f.name, m = i === 0 ? 0 : 0.09; f.lean = AXES.map((k, j) => +(m * jit(key, j) - (i === 1 ? 0.05 * Math.sign((P.ideo?.v[D[k]] ?? 0.5) - 0.5) : 0)).toFixed(3)); } });
}
/** Kitalált politikus saját álláspontja: az áramlata iránya és egyéni eltérés; a hűségesebb szereplő közelebb áll a párt vonalához. */
export function personalPos(P: Party, a: Actor): number[] {
  const v = P.ideo!.v, f = P.factions.find((x) => x.head === a.id) ?? P.factions[hashString(a.id + P.id) % Math.max(1, P.factions.length)], w = 0.11 * (1.25 - 0.6 * a.traits.loyalty);
  return AXES.map((k, j) => +c01(v[D[k]] + (f?.lean?.[j] ?? 0) + w * jit(a.id + '/' + a.name, j)).toFixed(3));
}
/** Régi mentések és ellenőrzés: a tömbök hossza. */
export const validIdeo = (x: Ideo | undefined): boolean => !!x && x.v.length === ND && x.s.length === ND;
export const validPolity = (x: Polity | undefined): boolean => !!x && x.i.length === NI;
export { I };
