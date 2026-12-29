/**
 * A tízezer lakos alatti települések egyszerűsített gazdálkodási modellje: éves bevétel, kiadás, adósság és lakossági elégedettség.
 * Minden érték modellérték, nem hivatalos költségvetési adat. A modell nem tárol településenkénti állapotot (a mentés mérete miatt):
 * az értékek a lakosságból, az országos gazdaságból, a kormánnyal való viszonyból és az országos hangulatból következnek, évente
 * változó, a játszma magjából számolt helyi eltéréssel. A működésnek van lakosságtól független része, ezért a kisebb település
 * fajlagosan drágábban működik; az állami kiegészítés ennek nagyobb részét fedezi (modellfeltevések).
 */
import type { World } from '../world/types.ts';
import { clamp } from '../core/dmath.ts';
import { ymd } from '../core/calendar.ts';
import { ROWS, isMixed } from './data.ts';
import { baseBudget, relTarget } from './gov.ts';

/** A működés lakosságtól független része annyi, mint ennyi lakos fejenkénti kiadása; az állami kiegészítés ennyi lakosénak felel meg. */
export const SMALL_FIXED = 150, SMALL_AID = 110;
export interface SmallView { /** millió Ft */ income: number; spend: number; bal: number; /** az adósság az éves költségvetés arányában */ debt: number; sat: number; pop: number }
export const isSmall = (i: number): boolean => !!ROWS[i] && !isMixed(ROWS[i]) && ROWS[i].m !== '01';
const hash = (s: string): number => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
/** Egyenletes érték 0 és 1 között a játszma magjából, a településből és az évből (nem használja a világ véletlenforrásait). */
const unit = (a: number, b: number, c: number): number => { let h = (a ^ Math.imul(b + 1, 2654435761) ^ Math.imul(c + 1, 40503)) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; h = Math.imul(h, 3266489917); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
/** Egy kistelepülés éves bevétele és kiadási szükséglete (millió Ft, modell). A kormánypárti vezetésű település valamivel több állami forráshoz jut. */
export function smallBudget(w: World, i: number): { income: number; need: number } {
  const row = ROWS[i], pop = Math.max(1, row.p ?? row.v), base = baseBudget(w, String(i)) * 1000, rel = relTarget(w.nation, w.local?.mayor[i] ?? '');
  return { income: base * (1 + SMALL_AID / pop) * (1 + 0.04 * rel), need: base * (1 + SMALL_FIXED / pop) };
}
/** A település mostani helyzete: a szerkezeti hiányból adósság lesz, a kiadás fedezete és az adósság adja az elégedettséget. seed: a játszma magjának lenyomata (gyorsításhoz megadható). */
export function smallView(w: World, i: number, seed = hash(w.seed)): SmallView | null {
  if (!w.local || !isSmall(i)) return null; const b = smallBudget(w, i), y = ymd(w.day).y, gap = Math.max(0, b.need - b.income) / b.income, debt = clamp(gap / 0.25, 0, 0.6), spend = Math.min(b.need, b.income * (1.03 - 0.03 * (debt / 0.6))), cover = spend / b.need;
  const sat = clamp(50 + 70 * (cover - 0.96) - 22 * Math.max(0, debt - 0.3) + 0.25 * ((w.nation.satisfaction ?? 50) - 50) + 8 * (unit(seed, i, 0) - 0.5) + 10 * (unit(seed, i, y) - 0.5), 5, 95);
  return { income: b.income, spend, bal: b.income - spend, debt, sat: Math.round(sat), pop: ROWS[i].p ?? ROWS[i].v };
}
export const seedOf = (w: World): number => hash(w.seed);
/** A kistelepülés polgármesterének maradási esélyét a település állapota módosítja (az általános választás modellje használja). */
export const smallStay = (w: World, i: number, seed: number): number => { const v = smallView(w, i, seed); return v ? 0.004 * (v.sat - 50) : 0; };
