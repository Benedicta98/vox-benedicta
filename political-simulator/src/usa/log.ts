/**
 * Az amerikai modell oksági naplója. Minden szimulált esemény ide kerül az okaival (a szimuláció állapotából vett számokkal) és a következményeivel;
 * a dokumentált kezdeti változások `src: 'doc'` jelöléssel. A napló szintenként korlátos: a régi, kis súlyú bejegyzések kihullanak, a számlálók megmaradnak.
 * A motor híreibe és krónikájába a link.ts továbbítja a bejegyzéseket (a `fw` mutató alapján), így ez a modul nem függ a motor többi részétől.
 */
import type { PartyId, World } from '../world/types.ts';
import type { Pid, UsEntry, UsLevel, UsLog, UsState } from './types.ts';

declare module './types.ts' {
  interface UsLog {
    /** a motor hírei felé már továbbított bejegyzések sorszáma (a `n` számláló értéke) */
    fw?: number;
    /** az eddig felvett bejegyzések száma (a kihullottakkal együtt) */
    n?: number;
  }
}

/** Eseményfajták: felirat és alapsúly (0…1; a megőrzés és a hírküszöb alapja). Új fajtát ide kell felvenni. */
export const KINDS: Record<string, { hu: string; wt: number }> = {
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
};

/** A napló mérete szintenként (bejegyzés); a legfrissebb `FRESH` bejegyzés súlytól függetlenül megmarad. */
export const CAP: Record<UsLevel, number> = { F: 300, S: 350, L: 250 };
const FRESH = 60, SLACK = 40;

export interface LogIn { k: string; lv: UsLevel; u?: string; t: string; why: string[]; fx?: string[]; a?: (Pid | null | undefined)[]; p?: (PartyId | null | undefined)[]; src?: 'doc' | 'sim'; wt?: number; d?: number }

/** Bejegyzés felvétele. A `why` minden eleme a szimuláció állapotából vett, számokkal alátámasztott ok; dokumentált kezdeti változásnál a forrás megnevezése. */
export function usLog(w: World, x: LogIn): UsEntry | null {
  const us = w.us; if (!us) return null;
  const L = us.log, kd = KINDS[x.k];
  const e: UsEntry = { d: x.d ?? w.day, k: x.k, lv: x.lv, t: x.t, why: x.why.filter((s) => !!s), src: x.src ?? 'sim', wt: Math.max(0, Math.min(1, x.wt ?? kd?.wt ?? 0.4)) };
  if (x.u !== undefined) e.u = x.u;
  if (x.fx && x.fx.length) e.fx = x.fx.filter((s) => !!s);
  const a = (x.a ?? []).filter((s): s is Pid => !!s); if (a.length) e.a = [...new Set(a)];
  const p = (x.p ?? []).filter((s): s is PartyId => !!s); if (p.length) e.p = [...new Set(p)];
  L.e.push(e); L.n = (L.n ?? 0) + 1; L.s[x.k] = (L.s[x.k] ?? 0) + 1;
  prune(L, x.lv);
  return e;
}

/** Számláló növelése a mérésekhez (pl. `flip.house`, `primary.lost.inc`). */
export function count(w: World, key: string, n = 1): void { const us = w.us; if (us) us.log.s[key] = (us.log.s[key] ?? 0) + n; }
export const counted = (us: UsState, key: string): number => us.log.s[key] ?? 0;

function prune(L: UsLog, lv: UsLevel): void {
  let n = 0; for (const e of L.e) if (e.lv === lv) n++;
  if (n <= CAP[lv] + SLACK) return;
  // a szint bejegyzései időrendben; a legfrissebbek védettek, a többiből a legkisebb súlyúak (azon belül a legrégebbiek) hullanak ki
  const idx: number[] = []; for (let i = 0; i < L.e.length; i++) if (L.e[i].lv === lv) idx.push(i);
  const cand = idx.slice(0, Math.max(0, idx.length - FRESH));
  cand.sort((i, j) => L.e[i].wt - L.e[j].wt || L.e[i].d - L.e[j].d || i - j);
  const drop = new Set(cand.slice(0, n - CAP[lv]));
  if (!drop.size) return;
  L.e = L.e.filter((_, i) => !drop.has(i));
}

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

// ---------------------------------------------------------------- szövegsegédek az okokhoz (egységes magyar formák)
/** Százalék egy tizedessel a magyar helyesírás szerint: 0,523 → „52,3%”. */
export const pct = (x: number, d = 1): string => (x * 100).toFixed(d).replace('.', ',') + '%';
/** Százalékpont előjellel: 0,031 → „+3,1 százalékpont”. */
export const pp = (x: number, d = 1): string => (x >= 0 ? '+' : '−') + Math.abs(x * 100).toFixed(d).replace('.', ',') + ' százalékpont';
/** Szám magyar tizedesvesszővel. */
export const num = (x: number, d = 1): string => x.toFixed(d).replace('.', ',').replace('-', '−');
/** Egész szám ezres tagolással (nem törő szóközzel). */
export const int = (x: number): string => String(Math.round(x)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
/** A szimulált eseményről szóló hír kötelező záradéka. */
export const SIM = '(Szimulált esemény.)';
