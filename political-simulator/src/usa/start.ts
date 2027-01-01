/**
 * A dokumentált kezdőállapot felépítése az adatcsomagból a világ kezdőnapjára: tisztségek és betöltőik, a kezdőnap előtt eldőlt, még hatályba nem lépett változások,
 * a kamarák összetétele, az adatcsomag ujjlenyomata.
 *
 * Szabályok:
 *  - csak a kezdőnapig dokumentált tények kerülnek az állapotba (`docAt`); ami a kezdőnap után lép hatályba (pl. a megválasztott Kongresszus január 3-i megalakulása, kormányzói
 *    beiktatások, a megválasztott törvényhozások megalakulása), az a megválasztottak listájára kerül `pend` forrással, és a szimuláció rendes hivatalba lépési útján valósul meg;
 *  - ahol nincs névvel dokumentált betöltő (a választás előtti névsorú kamarák, seriffek, ügyészek, testületek), ott nincs megnevezett személy: csak a dokumentált pártösszetétel,
 *    illetve jelölt modellbecslés áll; a nem dokumentált érték soha nem jelenik meg tényként;
 *  - a polgármesterek névvel csak megbízható forrásjelöléssel (h, vagy m ellentmondás nélkül) szerepelnek;
 *  - a kezdőnapi állapot minden eleme `doc` jelölést kap, amelyet az első szimulált változás töröl.
 * A támogatott kezdőnapok köre az adatcsomag lefedettségéből következik (`supported`).
 *
 * Részletszabályok:
 *  - a kezdőnapra (január 1.) eső hivatalba lépések is a megválasztottak listáján várnak: a csomag állapotnapja 2026-12-30, ezért ezek is vetítések, és az első napi lépés hajtja végre őket;
 *  - az újraválasztott tisztségviselőről nem készül esemény: a megbízatása vége és a megnyert ciklusok száma már a kezdőnapon az új ciklust is tartalmazza;
 *  - ahol a tisztségre 2026 novemberében választást tartottak, de a csomag nem nevezi meg a győztest, a betöltő az új ciklus kezdőnapjától „nincs dokumentált adat” – sem az nem
 *    állítható, hogy a korábbi betöltő maradt, sem az, hogy távozott, ezért erről személyi bejegyzés nem készül;
 *  - ahol az államtitkári teendőket a dokumentált adat szerint a kormányzóhelyettes látja el (ugyanaz a személy), külön államtitkári hely nem jön létre;
 *  - a kis, egész tagállamra szóló tisztségek (kincstárnok, számvevő) dokumentált betöltői névvel szerepelnek (seats.ts névtára); pártot az adatcsomag nem ad hozzájuk, ezért a hely pártja `?`;
 *  - a betöltés útja csak ott áll, ahol a forrás közli (kinevezés), vagy ahol a megbízatás kezdete egy rendes választás utáni ciklus kezdőnapja; máshol nincs megadva („nincs adat”).
 *
 *  - egy valós személy egy tisztségben szerepel: ha a dokumentált adat két követett tisztséget is ad neki (pl. a szenátus elnökeként kormányzóhelyettesi teendőket ellátó tagállami
 *    szenátor), a magasabb tisztség viseli a nevét, a kamarai helyen a dokumentált párt áll név nélkül.
 *
 * Írt mezők: `us.pk`; minden más a megfelelő modul függvényein keresztül (seats.ts). Kivétel a szerkezet létrehozása az `init` lépésben: az üres helyek (szenátusi, küldötti, kormánytagi,
 * bírói, tagállami, városi) sorait és a kamarák következő választásának napját ez a modul teszi le; betöltőt a seats.ts ültet beléjük.
 * Események: `init`, `due:pend`, `seated` (`B:leg:<ÁL>`: a dokumentált új vezető bejegyzése az új törvényhozás megalakulásakor).
 */
import type { PartyId, World } from '../world/types.ts';
import { iso, ymd } from '../core/calendar.ts';
import type { OfficeKey, Pid, UsCity, UsState } from './types.ts';
import { UNKNOWN, VACANT } from './types.ts';
import * as D from './data.ts';
import { ABSENT, EMPTY, FIN0, IND, NODATA, NONPART, chOf } from './cols.ts';
import { type Basis, encYear, partyByCode, r4, recall, usOf } from './util.ts';
import { DC, OF, USPS, stOf } from './office.ts';
import { on } from './hooks.ts';
import { WHY } from './log.ts';
import { schedule } from './calendar.ts';
import { checker } from './check.ts';
import { congressStart, electionDay, nextRegular, officeKind, termStart } from './rules.ts';
import { LEAD_ROLE as LEAD, bodySeats, chamber, elect, electChamber, exists, holder, officeOf, putCol, rebuildHouse, seat, setControl, setLead, setSpecial, vacate } from './seats.ts';

// ---------------------------------------------------------------- az adatcsomag ujjlenyomata
/** Az állapot által sorszámmal hivatkozott táblák azonosítói a `UsState.pk.n` sorrendjében. */
function idTables(): string[][] {
  const seats = (k: 'U' | 'L'): string[] => {
    const out: string[] = [];
    for (const c of D.stateChambers()) {
      if (c.kind !== k) continue;
      const s = D.legSeats(c.row);
      // a körzet, a rendkívüli körzet és a körzeten belüli hely azonosítja a helyet; névsor nélküli kamaránál a sorszám
      for (let i = 0; i < c.seats; i++) out.push(`${USPS[c.st]}${k}:${s[i] ? `${s[i].district}/${s[i].extra}/${s[i].seatNo}` : i}`);
    }
    return out;
  };
  const people: string[] = new Array(D.realCount()); for (let i = 0; i < people.length; i++) people[i] = D.realKey(i);
  const places: string[] = new Array(D.placeCount()); for (let i = 0; i < places.length; i++) places[i] = D.placeGeoid(i);
  const f = D.faceCols(), faces: string[] = new Array(f.n);
  for (let i = 0; i < f.n; i++) faces[i] = `${f.cty[i]}.${f.cd[i]}.${f.cd119[i]}.${f.su[i]}.${f.sl[i]}.${f.pop20[i]}`;
  const cd = D.unitGeoids('cd'), names = D.schoolNames(), sst = D.schoolCol('st');
  return [people, D.unitGeoids('cty'), places, names.map((n, i) => sst[i] + ':' + n), faces, cd, seats('U'), seats('L')];
}
let tables: string[][] | null = null;
const digests = new Map<string, string>();
/** 32 bites FNV-1a, két külön kezdőértékkel (összesen 64 bit). */
function fnv(h: number, s: string): number { for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return Math.imul(h ^ 31, 16777619); }
const PACK_V = 1;
/** Az adatcsomag azonosítóoszlopainak ujjlenyomata a megadott táblahosszakra (a mentés `pk` mezőjével való összevetéshez; a link.ts hívja betöltéskor). */
export function packDigest(n?: readonly number[]): { v: number; n: number[]; dig: string } {
  const t = (tables ??= idTables()), len = t.map((a, i) => (n && n[i] !== undefined ? Math.max(0, Math.min(a.length, n[i])) : a.length)), key = len.join();
  let dig = digests.get(key);
  if (dig === undefined) {
    let a = 0x811c9dc5 | 0, b = 0x1b873593 | 0;
    t.forEach((ids, i) => { for (let j = 0; j < len[i]; j++) { a = fnv(a, ids[j]); b = fnv(b, ids[j]); } a = fnv(a, '#' + i); b = fnv(b, '#' + i); });
    const hex = (x: number): string => (x >>> 0).toString(16).padStart(8, '0');
    dig = hex(a) + hex(b); digests.set(key, dig);
  }
  return { v: PACK_V, n: len, dig };
}

// ---------------------------------------------------------------- támogatott kezdőnapok
/** Támogatott-e a kezdőnap (van-e hozzá elegendő dokumentált adat az adatcsomagban). */
export function supported(day: number): boolean { return day === D.START_DAY; }
/** A támogatott kezdőnapok és rétegenkénti lefedettségük (`doc`, `est`, `none`) a kezdőképernyő és az „Adatok” lap számára. */
export interface StartInfo { day: number; label: string; layers: Record<string, Exclude<Basis, 'sim'> | 'none'>; note: string }
export function startDays(): StartInfo[] {
  return [{
    day: D.START_DAY, label: '2027. január 1.',
    layers: {
      'elnök, alelnök, kabinet, Legfelsőbb Bíróság': 'doc', 'Kongresszus (119. és a megválasztott 120.)': 'doc', 'kormányzók': 'doc',
      'kormányzóhelyettesek, főügyészek, államtitkárok': 'doc', 'kincstárnokok, számvevők neve (ahol a csomag közli)': 'doc', 'kincstárnokok, számvevők pártja': 'none',
      'tagállami törvényhozások pártösszetétele': 'doc', 'tagállami törvényhozási helyek pártja a megnevezetlen tagú kamarákban': 'est',
      'nagyvárosok polgármesterei': 'doc', 'városi tanácsok, megyei testületek, seriffek, ügyészek': 'none', 'iskolaszékek': 'none',
      'elnökválasztási eredmények megyénként': 'doc', 'körzetek politikai alapértéke': 'est',
      // intézmények (az egységenkénti eredetet a modulok saját függvényei adják: congress.polSrc, budSrc, federalism.pwSrc, states.polBasis, courtBasis, budBasis, local.colBasis, cityBasis)
      'kongresszusi vezetők és bizottságok (119. Kongresszus)': 'doc', 'szövetségi szakpolitikai állás': 'asm', 'szövetségi költségvetés aránya a GDP-hez': 'est', 'a szövetségi finanszírozás határideje és az adósságplafon': 'doc',
      'szövetségi–tagállami hatásköri egyensúly': 'asm', 'tagállami szakpolitikai állás': 'est', 'tagállami legfelsőbb bíróságok összetétele, ahol a csomag közli': 'doc', 'tagállami legfelsőbb bíróságok összetétele másutt': 'est',
      'tagállami bevétel, kiadás és adószerkezet (2024)': 'doc', 'a területek költségvetése': 'est', 'tagállami tartalékok': 'asm', 'tagállami gazdaság, jövedelem és vándorlás': 'est',
      'nagyvárosi egyenleg és adósság, ahol a csomag közli (2022)': 'doc', 'nagyvárosi egyenleg és adósság másutt': 'asm', 'nagyvárosi és megyei rendeleti irány': 'est', 'megyék, kisebb városok és iskolakörzetek költségvetési helyzete': 'est', 'iskolakörzeti feszültség': 'asm',
      'népesség (legutóbbi hivatalos becslés)': 'doc', 'reformnyomás és az intézmények állapotmutatói': 'asm',
    },
    note: 'Az adatcsomag állapotnapja 2026. december 30. Az ezután hatályba lépő, de már eldőlt változások (az új Kongresszus, a beiktatások, az új törvényhozások) a dokumentált eredményekből következő vetítésként, a maguk napján következnek be. A 2026-os eredmények és a tagállami, helyi tisztségviselők forrása többnyire harmadlagos.',
  }];
}

// ---------------------------------------------------------------- segédek
/** A 2026-os általános választás és a kezdőnapon hivatalban lévő, illetve a következő Kongresszus. */
const SPECIAL = { I: '', NP: '~' } as const;
/** Az adatcsomag pártkódja → pártazonosító (`''` független, `~` pártonkívüli tisztség, `?` nem dokumentált vagy a modellben nem szereplő párt). */
const pid = (gi: number): Pid => 'r' + D.realKey(gi);
const partyId = (us: UsState, code: string): PartyId | '' => (code === '' ? UNKNOWN : partyByCode(us, code, SPECIAL));
const partyCh = (us: UsState, id: PartyId | ''): string => (id === UNKNOWN ? NODATA : id === NONPART ? NONPART : id === '' ? IND : chOf(us, id));
/** Az adatcsomag tisztségbetűje → a motor tisztségfajtája. */
const KIND = { L: 'LG', A: 'AG', S: 'SS', T: 'TR', U: 'AU' } as const;
type StKind = 'G' | 'LG' | 'AG' | 'SS' | 'TR' | 'AU' | 'SP';
/** A képviselőházi hely motorkulcsa (az adatcsomag az egyetlen körzetet 0-val, a motor 1-gyel jelöli). */
const houseKey = (s: { st: number; n: number }): OfficeKey => OF.house(s.st, s.n || 1);
const yearDoc = (day: number): number => (day > 0 ? ymd(day).y : 0);
const ELECTED = new Set(['e', 't', 'p', 'n']);

/** Tisztség, amelyet a dokumentált adat szerint a kormányzóhelyettes lát el (ugyanaz a személy mindkét sorban): külön hely nem jön létre. */
function byDeputy(st: number): boolean {
  const o = D.officerRows(), l = o.find((x) => x.st === st && x.kind === 'L'), s = o.find((x) => x.st === st && x.kind === 'S');
  return !!l && !!s && l.gi >= 0 && l.gi === s.gi;
}

/**
 * Kamarai helyek pártja a dokumentált összesítésből, megnevezett tagok nélkül: a körzetek a 2024-es becsült pártállás szerint rendezve; a legkedvezőbb körzetek a két nagy párté, amíg a dokumentált
 * létszámuk el nem fogy, a maradék (kis pártok, függetlenek, betöltetlen helyek) a kettő közötti, legkisebb különbségű körzetekbe kerül. Modellbecslés: egy adott hely pártjáról semmit sem állít.
 * `lean`: helyenként a demokrata–republikánus logit (nem ismert: NaN → 0); `by`: pártkódonként a helyek; `vac`: betöltetlen helyek. Visszaadja a pártkódokat helyenként ('' = betöltetlen).
 */
export function rakeSeats(lean: readonly number[], by: Readonly<Record<string, number>>, vac: number): string[] {
  const n = lean.length, L = lean.map((x) => (x === x ? x : 0)), idx = L.map((_, i) => i).sort((a, b) => L[b] - L[a] || a - b);
  const rest: string[] = []; for (const k of Object.keys(by).sort()) if (k !== 'D' && k !== 'R' && k !== 'I') for (let i = 0; i < by[k]; i++) rest.push(k);
  for (let i = 0; i < (by.I ?? 0); i++) rest.push('I'); for (let i = 0; i < vac; i++) rest.push('');
  const d = by.D ?? 0, r = by.R ?? 0; if (d + r + rest.length !== n) throw new Error(`a kamara dokumentált összetétele (${d + r + rest.length}) nem egyezik a helyek számával (${n})`);
  const seq: string[] = [...new Array<string>(d).fill('D'), ...rest, ...new Array<string>(r).fill('R')], out = new Array<string>(n);
  idx.forEach((seatNo, i) => { out[seatNo] = seq[i]; });
  return out;
}

const Y0 = encYear(0);
interface Cols { p: string; y: string; o: string; c: string; r: string; h: Record<number, Pid> }
/** Megnevezett tagok nélküli oszlopok. */
const unnamed = (p: string): Cols => ({ p, y: Y0.repeat(p.length), o: '?'.repeat(p.length), c: '.'.repeat(p.length), r: '?'.repeat(p.length), h: {} });
/** A kamara helyeinek pártállása (logit, 2024-es becslés); a körzetsorrenden kívüli helyeké a tagállamé. */
function seatLeans(row: number, kind: 'U' | 'L', st: number, n: number): number[] {
  const l = D.leanLogit(kind === 'U' ? 'su' : 'sl', 2024), all = D.leanLogit('st', 2024)[st], s = D.legSeats(row), out: number[] = [];
  for (let i = 0; i < n; i++) out.push(s[i] && s[i].district >= 0 ? l[s[i].district] : all);
  return out;
}
/** Egy kamara oszlopai: a névsorból (`names`), a leköszönő összesítésből (`old`) vagy a 2027-re megválasztott összesítésből (`new`). */
function chamberCols(us: UsState, row: number, from: 'names' | 'old' | 'new'): Cols {
  // az oszlopok csak az adatcsomagtól és a pártok betűjelétől függenek: világok között megőrizhetők
  const sig = us.par.map((p) => p.ch + (p.code ?? '')).join(), k = `${row}/${from}/${sig}`; let c = colMemo.get(k); if (!c) colMemo.set(k, (c = buildCols(us, row, from)));
  return { ...c, h: { ...c.h } };
}
const colMemo = new Map<string, Cols>();
function buildCols(us: UsState, row: number, from: 'names' | 'old' | 'new'): Cols {
  const c = D.stateChambers()[row], info = D.chamberInfo()[row], n = c.seats;
  if (info.nonpartisan) return unnamed(NONPART.repeat(n));
  // pártos kamarában a pártmegjelölés nélküli tag független, nem „pártonkívüli tisztség”
  const code = (p: string): string => (p === '' ? EMPTY : partyCh(us, partyId(us, p === 'NP' ? 'I' : p)));
  if (from === 'names') {
    const out = unnamed(''), s = D.legSeats(row);
    for (let i = 0; i < n; i++) { const named = s[i].gi >= 0; out.p += named ? code(s[i].party) : EMPTY; out.r += named ? '1' : '?'; if (named) out.h[i] = pid(s[i].gi); }
    out.y = Y0.repeat(n); out.o = '?'.repeat(n); out.c = '.'.repeat(n);
    return out;
  }
  if (!c.hasRoster) return unnamed(NODATA.repeat(n));
  let by: Record<string, number> = {}, vac = c.vacant;
  if (from === 'old') c.seated.forEach((k, i) => { if (k) by[D.stateParties()[i]] = k; });
  else { const t = info.totals2027; if (!t) return unnamed(NODATA.repeat(n)); by = t.by; vac = t.vacant; }
  return unnamed(rakeSeats(seatLeans(row, c.kind, c.st, n), by, vac).map(code).join(''));
}

/** Az egység 2027-es ciklusának kezdőnapja a választott tisztségeknél: a kormányzó dokumentált beiktatási napja, ennek hiányában a szabályból számolt nap. */
function newTermDay(w: World, st: number, of: OfficeKey): number { return D.governorRows()[st].next?.day ?? termStart(w, of, electionDay(2026)); }
/**
 * A 2026 novemberében választott tisztség-e, amelynek új ciklusa a kezdőnapon még nem kezdődött el. A választási rend a szabályokból, a kiválasztás módja az adatcsomagból való
 * (a két forrás a kormányzóhelyetteseknél és a főügyészeknél a dokumentált lejárati évvel is egyezik; a csomag szerint választott, a szabálytáblában kinevezettként szereplő
 * főügyésznél – Észak-Mariana-szigetek – a dokumentált lejárati év dönt).
 */
function upIn2026(w: World, o: ReturnType<typeof D.officerRows>[number], of: OfficeKey): boolean {
  const e = electionDay(2026); if (!ELECTED.has(o.selection) || o.start >= e) return false;
  const up = officeKind(w, of) === 'el' ? nextRegular(w, of, e - 1) === e : o.kind === 'A' && o.selection === 'e' && o.termEndYear === 2026;
  return up && newTermDay(w, o.st, of) > D.HOLDERS_DAY;
}
/** Az egység azon névvel követett tisztségei, amelyekre 2026-ban választottak, de a győztest az adatcsomag nem nevezi meg. */
function undocumented(w: World, st: number): OfficeKey[] {
  const named = new Set(D.pendingTransitions(usOf(w).d0).filter((r) => r.st === st && r.act === 'in').map((r) => r.key)), out: OfficeKey[] = [];
  for (const o of D.officerRows()) {
    if (o.st !== st || o.gi < 0 || named.has(`${o.kind}O:${USPS[st]}`)) continue;
    if (o.kind === 'S' && byDeputy(st)) continue;
    const of = OF.st(KIND[o.kind], st); if (upIn2026(w, o, of)) out.push(of);
  }
  return out;
}

// ---------------------------------------------------------------- kezdőállapot
const seatDoc = (w: World, of: OfficeKey, h: Pid, p: PartyId | '', by: 'el' | 'app' | 'succ' | undefined, since: number, o: { until?: number; m?: number; act?: 1; n?: number } = {}): void => {
  seat(w, of, h, p, { ...(by ? { by } : {}), src: 'doc', since, quiet: 1, ...(o.until ? { until: o.until } : {}), ...(o.m !== undefined ? { m: r4(o.m) } : {}), ...(o.act ? { act: 1 as const } : {}), ...(o.n ? { n: o.n } : {}) });
};

/** A 2026-os képviselőházi választás különbsége a nyertes javára, ahol mindkét nagy párt indult (egypárti versenynél nincs értelmezhető adat). */
function houseMargin(i: number): number | undefined {
  const r = D.leanHouse2026()[i]; if (!r || !r.contested) return undefined;
  const m = r.winner === 'D' ? r.dShare - r.rShare : r.rShare - r.dShare; return m > 0 ? r4(m) : undefined;
}

function initFederal(w: World, us: UsState): void {
  const d0 = us.d0, f = us.fed, day120 = congressStart(w, 2027);
  // elnök és alelnök
  for (const t of D.fedExecTerms()) {
    if (t.start > d0 || t.end <= d0) continue;
    seatDoc(w, t.office, 'r' + D.fedPersonKey(t.row), partyId(us, t.party), t.how, t.start, { until: t.end });
  }
  // kormánytagok az utódlási sorrendben, majd a kabinetrangú tisztségek
  f.cab = D.cabinetSeats().map((c) => ({ k: c.post.code, h: VACANT, since: d0, stt: 'vac' as const }));
  D.cabinetSeats().forEach((c, i) => { if (c.gi < 0) return; seatDoc(w, OF.cab(c.post.code), pid(c.gi), UNKNOWN, 'app', c.tookOffice ?? c.confirmed ?? d0); f.cab[i].stt = c.stt; });
  // a Legfelsőbb Bíróság: 0 a főbíró helye, a többi a hivatalba lépés sorrendjében
  const J = [...D.justiceSeats()].sort((a, b) => Number(b.chief) - Number(a.chief) || a.oath - b.oath);
  f.sc.j = J.map((j) => ({ h: VACANT, by: partyId(us, j.byParty), since: j.oath, ...(j.chief ? { cj: 1 as const } : {}) }));
  J.forEach((j, i) => { seatDoc(w, OF.just(i), pid(j.gi), partyId(us, j.byParty), 'app', j.oath); });
  // Képviselőház: a 119. Kongresszus helyei
  rebuildHouse(w, us.geo.cd.n);
  const H9 = D.houseSeats(119), H0 = D.houseSeats(120), vac = new Map(D.fedVacancies().map((v) => [v.key, v])), at = new Map(f.hou.map((s, i) => [OF.house(s.st, s.d), i]));
  H9.forEach((s, i) => {
    const of = houseKey(s), k = at.get(of); if (k === undefined) throw new Error('hiányzó képviselőházi hely: ' + of);
    if (s.gi < 0) {
      // betöltetlen hely: az utolsó betöltő pártja és a megüresedés napja dokumentált
      const v = vac.get(s.key), x = f.hou[k]; x.h = VACANT; x.p = v ? partyId(us, D.fedTerms(v.prevRow).at(-1)?.party ?? '') : UNKNOWN; if (v) { x.vac = v.vacated; x.since = v.vacated; } return;
    }
    const again = H0[i].gi === s.gi;
    seatDoc(w, of, pid(s.gi), partyId(us, s.party), 'el', s.since ?? d0, { n: s.termCount + (again ? 1 : 0), ...(again ? { m: houseMargin(i) } : {}) });
  });
  // küldöttek
  const D9 = D.delegateSeats(119), D0 = D.delegateSeats(120);
  f.del = D9.map((s) => ({ h: VACANT, p: UNKNOWN, since: d0, st: s.st, d: 1 }));
  D9.forEach((s, i) => {
    if (s.gi < 0) return;
    seatDoc(w, OF.del(s.st), pid(s.gi), partyId(us, s.party), 'el', s.since ?? d0, { n: s.termCount + (D0[i].gi === s.gi && D0[i].termStart === day120 ? 1 : 0) });
  });
  // Szenátus: tagállam és osztály szerint
  const S9 = D.senateSeats(119), S0 = D.senateSeats(120), m26 = new Map(D.senate2026().map((r) => [OF.sen(r.s, r.cls), r4((r.pct - r.runnerUpPct) / 100)]));
  f.sen = S9.map((s) => ({ h: VACANT, p: UNKNOWN, since: d0, st: s.st, cl: s.cls }));
  S9.forEach((s, i) => {
    if (s.gi < 0) return;
    const of = OF.sen(s.st, s.cls), again = S0[i].gi === s.gi && S0[i].termStart === day120, since = s.since ?? d0, ran = again || (s.termStart ?? 0) >= electionDay(2026) && s.how !== 1;
    // a megnyert ciklusok a dokumentált cikluslistából (a kinevezés nem megnyert ciklus)
    const n = D.fedTerms(s.row).filter((t) => t.ch === 'S' && t.st === s.st && t.start >= since - 5 && t.start <= d0 && t.how !== 1).length + (again ? 1 : 0);
    seatDoc(w, of, pid(s.gi), partyId(us, s.party), s.how === 1 ? 'app' : 'el', since, { n, ...(ran ? { m: m26.get(of) } : {}) });
  });
  // a 120. Kongresszus: egy testületi tétel és egy-egy tétel minden helyhez, amelynek a betöltője változik
  elect(w, { d: day120, of: OF.bodyCong, h: VACANT, p: '', by: 'el', src: 'pend', key: 'c120' });
  const change = (of: OfficeKey, a: { gi: number }, b: { gi: number; party: string }, m?: number): void => {
    if (b.gi < 0 || a.gi === b.gi) return;
    elect(w, { d: day120, of, h: pid(b.gi), p: partyId(us, b.party), by: 'el', src: 'pend', ...(m !== undefined ? { m } : {}), key: 'c120' });
  };
  H9.forEach((s, i) => change(houseKey(s), s, H0[i], houseMargin(i)));
  D9.forEach((s, i) => change(OF.del(s.st), s, D0[i]));
  S9.forEach((s, i) => change(OF.sen(s.st, s.cls), s, S0[i], m26.get(OF.sen(s.st, s.cls))));
}

/** A dokumentált és a szabályból számolt kezdőnap közötti legnagyobb eltérés (napokban), amelynél a megbízatás kezdete még a rendes ciklus kezdetének számít. */
const START_TOL = 21;
/** Választással került-e a betöltő a tisztségbe: csak ha a megbízatása egy rendes választás utáni ciklus kezdőnapján indult; különben (a csomag nem közli) nem állítunk semmit. */
function byElection(w: World, of: OfficeKey, since: number): 'el' | undefined {
  if (!(since > 0) || officeKind(w, of) !== 'el') return undefined;
  const e = nextRegular(w, of, since - 200); return e > 0 && e < since && Math.abs(termStart(w, of, e) - since) <= START_TOL ? 'el' : undefined;
}

function initStates(w: World, us: UsState): void {
  const d0 = us.d0, G = D.governorRows(), m26 = new Map(D.governors2026().map((g) => [g.s, r4((g.pct - g.runnerUpPct) / 100)]));
  G.forEach((g) => {
    const of = OF.st('G', g.st), u = us.st[g.st], again = g.next?.reelected;
    u.off.G = { h: VACANT, p: UNKNOWN, since: d0 };
    // az újraválasztott kormányzó megbízatásának vége már az új ciklusé
    const from = again ? g.next!.day : d0, until = g.next && !again ? g.next.day : termStart(w, of, nextRegular(w, of, from));
    if (g.gi >= 0) seatDoc(w, of, pid(g.gi), partyId(us, g.party), byElection(w, of, g.since), g.since > 0 ? g.since : d0, { until, m: again || g.termStart >= electionDay(2026) ? m26.get(g.st) : undefined });
  });
  // a tömörített helyek pártja nem dokumentált; a névvel dokumentált kincstárnokok és számvevők a névtárba kerülnek (seats.ts: `us.x.seats.so`), a pártjuk ismeretlen marad
  const so = (['TR', 'AU', 'SP'] as const);
  us.st.forEach((u, st) => { u.so = { p: so.map((k: StKind) => (officeKind(w, OF.st(k, st)) === 'none' ? ABSENT : NODATA)).join(''), y: Y0.repeat(3) }; });
  for (const o of D.officerRows()) {
    const k = KIND[o.kind], of = OF.st(k, o.st);
    if (k === 'TR' || k === 'AU') { if (o.gi >= 0 && officeKind(w, of) !== 'none') seatDoc(w, of, pid(o.gi), partyId(us, o.partyCode), undefined, o.start > 0 ? o.start : 0); continue; }
    if ((o.kind === 'S' && byDeputy(o.st)) || officeKind(w, of) === 'none') continue;
    us.st[o.st].off[k] = { h: VACANT, p: UNKNOWN, since: d0 };
    if (o.gi < 0) continue;
    const el = ELECTED.has(o.selection), next = el ? (upIn2026(w, o, of) ? newTermDay(w, o.st, of) : nextRegular(w, of, d0)) : 0;
    const until = !next ? 0 : upIn2026(w, o, of) ? next : termStart(w, of, next);
    seatDoc(w, of, pid(o.gi), partyId(us, o.partyCode), el ? byElection(w, of, o.start) : o.selection === 's' || o.selection === '?' ? undefined : 'app', o.start > 0 ? o.start : d0, { until, act: o.acting ? 1 : undefined });
  }
  // a nem dokumentált, de létező tisztség helye is létrejön, ismeretlen betöltővel; ha a csomag csak az első betöltőt nevezi meg (újonnan létrejövő tisztség: Arizona), addig betöltetlen
  const first = new Set(D.pendingTransitions(d0).filter((r) => r.kind === 'officer' && r.act === 'in').map((r) => r.key));
  us.st.forEach((u, st) => {
    for (const k of ['LG', 'AG', 'SS'] as const) if (!u.off[k] && officeKind(w, OF.st(k, st)) !== 'none' && !(k === 'SS' && byDeputy(st))) u.off[k] = { h: first.has(`${k[0]}O:${u.id}`) ? VACANT : UNKNOWN, p: UNKNOWN, since: d0 };
  });
}

/** Az új törvényhozás megalakulásának napja (a szabályból számolt nap: a csomag nem dokumentálja). */
const convenes = (w: World, st: number, k: 'U' | 'L'): number => termStart(w, OF.leg(st, k, 0), electionDay(2026));

function initChambers(w: World, us: UsState): void {
  const d0 = us.d0, C = D.stateChambers(), info = D.chamberInfo();
  us.st.forEach((u) => { u.leg = []; });
  C.forEach((c, row) => {
    const named = info[row].named2027, day = named || !c.hasRoster ? 0 : convenes(w, c.st, c.kind), cols = chamberCols(us, row, named ? 'names' : day > d0 ? 'old' : 'new');
    for (const i of Object.keys(cols.h).map(Number)) if (officeOf(us, cols.h[i])) { delete cols.h[i]; cols.r = cols.r.slice(0, i) + '?' + cols.r.slice(i + 1); }
    electChamber(w, c.st, c.kind, { d: d0, ...cols });
    const ch = chamber(us, c.st, c.kind)!; ch.up = nextRegular(w, OF.leg(c.st, c.kind, 0), d0);
    if (c.coalition) setControl(w, c.st, c.kind, coalition(us));
    // a hivatalban lévő vezető csak ott áll név szerint, ahol a kamara jelenlegi, dokumentált összetétele választotta
    if (named) for (const l of D.legLeaders()) if (l.chamber === row && l.predatesElection === 0 && l.start <= D.HOLDERS_DAY && l.gi >= 0) setLead(w, c.st, c.kind, LEAD[l.role], pid(l.gi));
    if (day > d0) { electChamber(w, c.st, c.kind, { d: day, ...chamberCols(us, row, 'new') }); }
  });
  for (const l of D.legLeaders()) if (l.start > D.HOLDERS_DAY && l.gi >= 0) schedule(w, l.start, 'pend', 'lead:' + USPS[C[l.chamber].st]);
}
/**
 * A pártokon átnyúló koalíció pártjai. Az adatcsomag csak a koalíció létszámát közli (Alaszka két háza); a kutatási jegyzet szerint mindkettőben a demokraták, a függetlenek és
 * a republikánusok egy része alkotja, a 2026-os választás előtt és után is, ezért az irányítás közös.
 */
const coalition = (us: UsState): string[] => [partyByCode(us, 'D'), partyByCode(us, 'R')];
/** Eddig a napig (a kezdőnaptól) minden megalakuló törvényhozás a 2026-ban megválasztott, dokumentált összetételű: a legkésőbbi megalakulás január közepén van. */
const ORG_DAYS = 60;
/** Meddig (napban) írható be a kezdőnap után dokumentált új vezető: a megalakulás és a vezető hivatalba lépése a dokumentált eseteknél azonos hétre esik. */
const LEAD_DAYS = 14;
/** A kezdőnap után hivatalba lépő dokumentált kamarai vezetők bejegyzése egy egységben (az összetétel cseréje után újra, mert az új kamara vezető nélkül alakul meg). */
function newLeaders(w: World, st: number): void {
  for (const l of D.legLeaders()) {
    const c = D.stateChambers()[l.chamber]; if (c.st !== st || l.start <= D.HOLDERS_DAY || l.start > w.day || w.day > l.start + LEAD_DAYS || l.gi < 0) continue;
    const ch = chamber(usOf(w), st, c.kind); if (ch && ch.lead?.[LEAD[l.role]] !== pid(l.gi)) setLead(w, st, c.kind, LEAD[l.role], pid(l.gi));
  }
}

/** Szabályból következő helyi adatok a kezdőnapra: az `init` lépésben még nincs szimulált reform, ezért csak az adatcsomagtól függenek, és világok között megőrizhetők. */
interface LocalRules { ce: boolean[]; sh: string; da: string; up: number[] }
const localMemo = new Map<number, LocalRules>();
function localRules(w: World, nc: number, n1: number): LocalRules {
  let r = localMemo.get(w.day); if (r) return r;
  // a seriff és az ügyész léte csak a tagállam szabályától függ: tagállamonként egy kérdés elég; a megyei vezetőé megyénként eltér
  const st = D.unitStates('cty'), by: Record<string, boolean> = {};
  const has = (k: 'CE' | 'SH' | 'DA'): boolean[] => Array.from({ length: nc }, (_, i) => (k === 'CE' ? officeKind(w, OF.cty(k, i)) !== 'none' : (by[k + st[i]] ??= officeKind(w, OF.cty(k, i)) === 'el'))), ch = (a: boolean[]): string => a.map((x) => (x ? NODATA : ABSENT)).join('');
  r = { ce: has('CE'), sh: ch(has('SH')), da: ch(has('DA')), up: Array.from({ length: n1 }, (_, i) => nextRegular(w, OF.mayor(i), w.day)) };
  localMemo.set(w.day, r); return r;
}

function initLocal(w: World, us: UsState): void {
  const d0 = us.d0, st = D.unitStates('cty'), nc = st.length, heads = new Map(D.countyHeadRows().map((c) => [c.county, c]));
  const mayors = new Map(D.mayorRows().map((m) => [m.place, m])), n1 = D.placeTierCount(1), np = D.placeCount(), inCity = new Set<number>();
  for (const m of mayors.values()) if (m.seatable && m.place < n1) inCity.add(m.gi);
  // megyék: a választott megyei vezető (névvel, ahol dokumentált), a seriff és az ügyész (nincs dokumentált névsor)
  const L = localRules(w, nc, n1), pop = D.countyPop2025(), pst = D.placeCol('st'), ex: string[] = [], yx: string[] = [], h: [number, Pid][] = [];
  for (let i = 0; i < nc; i++) {
    const c = heads.get(i);
    // egyesített város és megye: a két tisztség egy és ugyanaz, a betöltője a városi sorban áll
    if (!L.ce[i] || (c && c.gi >= 0 && inCity.has(c.gi))) { ex.push(ABSENT); yx.push(Y0); continue; }
    const named = !!c && c.executiveOffice && c.gi >= 0 && c.confidence !== 'l' && c.confidence !== 'n';
    ex.push(named ? partyCh(us, partyId(us, c.partyCode)) : NODATA); yx.push(named ? encYear(yearDoc(c.start)) : Y0);
    if (named) h.push([i, pid(c.gi)]);
  }
  const none = { y: Y0.repeat(nc), o: '?'.repeat(nc) };
  putCol(w, 'cty.ex', { p: ex.join(''), y: yx.join(''), o: none.o }); putCol(w, 'cty.sh', { p: L.sh, ...none }); putCol(w, 'cty.da', { p: L.da, ...none });
  for (const [i, who] of h) if (!officeOf(us, who)) { const c = heads.get(i)!; seatDoc(w, OF.cty('CE', i), who, partyId(us, c.partyCode), undefined, c.start > 0 ? c.start : 0); }
  for (let i = 0; i < nc; i++) { const b = pop[i] >= 100000 ? bodySeats('CB', i) : { n: 0 }; if (b.n > 0 && !('est' in b && b.est)) putCol(w, 'cty.bs', { p: NODATA.repeat(b.n), y: Y0.repeat(b.n), o: '?'.repeat(b.n) }, i); }
  // nagyvárosok
  const cities: UsCity[] = []; us.loc.city = cities;
  for (let i = 0; i < n1; i++) {
    const n = bodySeats('CC', i).n, c = mayors.get(i), ch = c?.nonpartisan === 1 ? NONPART : NODATA;
    cities.push({ m: { h: UNKNOWN, p: UNKNOWN, since: d0 }, cs: { p: ch.repeat(n), y: Y0.repeat(n), o: '?'.repeat(n) }, fin: FIN0, pg: 0, up: L.up[i] });
    if (pst[i] === DC) { cities[i].al = OF.st('G', DC); continue; }
    if (c?.seatable) seatDoc(w, OF.mayor(i), pid(c.gi), partyId(us, c.party), undefined, c.start > 0 ? c.start : 0);
  }
  // közép- és kisvárosok
  const m: string[] = [], y: string[] = [], t2: number[] = [];
  for (let i = n1; i < np; i++) {
    const c = mayors.get(i), ok = !!c?.seatable && !officeOf(us, pid(c.gi)); if (ok) t2.push(i);
    m.push(ok ? partyCh(us, partyId(us, c!.party)) : NODATA); y.push(ok ? encYear(yearDoc(c!.start)) : Y0);
  }
  putCol(w, 't2.m', { p: m.join(''), y: y.join(''), o: '?'.repeat(np - n1) });
  for (const i of t2) { const c = mayors.get(i)!; seatDoc(w, OF.mayor(i), pid(c.gi), partyId(us, c.party), undefined, c.start > 0 ? c.start : 0); }
  let ns = 0; for (let i = 0; i < D.schoolCount(); i++) ns += bodySeats('SB', i).n;
  putCol(w, 'seat.p', { p: NONPART.repeat(ns), y: Y0.repeat(ns), o: '?'.repeat(ns) });
}

/** A kamarai hely tisztségkulcsa egy megüresedési sorhoz (`U:TN-31`), ha a kamara tagjai névvel dokumentáltak; különben ''. */
function legOffice(us: UsState, st: number, k: 'U' | 'L', person: Pid): OfficeKey {
  const ch = us.st[st].leg.find((x) => x.k === k); if (!ch) return '';
  for (const s of Object.keys(ch.h).map(Number).sort((a, b) => a - b)) if (ch.h[s] === person) return OF.leg(st, k, s);
  return '';
}
/** Egy függő sor motorbeli tisztségkulcsa; '' = a tisztség az állapotban nem név szerint szerepel, a sornak nincs hatása. */
function officeOfRow(us: UsState, r: D.PendingRow): OfficeKey {
  const c = r.key.indexOf(':'), k = r.key.slice(0, c), rest = r.key.slice(c + 1);
  if (r.kind === 'legseat') return r.gi < 0 ? '' : legOffice(us, r.st, k as 'U' | 'L', pid(r.gi));
  if (r.kind === 'officer') { const kind = KIND[k[0] as keyof typeof KIND]; return (kind === 'TR' || kind === 'AU' ? !exists(us, OF.st(kind, r.st)) : !us.st[r.st].off[kind]) ? '' : OF.st(kind, r.st); }
  if (r.kind === 'mayor') { const i = D.placeIndexByGeoid(rest); return i < 0 || r.st === DC ? '' : OF.mayor(i); }
  if (r.kind === 'gov' || r.kind === 'seat' || r.kind === 'special' || r.kind === 'cabinet') return r.key;
  return '';
}
const rowKey = (r: D.PendingRow): string => `${r.act}:${r.key}`;

function initPending(w: World, us: UsState): void {
  const m26 = new Map(D.governors2026().map((g) => [g.s, r4((g.pct - g.runnerUpPct) / 100)])), out: string[] = [];
  for (const r of D.pendingTransitions(us.d0)) {
    // a Kongresszus helyei külön készültek; az újraválasztott kormányzó új ciklusa nem esemény; a költségvetési határidőt a congress.ts vezeti; a kamarai vezetőket az `organise`
    if (r.kind === 'congress' || r.kind === 'govterm' || r.kind === 'fund' || r.kind === 'leader') continue;
    const of = officeOfRow(us, r); if (!of) { out.push(r.key); continue; }
    if (r.kind === 'special') continue;
    if (r.act === 'in' && r.gi >= 0) {
      const app = r.kind === 'seat' || (r.kind === 'officer' && officeKind(w, of) === 'app');
      const p = r.kind === 'seat' ? D.houseSeats(120).find((s) => s.gi === r.gi)?.party ?? '' : r.party;
      elect(w, { d: r.day, of, h: pid(r.gi), p: partyId(us, p), by: app ? 'app' : 'el', src: 'pend', ...(r.kind === 'gov' && m26.has(r.st) ? { m: m26.get(r.st)! } : {}), key: rowKey(r) });
    } else if (r.act === 'out') schedule(w, r.day, 'pend', rowKey(r));
  }
  us.st.forEach((u, st) => { const o = undocumented(w, st); if (!o.length) return;
    // a hivatalba lépés napján a korábbi betöltő helye személyi bejegyzés és állomás nélkül szabadul fel (seats.ts: `due:term`)
    const d = newTermDay(w, st, o[0]); for (const of of o) elect(w, { d, of, h: UNKNOWN, p: UNKNOWN, by: 'el', src: 'pend', key: 'term:' + u.id });
  });
}

/** Szerkezeti ellenőrzés: sérülése az adatcsomag vagy a beolvasás hibája. */
function structure(us: UsState): void {
  const f = us.fed, cls = [0, 0, 0, 0], by: number[][] = us.st.map(() => []), bad = (m: string): never => { throw new Error('hibás dokumentált kezdőállapot: ' + m); };
  for (const s of f.sen) { cls[s.cl]++; by[s.st].push(s.cl); }
  if (us.st.length !== 56) bad(`${us.st.length} egység`);
  if (f.hou.length !== 435 || f.del.length !== 6) bad(`${f.hou.length} képviselőházi és ${f.del.length} küldötti hely`);
  if (f.sen.length !== 100 || [cls[1], cls[2], cls[3]].sort().join() !== '33,33,34') bad(`szenátusi osztályok: ${cls.slice(1).join('/')}`);
  us.st.forEach((u, i) => { const n = u.k === 'state' ? 2 : 0; if (by[i].length !== n || new Set(by[i]).size !== n) bad(`${u.id}: ${by[i].length} szenátusi hely`); });
  if (f.sc.j.length !== 9 || f.sc.j.filter((j) => j.cj).length !== 1) bad(`${f.sc.j.length} legfelsőbb bírósági hely`);
  if (!f.pres.h || !f.vp.h) bad('nincs hivatalban lévő elnök vagy alelnök');
}

on('init', 'start', (w) => {
  const us = usOf(w);
  if (!supported(us.d0)) throw new Error('nem támogatott kezdőnap: ' + iso(us.d0));
  // az eredmény csak az adatcsomagtól, a kezdőnaptól és a megelőző lépések (a magtól független) állapotától függ: azonos bemenetre a második világtól a tárolt eredmény áll be
  const part = (): [string, string][] => Object.entries(us).filter(([k]) => k !== 'seed').map(([k, v]) => [k, JSON.stringify(v)]), before = part(), was = new Map(before);
  let fresh = false;
  const out = recall('start', w.day + before.map((e) => e.join('=')).join('\n'), () => {
    fresh = true; us.pk = packDigest();
    initFederal(w, us); initStates(w, us); initLocal(w, us); initChambers(w, us); initPending(w, us);
    structure(us);
    return Object.fromEntries(part().filter(([k, v]) => was.get(k) !== v).map(([k]) => [k, (us as unknown as Record<string, unknown>)[k]]));
  });
  if (!fresh) Object.assign(us, out);
});

// ---------------------------------------------------------------- a függő változások hatályba lépése
/**
 * A nem hivatalba lépés jellegű függő tételek. Kulcsok: `out:<az adatcsomag sora>` megüresedés, mert a betöltő másik tisztségbe lép (az utód vagy a listán vár, vagy nem dokumentált: ekkor a hely
 * betöltetlen marad); `lead:<ÁL>` dokumentált kamarai vezető. Idegen kulcsra nem tesz semmit.
 */
on('due:pend', 'start', (w, key, day) => {
  const us = usOf(w), c = key.indexOf(':'), kind = key.slice(0, c), rest = key.slice(c + 1), st = stOf(rest);
  if (kind === 'lead') { if (st >= 0) newLeaders(w, st); return; }
  if (kind === 'out') {
    const r = D.pendingTransitions(us.d0).find((x) => x.act === 'out' && x.key === rest); if (!r || r.gi < 0) return;
    const of = officeOfRow(us, r); if (!of || holder(us, of)?.h !== pid(r.gi)) return; // közben más lépett a helyre
    vacate(w, of, 'moved', { why: [WHY.out], day });
    // a kitűzött időközi választás napja a megüresedett helyre kerül
    const sp = D.fedSpecialElections().find((s) => s.key === of); if (sp) setSpecial(w, of, sp.day);
    return;
  }
});
on('seated', 'start', (w, key) => {
  const us = usOf(w); if (!key.startsWith('B:leg:') || w.day > us.d0 + ORG_DAYS) return;
  // az új összetétel a legnagyobb párt irányításával alakulna meg: a dokumentált koalíció és az új vezető itt kerül vissza
  const st = stOf(key.slice(6)); for (const c of D.stateChambers()) if (c.st === st && c.coalition) setControl(w, st, c.kind, coalition(us));
  newLeaders(w, st);
});

// ---------------------------------------------------------------- összefoglaló
/** Egy függő változás leírása személynév nélkül. */
function pendText(us: UsState, of: string, src: string): string {
  if (of === OF.bodyCong) return `a 120. Kongresszus megalakulása (${us.nx.filter((e) => e.key === 'c120' && e.of !== OF.bodyCong).length} helyen változik a betöltő)`;
  return `${of}: ${src}`;
}
/** A kezdőállapot összefoglalója a megadott világra: mi dokumentált, mi becsült, mely függő változások várnak (a felület „Adatok” lapjához és a tesztekhez). */
export function startSummary(w: World): { doc: number; est: number; pend: { d: number; t: string; of?: OfficeKey; s?: string }[] } {
  const us = usOf(w), f = us.fed, pend: { d: number; t: string; of?: OfficeKey; s?: string }[] = []; // `of`, `s`: a tisztség és a változás leírása; a megnevezést a megjelenítő réteg adja (view.ts: titleOf)
  let doc = 0, est = 0;
  const one = (x: { doc?: 1 }): void => { if (x.doc) doc++; };
  one(f.pres); one(f.vp); f.cab.forEach(one); f.sc.j.forEach(one); f.hou.forEach(one); f.del.forEach(one); f.sen.forEach(one);
  for (const u of us.st) {
    for (const k of Object.keys(u.off).sort()) one(u.off[k]);
    for (const ch of u.leg) for (let i = 0; i < ch.n; i++) { if (ch.r[i] === '1') doc++; else if (ch.r[i] === '?' && !'?~-'.includes(ch.p[i])) est++; }
  }
  for (const c of us.loc.city) one(c.m);
  // a névvel nyilvántartott helyi tisztségviselők közül a valós személyek a dokumentált kezdőállapotból valók
  for (const k of Object.keys(us.x?.seats?.so ?? {})) if (us.x!.seats!.so![k][0] === 'r') doc++;
  for (const k of Object.keys(us.loc.h)) if (us.loc.h[k][0] === 'r') doc++;
  for (const k of Object.keys(us.cty.h)) for (const o of Object.keys(us.cty.h[Number(k)])) if (us.cty.h[Number(k)][o][0] === 'r') doc++;
  for (const e of us.nx) if (e.src === 'pend' && (e.key !== 'c120' || e.of === OF.bodyCong)) { const s = e.h === UNKNOWN ? 'új ciklus, a betöltő nem dokumentált' : 'hivatalba lépés'; pend.push({ d: e.d, t: pendText(us, e.of, s), ...(e.of === OF.bodyCong ? {} : { of: e.of, s }) }); }
  const rows = D.pendingTransitions(us.d0).filter((r) => r.act === 'out');
  for (const [d, k, key] of us.el.cal) if (k === 'pend') { const out = key.startsWith('out:'), row = out ? rows.find((r) => rowKey(r) === key) : undefined, of = row ? officeOfRow(us, row) || '' : key.slice(5), s = out ? 'megüresedés, a betöltő másik tisztségbe lép' : 'dokumentált kamarai vezető'; pend.push({ d, t: pendText(us, out ? 'egy tisztség' : D.stInfo((USPS as readonly string[]).indexOf(of)).hu, s), ...(out && of ? { of, s } : {}) }); }
  us.st.forEach((u, st) => u.leg.forEach((ch) => { if (ch.nx && ch.nx.r[0] === '?' && ch.nx.d < us.d0 + 366) pend.push({ d: ch.nx.d, t: pendText(us, `${D.stInfo(st).hu}, ${D.stateChamberRow(st, 'L') < 0 ? 'egykamarás törvényhozás' : ch.k === 'U' ? 'felsőház' : 'alsóház'}`, 'az új törvényhozási kamara megalakulása') }); }));
  pend.sort((a, b) => a.d - b.d || (a.t < b.t ? -1 : a.t > b.t ? 1 : 0));
  return { doc, est, pend };
}

// ---------------------------------------------------------------- ellenőrzők
checker('start:pack', (_w, us, bad) => {
  if (us.pk.n.length !== 8) { bad('hiányzó adatcsomag-ujjlenyomat'); return; }
  if (packDigest(us.pk.n).dig !== us.pk.dig) bad('az adatcsomag ujjlenyomata eltér');
});
checker('start:named', (_w, us, bad) => {
  // névvel dokumentált betöltő csak a dokumentált jelű kamarai helyen állhat
  for (const u of us.st) for (const ch of u.leg) for (const i of Object.keys(ch.h).map(Number)) if (ch.h[i][0] === 'r' && ch.r[i] === '?') bad(`${u.id}/${ch.k}: megnevezett valós tag nem dokumentált helyen (${i})`);
});
