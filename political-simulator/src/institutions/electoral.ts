/**
 * Választási és mandátumszámítási motor. Tiszta függvények, a szimulációtól függetlenül tesztelhetők.
 * A magyar szabályok forrása: 2011. évi CCIII. törvény az országgyűlési képviselők választásáról,
 * a 2024. évi LXXIX. törvénnyel módosított választókerületi beosztással.
 */
export type Formula = 'dhondt' | 'saintelague' | 'hare' | 'droop';

export interface ListVote { id: string; votes: number; /** szükséges küszöb arány (0.05 = 5%) */ threshold?: number; /** nemzetiségi lista */ minority?: boolean }

/** Legnagyobb hányados módszer. Holtversenynél a több szavazat, majd az azonosító sorrendje dönt. */
export function divisor(lists: ListVote[], seats: number, step: (n: number) => number): Map<string, number> {
  const won = new Map<string, number>(lists.map((l) => [l.id, 0]));
  const live = lists.filter((l) => l.votes > 0);
  for (let s = 0; s < seats && live.length; s++) {
    let best = live[0], bq = -1;
    for (const l of live) {
      const q = l.votes / step(won.get(l.id)!);
      if (q > bq || (q === bq && (l.votes > best.votes || (l.votes === best.votes && l.id < best.id)))) { best = l; bq = q; }
    }
    won.set(best.id, won.get(best.id)! + 1);
  }
  return won;
}
export const dhondt = (l: ListVote[], seats: number) => divisor(l, seats, (n) => n + 1);
export const sainteLague = (l: ListVote[], seats: number) => divisor(l, seats, (n) => 2 * n + 1);

export function largestRemainder(lists: ListVote[], seats: number, kind: 'hare' | 'droop' = 'hare'): Map<string, number> {
  const total = lists.reduce((a, l) => a + l.votes, 0);
  const won = new Map<string, number>();
  if (!total) return new Map(lists.map((l) => [l.id, 0]));
  const q = kind === 'hare' ? total / seats : Math.floor(total / (seats + 1)) + 1;
  let used = 0;
  const rem = lists.map((l) => { const n = Math.floor(l.votes / q); won.set(l.id, n); used += n; return { id: l.id, r: l.votes - n * q, v: l.votes }; });
  rem.sort((a, b) => b.r - a.r || b.v - a.v || (a.id < b.id ? -1 : 1));
  for (let i = 0; used < seats && rem.length; i++, used++) won.set(rem[i % rem.length].id, won.get(rem[i % rem.length].id)! + 1);
  return won;
}
export function allocate(lists: ListVote[], seats: number, f: Formula): Map<string, number> {
  return f === 'dhondt' ? dhondt(lists, seats) : f === 'saintelague' ? sainteLague(lists, seats) : largestRemainder(lists, seats, f);
}
export function applyThreshold(lists: ListVote[], total?: number): { in: ListVote[]; out: ListVote[] } {
  const t = total ?? lists.reduce((a, l) => a + l.votes, 0);
  const ok = lists.filter((l) => l.votes >= (l.threshold ?? 0) * t);
  // ha senki sem éri el a küszöböt, mindenki részt vesz
  return ok.length ? { in: ok, out: lists.filter((l) => !ok.includes(l)) } : { in: lists, out: [] };
}

export interface Constituency { id: string; region: string }
export interface ConstituencyResult { id: string; region: string; votes: Record<string, number>; winner: string; margin: number; valid: number }

export function countPlurality(id: string, region: string, votes: Record<string, number>): ConstituencyResult {
  const e = Object.entries(votes).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  const valid = e.reduce((s, x) => s + x[1], 0);
  return { id, region, votes, winner: e[0]?.[0] ?? '', margin: (e[0]?.[1] ?? 0) - (e[1]?.[1] ?? 0), valid };
}

export interface HungarianInput {
  /** országos listás szavazatok; nemzetiségi listák `minority: true` jelzéssel */
  lists: (ListVote & { /** a listát állító pártok száma (5 / 10 / 15%-os küszöb) */ parties?: number })[];
  constituencies: ConstituencyResult[];
  /** ha a körzeti részletek nem ismertek, a hivatalos töredékszavazat közvetlenül megadható */
  fragments?: Record<string, number>;
  listSeats?: number;
}
export interface HungarianResult {
  smc: Record<string, number>; list: Record<string, number>; total: Record<string, number>;
  fragments: Record<string, number>; losing: Record<string, number>; surplus: Record<string, number>;
  basis: Record<string, number>; preferentialQuota: number; minoritySeats: string[]; qualified: string[]; validList: number;
}

/**
 * Magyar vegyes rendszer: 106 egyéni + 93 listás mandátum.
 *  - töredékszavazat: a vesztes jelöltek szavazata, valamint a győztesnél a második helyezett szavazatszáma
 *    + 1 fölötti rész (Vjt. 15. §);
 *  - küszöb: 5%, két párt közös listájánál 10%, kettőnél több pártnál 15% (Vjt. 14. §);
 *  - nemzetiségi lista kedvezményes kvótája a listás kvóta negyede (Vjt. 16. §);
 *  - a listás helyek kiosztása d'Hondt-módszerrel történik.
 */
export function hungarian(inp: HungarianInput): HungarianResult {
  const seats = inp.listSeats ?? 93;
  const smc: Record<string, number> = {}, losing: Record<string, number> = {}, surplus: Record<string, number> = {};
  for (const c of inp.constituencies) {
    if (!c.winner) continue;
    smc[c.winner] = (smc[c.winner] ?? 0) + 1;
    for (const [p, v] of Object.entries(c.votes)) {
      if (p === c.winner) surplus[p] = (surplus[p] ?? 0) + Math.max(0, c.margin - 1);
      else losing[p] = (losing[p] ?? 0) + v;
    }
  }
  const fragments: Record<string, number> = {};
  for (const l of inp.lists) if (!l.minority) fragments[l.id] = inp.fragments?.[l.id] ?? (losing[l.id] ?? 0) + (surplus[l.id] ?? 0);

  const validList = inp.lists.reduce((a, l) => a + l.votes, 0);
  const party = inp.lists.filter((l) => !l.minority && l.votes >= (l.threshold ?? ((l.parties ?? 1) >= 3 ? 0.15 : l.parties === 2 ? 0.1 : 0.05)) * validList);
  const minority = inp.lists.filter((l) => l.minority);
  const basis: Record<string, number> = {};
  for (const l of party) basis[l.id] = l.votes + fragments[l.id];
  const pool = Object.values(basis).reduce((a, b) => a + b, 0) + minority.reduce((a, l) => a + l.votes, 0);
  const preferentialQuota = Math.floor(pool / seats / 4);
  // Kedvezményes mandátum: legfeljebb egy; az a lista kapja, amely a teljes kvótát nem, a kedvezményest eléri.
  const minoritySeats: string[] = [];
  const list: Record<string, number> = {};
  const full: ListVote[] = party.map((l) => ({ id: l.id, votes: basis[l.id] }));
  for (const m of minority) {
    if (m.votes >= 0.05 * validList) full.push({ id: m.id, votes: m.votes });
    else if (m.votes >= preferentialQuota && preferentialQuota > 0) { minoritySeats.push(m.id); list[m.id] = 1; }
  }
  for (const [k, n] of dhondt(full, seats - minoritySeats.length)) if (n) list[k] = (list[k] ?? 0) + n;
  const total: Record<string, number> = { ...smc };
  for (const [k, n] of Object.entries(list)) total[k] = (total[k] ?? 0) + n;
  return { smc, list, total, fragments, losing, surplus, basis, preferentialQuota, minoritySeats, qualified: party.map((l) => l.id), validList };
}

/** Arányos-kompenzációs vegyes rendszer (német típus, 2023 utáni szabály: rögzített létszám, nincs többletmandátum). */
export function mmp(lists: ListVote[], smc: Record<string, number>, seats: number, threshold: number, f: Formula = 'saintelague'): Record<string, number> {
  const t = lists.reduce((a, l) => a + l.votes, 0);
  const ok = lists.filter((l) => l.votes >= threshold * t || (smc[l.id] ?? 0) >= 3);
  return Object.fromEntries(allocate(ok.length ? ok : lists, seats, f));
}

export type MajorityOf = 'present' | 'all' | 'twothirds_all' | 'twothirds_present' | 'fourfifths_all';
/** Parlamenti szavazás érvényessége és eredménye. */
export function passes(yes: number, no: number, abstain: number, seats: number, rule: MajorityOf, quorum = 0.5): { ok: boolean; needed: number; quorate: boolean } {
  const present = yes + no + abstain;
  const needed = rule === 'present' ? Math.floor(present / 2) + 1 : rule === 'all' ? Math.floor(seats / 2) + 1
    : rule === 'twothirds_all' ? Math.ceil((seats * 2) / 3) : rule === 'twothirds_present' ? Math.ceil((present * 2) / 3) : Math.ceil((seats * 4) / 5);
  const quorate = present > seats * quorum - 1e-9;
  return { ok: quorate && yes >= needed, needed, quorate };
}
