/**
 * Az amerikai modell oksági naplója. Minden szimulált esemény ide kerül az okaival (a szimuláció állapotából vett számokkal) és a következményeivel.
 * A napló szintenként korlátos (types.ts: CAPS): a régi, kis súlyú bejegyzések kötegekben hullanak ki, a számlálók megmaradnak.
 *
 * Nevek és tisztségek a tárolt szövegben soha nem állnak: a szöveg `{p0}`, `{p1}` … (személyek, az `a` tömb sorrendjében) és `{o0}`, `{o1}` … (tisztségek, az `o` tömb sorrendjében)
 * helyőrzőket tartalmaz, a név és a tisztség megnevezése megjelenítéskor kerül a helyükre (`render`). Így a tartalmi szabályok gépileg ellenőrizhetők.
 *
 * Valós személyt (az azonosítója `r` betűvel kezdődik) megnevező bejegyzés kizárólag a `personEvent` rögzített sablonjaival készülhet, a zárt eseménylista szerint:
 * hivatalba lépés a kezdőnap előtt eldőlt változás alapján, indulás a betöltött tisztség újabb ciklusáért, választási eredmény, a megbízatás lejárta, cikluskorlát,
 * semleges távozás, hivatali sorrend szerinti utódlás. Az ilyen bejegyzés okai csak számszerű választási és intézményi tények lehetnek (guard.ts ellenőrzi).
 * Az `usLog` szabad szövegű bejegyzése valós személyt nem érinthet.
 *
 * A motor híreibe a link.ts ad tovább bejegyzéseket (évi keret: `fw`, `fy`), így ez a modul nem függ a motor többi részétől.
 */
import { art } from '../i18n/hungarian.ts';
import type { PartyId, World } from '../world/types.ts';
import { CAPS, type OfficeKey, type Pid, type UsEntry, type UsLevel, type UsLog, type UsState } from './types.ts';
import { badInAll, isStrict } from './guard.ts';
import { levelOf } from './office.ts';
import { realNameIn } from './realkeys.ts';
/** A fiktív világmodul szereplőinek és pártjainak (types.ts: `fic`) jelölése a modul felületén kívül megjelenő név után. */
export const FIC_MARK = ' (fiktív)';

/** Eseményfajták: felirat és alapsúly (0…1; a megőrzés és a hírküszöb alapja). Új fajtát ide kell felvenni. */
export const KINDS = {
  // szövetségi
  'elect.pres': { hu: 'Elnökválasztás', wt: 1 },
  'elect.ec': { hu: 'Elektori eljárás', wt: 0.9 },
  'elect.house': { hu: 'Képviselőházi választás', wt: 0.85 },
  'elect.senate': { hu: 'Szenátusi választás', wt: 0.85 },
  'elect.race': { hu: 'Választási verseny', wt: 0.45 },
  'elect.special': { hu: 'Időközi választás', wt: 0.5 },
  'elect.recount': { hu: 'Újraszámlálás és választási jogvita', wt: 0.6 },
  nom: { hu: 'Elnökjelölési küzdelem', wt: 0.6 },
  conv: { hu: 'Pártkonvenció', wt: 0.75 },
  inaug: { hu: 'Beiktatás', wt: 0.9 },
  succ: { hu: 'Alkotmányos utódlás', wt: 0.95 },
  cab: { hu: 'Kabinet és kinevezések', wt: 0.45 },
  'cong.org': { hu: 'A Kongresszus megalakulása', wt: 0.7 },
  law: { hu: 'Szövetségi törvény', wt: 0.6 },
  eo: { hu: 'Elnöki rendelet', wt: 0.5 },
  veto: { hu: 'Elnöki vétó', wt: 0.65 },
  block: { hu: 'Elakadt javaslat', wt: 0.4 },
  budget: { hu: 'Szövetségi költségvetés', wt: 0.55 },
  shutdown: { hu: 'Kormányzati leállás', wt: 0.8 },
  debt: { hu: 'Adósságplafon', wt: 0.75 },
  imp: { hu: 'Közjogi felelősségre vonás', wt: 0.9 },
  'court.seat': { hu: 'Legfelsőbb bírósági hely', wt: 0.7 },
  'court.dec': { hu: 'Legfelsőbb bírósági döntés', wt: 0.6 },
  fedst: { hu: 'Szövetségi–tagállami hatásköri vita', wt: 0.5 },
  amend: { hu: 'Alkotmánymódosítás', wt: 0.9 },
  admit: { hu: 'Tagállam felvétele', wt: 0.95 },
  reform: { hu: 'Intézményi reform', wt: 0.7 },
  crisis: { hu: 'Alkotmányos válság', wt: 1 },
  party: { hu: 'Pártok és áramlatok', wt: 0.6 },
  census: { hu: 'Népszámlálás és a mandátumok újraelosztása', wt: 0.8 },
  redist: { hu: 'Körzethatárok újrarajzolása', wt: 0.5 },
  person: { hu: 'Személyi változás', wt: 0.35 },
  mov: { hu: 'Reformmozgalom', wt: 0.55 },
  env: { hu: 'Országos politikai környezet', wt: 0.3 },
  doc: { hu: 'Dokumentált kezdeti változás', wt: 0.6 },
  // tagállami
  'st.gov': { hu: 'Kormányzóválasztás', wt: 0.6 },
  'st.leg': { hu: 'Tagállami törvényhozási választás', wt: 0.5 },
  'st.off': { hu: 'Tagállami tisztség', wt: 0.4 },
  'st.law': { hu: 'Tagállami törvény', wt: 0.4 },
  'st.veto': { hu: 'Kormányzói vétó', wt: 0.4 },
  'st.budget': { hu: 'Tagállami költségvetés', wt: 0.4 },
  'st.ballot': { hu: 'Tagállami népszavazás', wt: 0.5 },
  'st.court': { hu: 'Tagállami bíróság', wt: 0.45 },
  'st.rule': { hu: 'Tagállami választási és intézményi szabály', wt: 0.6 },
  'st.party': { hu: 'Tagállami pártszervezet', wt: 0.4 },
  'st.recall': { hu: 'Visszahívási eljárás', wt: 0.6 },
  'st.amend': { hu: 'Tagállami alkotmánymódosítás', wt: 0.5 },
  'st.eco': { hu: 'Tagállami gazdaság és népesség', wt: 0.3 },
  // helyi
  'lo.mayor': { hu: 'Polgármester-választás', wt: 0.45 },
  'lo.council': { hu: 'Városi tanács', wt: 0.3 },
  'lo.county': { hu: 'Megyei választás', wt: 0.3 },
  'lo.sheriff': { hu: 'Seriffválasztás', wt: 0.3 },
  'lo.da': { hu: 'Ügyészválasztás', wt: 0.3 },
  'lo.school': { hu: 'Iskolaszék', wt: 0.3 },
  'lo.ref': { hu: 'Helyi népszavazás', wt: 0.35 },
  'lo.budget': { hu: 'Önkormányzati költségvetés', wt: 0.3 },
  'lo.ord': { hu: 'Önkormányzati rendelet', wt: 0.3 },
  'lo.conf': { hu: 'Önkormányzat és tagállam vitája', wt: 0.35 },
  // a játékos pályája
  career: { hu: 'Pályafutás', wt: 0.5 },
  sandbox: { hu: 'Homokozó-beavatkozás', wt: 0.5 },
  suspend: { hu: 'A szövetségi alkotmányos rend megszakadása és helyreállása', wt: 1 },
} as const satisfies Record<string, { hu: string; wt: number }>;
export type LogKind = keyof typeof KINDS;



const CAP: Record<UsLevel, number> = { F: CAPS.logF, S: CAPS.logS, L: CAPS.logL };
/** A legfrissebb `FRESH` bejegyzés súlytól függetlenül megmarad; a ritkítás a korlát elérésekor `SLACK` hellyel vág a korlát alá, hogy ne minden bejegyzésnél fusson. */
const FRESH = 40, SLACK = 30, MAXLEN = 160;

export const isReal = (pid: Pid | null | undefined): boolean => !!pid && pid.charCodeAt(0) === 114; // 'r'
export interface LogIn { k: LogKind; lv: UsLevel; u?: string; t: string; why: string[]; fx?: string[]; a?: (Pid | null | undefined)[]; o?: OfficeKey[]; p?: (PartyId | null | undefined)[]; src?: UsEntry['src']; wt?: number; d?: number }

const cut = (s: string): string => (s.length > MAXLEN ? s.slice(0, MAXLEN - 1) + '…' : s);
function violation(us: UsState, msg: string): void { us.log.bad++; if (isStrict()) throw new Error('tartalmi szabály: ' + msg); }

/**
 * A bejegyzések rögzített (szám nélküli) okai. Valós személyt megnevező bejegyzésben egy ok vagy ezek egyike, vagy számszerű tény; más szöveg nem kerülhet be.
 */
export const WHY = {
  pend: 'a változás a kezdőnap előtt eldőlt (forrás: az adatcsomag dokumentált eredményei)',
  unk: 'az új ciklus a jogszabályból számolt napon kezdődött; a 2026-os választás eredményét az adatcsomag erre a tisztségre nem dokumentálja',
  succ: 'a tisztség megüresedett, a betöltése a hivatali sorrend alapján történt',
  act: 'megbízás a tisztség ideiglenes ellátására',
  app: 'kinevezés a hatályos szabályok alapján',
  el: 'a választás eredménye alapján',
  term: 'a megbízatás a törvényes időpontban véget ért',
  limit: 'a tisztséget a cikluskorlátnak megfelelő ideig töltötte be',
  lost: 'a választáson más jelölt kapta a tisztséget',
  primlost: 'a pártja jelölését más jelölt kapta',
  moved: 'másik tisztséget foglal el',
  out: 'a betöltő a kezdőnap előtt eldőlt változás alapján másik tisztségbe lép',
  admit: 'a küldötti hely a tagállammá válással megszűnt',
  none: 'az okot a modell számszerűen nem rögzítette',
} as const;
const FIXED: ReadonlySet<string> = new Set(Object.values(WHY));

/** A valós személy és a tisztség kapcsolatának ellenőrzője (a seats.ts köti be): a hiba leírása, vagy null, ha a bejegyzés a zárt eseménylistának megfelel. */
export type RealOfficeCheck = (w: World, ev: PersonEvent, pid: Pid, of: OfficeKey) => string | null;
let realOffice: RealOfficeCheck = () => 'a tisztségek ellenőrzője nincs bekötve';
export const setRealOffice = (f: RealOfficeCheck): void => { realOffice = f; };

const isCap = (c: number): boolean => (c >= 65 && c <= 90) || (c >= 192 && c <= 222 && c !== 215) || c === 336 || c === 368;
/** A `\s` osztály a 128 fölötti jelek közül. */
const isGap = (c: number): boolean => c === 160 || c === 8239 || c === 0x1680 || (c >= 0x2000 && c <= 0x200a) || c === 0x2028 || c === 0x2029 || c === 0x205f || c === 0x3000 || c === 0xfeff;
/** Lehet-e a 128 alatti jel egy név része (betű, aposztróf, kötőjel, pont); a többi jelen (szám, írásjel, kapocs) a realkeys.ts kifejezésének egyetlen találata sem nyúlhat át. */
const isPart = (c: number): boolean => (c >= 97 && c <= 122) || (c >= 65 && c <= 90) || c === 39 || c === 45 || c === 46;
/**
 * `realNameIn` (realkeys.ts) gyorsabban, azonos eredménnyel: egy találat egymást követő szavakból áll, és a másodiktól kezdve mindegyik szó nagybetűvel kezdődik. Ezért elég azokat a szakaszokat megnézni,
 * amelyekben egy nagybetűt tartalmazó szót legalább egy nagybetűvel kezdődő szó követ; a szakaszok (intézmények, helynevek) ismétlődnek, az eredményük a szöveg tiszta függvénye.
 */
function named(s: string): string | null {
  let at = 0, end = 0, more = false, cap = false, gap = false;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c === 32 || (c >= 9 && c <= 13) || (c > 127 && isGap(c))) { gap = true; continue; }
    if (c < 128 && !isPart(c)) { if (more) { const n = segment(s.slice(at, end)); if (n) return n; } at = i + 1; more = cap = gap = false; continue; }
    if (gap) { gap = false; const k = isCap(c); if (k && cap) more = true; else { if (more) { const n = segment(s.slice(at, end)); if (n) return n; } at = i; more = false; cap = k; } }
    else if (!cap && isCap(c)) cap = true;
    end = i + 1;
  }
  return more ? segment(s.slice(at, end)) : null;
}
/** Egy nagybetűs szakasz vizsgálatának eredménye (csak az adatcsomag névlistájától függ; korlátos, telítődéskor ürül). */
const SEG = new Map<string, string | null>();
function segment(x: string): string | null { let r = SEG.get(x); if (r === undefined) { r = realNameIn(x); if (SEG.size >= 4096) SEG.clear(); SEG.set(x, r); } return r; }
const firstNamed = (a: readonly string[]): string | null => { for (const s of a) { const n = named(s); if (n) return n; } return null; };
/** A nem üres szövegek, legfeljebb `max`, a megengedett hosszra vágva. */
const texts = (a: readonly string[] | undefined, max: number): string[] => { const o: string[] = []; if (a) for (const s of a) { if (o.length >= max) break; if (s) o.push(cut(art(s))); } return o; };
/** Az első olyan szöveg, amely sem számot nem tartalmaz, sem a rögzített okok egyike. */
function unfixed(a: readonly string[]): string | undefined {
  for (const s of a) { if (FIXED.has(s)) continue; let i = 0; for (; i < s.length; i++) { const c = s.charCodeAt(i); if (c >= 48 && c <= 57) break; } if (i === s.length) return s; }
  return undefined;
}
function push(w: World, x: LogIn, helper: boolean): UsEntry | null {
  const us = w.us; if (!us) return null;
  const L = us.log, kd = KINDS[x.k];
  let a: Pid[] = [], t = art(x.t), why = texts(x.why, CAPS.why), fx = texts(x.fx, CAPS.fx); if (x.a) for (const s of x.a) if (s) a.push(s);
  let real = false; for (let i = 0; i < a.length; i++) if (isReal(a[i])) { real = true; break; }
  if (real && !helper) {
    // szabad szövegű bejegyzés nem nevezhet meg valós személyt: a személy kimarad, a helyőrző semleges megnevezést kap
    violation(us, `valós személy szabad szövegű bejegyzésben (${x.k}): ${t}`);
    a.forEach((pid, i) => { if (isReal(pid)) t = t.split(`{p${i}}`).join('a tisztségviselő'); });
    a = a.map((pid) => (isReal(pid) ? '' : pid));
  }
  // személynév a tárolt szövegben csak helyőrzővel állhat
  const nm = named(t) ?? firstNamed(why) ?? firstNamed(fx);
  if (nm) { violation(us, `valós név a bejegyzés szövegében (${x.k}): ${nm}`); if (realNameIn(t)) return null; why = why.filter((s) => !realNameIn(s)); if (!why.length) why = [WHY.none]; fx = fx.filter((s) => !realNameIn(s)); }
  if (real && helper) {
    const bad = badInAll(why) ?? badInAll(fx) ?? unfixed(why) ?? unfixed(fx);
    if (bad) { violation(us, `nem semleges ok valós személyt érintő bejegyzésben (${x.k}): ${bad}`); why = [WHY.none]; fx = []; }
  }
  if (!why.length && (x.src ?? 'sim') === 'sim') { if (isStrict()) throw new Error(`ok nélküli naplóbejegyzés (${x.k}): ${t}`); why = ['az okot a modell nem rögzítette']; }
  const e: UsEntry = { d: x.d ?? w.day, k: x.k, lv: x.lv, t: cut(t), why, src: x.src ?? 'sim', wt: Math.max(0, Math.min(1, Math.round((x.wt ?? kd.wt) * 100) / 100)) };
  if (x.u !== undefined) e.u = x.u;
  if (fx.length) e.fx = fx;
  if (a.length) e.a = a;
  if (x.o && x.o.length) e.o = x.o;
  if (x.p) { const p: PartyId[] = []; for (const s of x.p) if (s && !p.includes(s)) p.push(s); if (p.length) e.p = p; }
  L.e.push(e); L.s[x.k] = (L.s[x.k] ?? 0) + 1;
  prune(L, x.lv);
  return e;
}

/**
 * Szabad szövegű bejegyzés (testületek, pártok, intézmények, kitalált személyek eseményei). A `t`, `why`, `fx` szövegekben személy és tisztség csak helyőrzővel állhat.
 * A `why` minden eleme a szimuláció állapotából vett, lehetőleg számmal alátámasztott ok (legfeljebb CAPS.why darab, egyenként legfeljebb 160 karakter).
 */
export const usLog = (w: World, x: LogIn): UsEntry | null => push(w, x, false);

/** A zárt eseménylista sablonjai (valós és kitalált személyre egyaránt használhatók). */
const TEMPLATES = {
  /** hivatalba lépés választás vagy kinevezés után */
  seat: '{p0} hivatalba lépett: {o0}.',
  /** a kezdőnap előtt eldőlt változás hatályba lépése (dokumentált választási eredményből vagy bejelentésből következő vetítés) */
  pend: '{p0} hivatalba lépett: {o0} (a kezdőnap előtt eldőlt változás).',
  /** indulás a választáson (valós személy csak a betöltött tisztségéért) */
  cand: '{p0} indul a választáson: {o0}.',
  won: '{p0} megnyerte a választást: {o0}.',
  lost: '{p0} alulmaradt a választáson: {o0}.',
  primwon: '{p0} megszerezte pártja jelölését: {o0}.',
  primlost: '{p0} nem szerezte meg pártja jelölését: {o0}.',
  term: '{p0} megbízatása lejárt: {o0}.',
  limit: '{p0} a cikluskorlát miatt nem indulhat újra: {o0}.',
  exit: '{p0} távozott hivatalából: {o0}.',
  succ: '{p0} az utódlási rend alapján hivatalba lépett: {o0}.',
} as const;
export type PersonEvent = keyof typeof TEMPLATES;
/** Azok az eseményfajták, amelyekben valós személy megnevezhető (a rögzített sablonokkal). Felelősségre vonás, visszahívás, válság, botrány, pártszakadás soha. */
const REAL_KINDS: ReadonlySet<LogKind> = new Set<LogKind>(['person', 'doc', 'elect.pres', 'elect.house', 'elect.senate', 'elect.race', 'elect.special', 'inaug', 'succ', 'cab', 'court.seat', 'cong.org',
  'st.gov', 'st.leg', 'st.off', 'lo.mayor', 'lo.council', 'lo.county', 'lo.sheriff', 'lo.da', 'lo.school']);
const PE_KIND: Record<PersonEvent, LogKind> = { seat: 'person', pend: 'doc', cand: 'elect.race', won: 'elect.race', lost: 'elect.race', primwon: 'elect.race', primlost: 'elect.race', term: 'person', limit: 'person', exit: 'person', succ: 'succ' };

/**
 * Személyi esemény rögzített sablonnal – valós személyt megnevező bejegyzés csak így készülhet. `why`: számszerű okok (pl. „a körzet alapértéke +12,3 pont”, „részvétel 54,1%”);
 * valós személynél a guard.ts tiltott töveit nem tartalmazhatják, és minden ok vagy számszerű, vagy a rögzített szövegek (`WHY`) egyike. Valós személy csak a most betöltött, az éppen
 * elhagyott, illetve a rá váró tisztséghez köthető (seats.ts: `setRealOffice`). A szint a tisztségből következik, ha nincs megadva.
 */
export function personEvent(w: World, ev: PersonEvent, pid: Pid, of: OfficeKey, o: { why?: string[]; fx?: string[]; lv?: UsLevel; u?: string; k?: LogKind; p?: PartyId[]; wt?: number; d?: number } = {}): UsEntry | null {
  const lv = o.lv ?? levelOf(of);
  const k = o.k ?? PE_KIND[ev];
  if (isReal(pid) && !REAL_KINDS.has(k)) { const us = w.us; if (us) violation(us, `valós személy nem nevezhető meg ilyen eseményben: ${k}`); return null; }
  if (isReal(pid)) { const us = w.us, bad = us ? realOffice(w, ev, pid, of) : null; if (us && bad) { violation(us, `valós személy nem köthető ehhez a tisztséghez (${ev}, ${of}): ${bad}`); return null; } }
  const why = o.why && o.why.length ? o.why : ev === 'pend' ? [WHY.pend] : ev === 'term' ? [WHY.term] : [];
  return push(w, { k, lv, u: o.u, t: TEMPLATES[ev], why, fx: o.fx, a: [pid], o: [of], p: o.p, src: ev === 'pend' ? 'pend' : 'sim', wt: o.wt, d: o.d }, true);
}

/** Számláló növelése a mérésekhez (pl. `flip.house`, `primary.lost.inc`). */
export function count(w: World, key: string, n = 1): void { const us = w.us; if (us) us.log.s[key] = (us.log.s[key] ?? 0) + n; }
export const counted = (us: UsState, key: string): number => us.log.s[key] ?? 0;

function prune(L: UsLog, lv: UsLevel): void {
  // a szintenkénti darabszám a napló tárgyához kötött számláló (az előző híváshoz képest pontosan egy bejegyzéssel hosszabb naplónál érvényes)
  let c = COUNT.get(L); if (c && c.len + 1 === L.e.length) c.n[lv]++; else { c = { len: 0, n: { F: 0, S: 0, L: 0 } }; for (const e of L.e) c.n[e.lv]++; COUNT.set(L, c); } c.len = L.e.length;
  const n = c.n[lv]; if (n <= CAP[lv]) return;
  // a szint bejegyzései időrendben; a legfrissebbek védettek, a többiből a legkisebb súlyúak (azon belül a legrégebbiek) hullanak ki, egy kötegben a korlát alá `SLACK` hellyel, így a napló soha nem lépi túl a korlátot
  // (a kiesők a jelöltek közül a (súly, nap, sorszám) szerinti első `k`: rendezett rövid lista egyetlen bejárással, a teljes rendezés helyett)
  const E = L.e, k = n - CAP[lv] + SLACK, out: number[] = []; let left = n - FRESH;
  for (let i = 0; i < E.length && left > 0; i++) {
    const e = E[i]; if (e.lv !== lv) continue; left--; let j = out.length;
    while (j > 0) { const q = E[out[j - 1]]; if (q.wt < e.wt || (q.wt === e.wt && q.d <= e.d)) break; j--; }
    if (j >= k) continue; out.splice(j, 0, i); if (out.length > k) out.pop();
  }
  if (!out.length) return; out.sort((i, j) => i - j);
  const keep: UsEntry[] = []; let j = 0; for (let i = 0; i < E.length; i++) if (j < out.length && out[j] === i) j++; else keep.push(E[i]);
  L.e = keep; c.n[lv] -= out.length; c.len = keep.length;
}
const COUNT = new WeakMap<UsLog, { len: number; n: Record<UsLevel, number> }>();

/** A napló szűrt nézete (a legfrissebb elöl). */
export function entries(us: UsState, o: { lv?: UsLevel; k?: string; u?: string; a?: Pid; p?: PartyId; from?: number; n?: number } = {}): UsEntry[] {
  const out: UsEntry[] = [];
  for (let i = us.log.e.length - 1; i >= 0 && out.length < (o.n ?? 200); i--) {
    const e = us.log.e[i];
    if (o.lv && e.lv !== o.lv) continue; if (o.k && e.k !== o.k && !e.k.startsWith(o.k + '.')) continue;
    if (o.u !== undefined && e.u !== o.u) continue; if (o.from !== undefined && e.d < o.from) continue;
    if (o.a && !(e.a ?? []).includes(o.a)) continue; if (o.p && !(e.p ?? []).includes(o.p)) continue;
    out.push(e);
  }
  return out;
}

/** Egy tárolt szöveg megjelenítése: a helyőrzők helyére a nevek és a tisztségek megnevezése kerül (a két függvényt a hívó adja: people.ts nameOf, view.ts titleOf). */
export function render(text: string, e: Pick<UsEntry, 'a' | 'o'>, nameOf: (pid: Pid) => string, titleOf: (of: OfficeKey) => string): string {
  return art(text.replace(/\{([po])(\d+)\}/g, (_m, k: string, i: string) => { const n = Number(i); return k === 'p' ? (e.a?.[n] ? nameOf(e.a[n]) : 'a tisztségviselő') : e.o?.[n] ? titleOf(e.o[n]) : 'a tisztség'; }));
}
/** A bejegyzés forrásjelölése a felületen. */
export const SRC_HU: Record<UsEntry['src'], string> = { doc: 'dokumentált kezdőállapot', pend: 'a kezdőnap előtt eldőlt változás (dokumentált eredményből következő vetítés)', sim: 'szimulált esemény', user: 'a játékos beavatkozása' };

// ---------------------------------------------------------------- szövegsegédek az okokhoz (egységes magyar formák)
/** Százalék egy tizedessel a magyar helyesírás szerint: 0,523 → „52,3%”. */
export const pct = (x: number, d = 1): string => (x * 100).toFixed(d).replace('.', ',') + '%';
/** Százalékpont előjellel: 0,031 → „+3,1 százalékpont”. */
export const pp = (x: number, d = 1): string => (x >= 0 ? '+' : '−') + Math.abs(x * 100).toFixed(d).replace('.', ',') + ' százalékpont';
/** Szám magyar tizedesvesszővel. */
export const num = (x: number, d = 1): string => { const s = x.toFixed(d).replace('.', ','); return s.charCodeAt(0) === 45 ? '−' + s.slice(1) : s; };
/** Egész szám ezres tagolással (nem törő szóközzel). */
export const int = (x: number): string => String(Math.round(x)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
