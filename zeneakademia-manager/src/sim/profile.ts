/**
 * Az intézményi pedagógiai profil számítása. A profil két forrásból áll össze: az oktatók befolyással súlyozott álláspontjából
 * (a kultúra) és a hatályos szabályokból következő helyből (a tanterv, a felvételi, a vizsgarend, a használt módszerek).
 * Egy javaslat irányát ugyanez a képlet adja: a szabályok tervezett állapotából számolt hely és a mostani különbsége.
 */
import { clamp } from '../engine/index.ts';
import { NPD, PD, c01 } from './dims.ts';
import { influence, posOf, prefOf, teachersOf } from './core.ts';
import type { Inst, MWorld, P, Policy } from './types.ts';

/** A használt módszerek terheléssel súlyozott átlagos helye (hat dimenzió). */
export function methodMix(m: MWorld, i: Inst): number[] {
  const mix = new Array(6).fill(0); let w = 0;
  for (const t of teachersOf(m, i)) { const x = m.methods[t.t!.method] ?? m.methods.master, l = 1 + t.t!.load; for (let j = 0; j < 6; j++) mix[j] += l * x.pos[j]; w += l; }
  return w ? mix.map((x) => x / w) : m.methods.master.pos.slice();
}
/** Az oktatók befolyással súlyozott átlagos álláspontja. */
export function teacherMean(m: MWorld, i: Inst): number[] {
  const mean = new Array(NPD).fill(0); let w = 0;
  for (const t of teachersOf(m, i)) { const k = 0.2 + influence(t), p = posOf(m, t); for (let j = 0; j < NPD; j++) mean[j] += k * p[j]; w += k; }
  return w ? mean.map((x) => x / w) : i.pos.slice();
}
/** A szabályokból következő hely a pedagógiai térben; ahol a szabályok nem mondanak semmit (reformkészség, kollegialitás), ott az oktatói átlag marad. */
export function polPos(P: Policy, mix: readonly number[], base: readonly number[], digital: number): number[] {
  const c = P.cur, pol = base.slice();
  pol[PD.canon] = clamp(mix[0] + 0.6 * ((P.rep?.pop ?? 0) + (P.rep?.film ?? 0)), 0, 1); pol[PD.integ] = 0.6 * mix[1] + 0.4 * clamp(0.25 + 3 * (c[5] + c[6]), 0, 1);
  pol[PD.auton] = 0.5 * mix[2] + 0.5 * clamp(0.5 + 1.5 * (c[8] - 0.06) - 0.5 * (P.exam.strict - 0.5), 0, 1);
  pol[PD.creat] = 0.5 * mix[3] + 0.5 * clamp(0.15 + 4 * (c[5] + c[6]), 0, 1);
  pol[PD.breadth] = 0.4 * mix[4] + 0.6 * clamp(0.3 + 2 * (c[1] - 0.1) + 2 * (c[7] - 0.06) + (P.exam.dipl[0] ? 0.1 : 0) + (P.exam.dipl[2] ? 0.1 : 0), 0, 1);
  pol[PD.select] = clamp((P.adm.thr - 0.37) / 0.19, 0, 1); pol[PD.intl] = clamp(P.adm.intl * 1.1 + P.exch * 2 + P.mc / 40, 0, 1); pol[PD.tech] = 0.5 * mix[5] + 0.5 * digital;
  return pol;
}
/** Az intézményi profil frissítése: a kultúra és a szabályok keveréke. */
export function updateProfile(m: MWorld, i: Inst): void {
  const T = teachersOf(m, i); if (!T.length) return; const mean = teacherMean(m, i), pol = polPos(i.pol, methodMix(m, i), mean, i.infra.digital);
  for (let j = 0; j < NPD; j++) i.pos[j] = Math.round(c01(0.55 * mean[j] + 0.45 * pol[j]) * 1000) / 1000;
  i.tsat = Math.round((T.reduce((a, t) => a + t.sat, 0) / T.length) * 1000) / 1000;
}
/** Egy szavazó álláspontja: oktatónál a sajátja (valós személynél a tanszék vonala), hallgatónál az elvárásaiból képzett hely. */
export function voterPos(m: MWorld, p: P): number[] {
  if (p.kind !== 'student') return posOf(m, p); const f = prefOf(p); return [f[0], f[1], f[2], f[3], f[4], 0.4, 0.6, 0.62, 0.6, 0.72];
}
