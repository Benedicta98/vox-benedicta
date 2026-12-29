#!/usr/bin/env node
// Performance benchmark of the simulation core on the real world pack: ms per tick overall
// and per module, ticks per second, memory, save size, bridge message cost.
//
//   node tools/bench.js --days 365 --seed 7
//   node tools/bench.js --days 60 --budget 1.5      exit code 1 when slower than 1.5 ms/tick (CI)
//   node tools/bench.js --json

import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TICKS_PER_DAY } from '../sim/core/engine.js';
import { createCursor, delta, snapshot } from '../sim/bridge/protocol.js';
import { parseArgs, flag, numFlag, createSimFromArgs, fmtInt } from './lib/common.js';

/** Budget of docs/ARCHITECTURE.md §3 for the complete module set in a quiet world. */
export const BUDGET_MS_PER_TICK = 1.5;

export const BENCH_HELP = `Benchmark

  --days D          simulated days to measure (default 30)
  --warmup D        days simulated before measuring, not counted (default 2)
  --budget MS       fail (exit code 1) when a tick costs more than MS milliseconds on average
  --json            machine-readable result
  --scenario / --seed / --start / --config / --spawn / --world / --modules   as for \`tools/cli.js run\`
`;

const best = (fn, reps = 3) => {
  let t = Infinity;
  for (let i = 0; i < reps; i++) { const a = performance.now(); fn(); t = Math.min(t, performance.now() - a); }
  return t;
};

/** Measures an existing simulation (it is advanced by warmup + days). */
export function measure(sim, { days = 30, warmupDays = 2 } = {}) {
  sim.step(Math.round(warmupDays * TICKS_PER_DAY));
  const ticks = Math.max(1, Math.round(days * TICKS_PER_DAY));
  sim.profile = {};
  let slowestDayMs = 0, ms = 0;
  for (let left = ticks; left > 0; left -= TICKS_PER_DAY) {
    const t0 = performance.now();
    sim.step(Math.min(left, TICKS_PER_DAY));
    const d = performance.now() - t0;
    ms += d;
    slowestDayMs = Math.max(slowestDayMs, d);
  }
  const profile = sim.profile;
  sim.profile = null;
  const modules = Object.keys(profile).map((id) => ({ id, ms: profile[id], msPerTick: profile[id] / ticks }))
    .sort((a, b) => b.ms - a.ms || (a.id < b.id ? -1 : 1));
  const moduleMs = modules.reduce((t, m) => t + m.ms, 0);
  let saveText = '';
  const serializeMs = best(() => { saveText = JSON.stringify(sim.serialize()); });
  const saveBytes = Buffer.byteLength(saveText);
  saveText = '';
  const cursor = createCursor(sim);
  const mem = process.memoryUsage();
  return {
    days, ticks, ms, msPerTick: ms / ticks, ticksPerSecond: ticks / Math.max(ms / 1000, 1e-9), slowestDayMs,
    moduleMs, engineMs: ms - moduleMs, modules,
    memory: { rssMb: mem.rss / 1048576, heapUsedMb: mem.heapUsed / 1048576, arrayBuffersMb: mem.arrayBuffers / 1048576 },
    saveBytes, serializeMs,
    hashMs: best(() => sim.hash()),
    snapshotMs: best(() => JSON.stringify(snapshot(sim))),
    deltaMs: best(() => JSON.stringify(delta(cursor, sim))),
    events: Object.values(sim.state.events.stats).reduce((t, s) => t + s.count, 0),
    hash: sim.hash(),
  };
}

export async function benchMain(argv) {
  const args = parseArgs(argv);
  const out = (s) => process.stdout.write(s + '\n');
  if (flag(args, 'help')) { out(BENCH_HELP); return; }
  const budgetFlag = flag(args, 'budget');
  const budget = budgetFlag === undefined ? null : numFlag(args, 'budget', BUDGET_MS_PER_TICK);
  const days = numFlag(args, 'days', 30);
  if (!(days > 0)) throw new Error('--days must be > 0');
  const t0 = performance.now();
  const built = await createSimFromArgs(args, { warn: (s) => process.stderr.write(s + '\n') });
  const setupMs = performance.now() - t0;
  const { sim, world } = built;
  const r = { world: built.worldLabel, seed: sim.state.seed, setupMs, ...measure(sim, { days, warmupDays: numFlag(args, 'warmup', 2) }) };
  const over = budget !== null && r.msPerTick > budget;
  if (over) process.exitCode = 1;
  if (flag(args, 'json')) { out(JSON.stringify({ ...r, budgetMsPerTick: budget, overBudget: over }, null, 1)); return; }
  const target = budget ?? BUDGET_MS_PER_TICK;
  const share = (ms) => `${((100 * ms) / Math.max(r.ms, 1e-9)).toFixed(1).padStart(5)} %`;
  out('Earth: Catastrophe — benchmark');
  out(`world: ${r.world} (${world.countries.length} countries, ${world.cities.length} cities) · seed ${r.seed} · modules ${sim.modules.length} · ${days} days (${fmtInt(r.ticks)} ticks) · Node ${process.version}`);
  out(`total: ${(r.ms / 1000).toFixed(2)} s → ${fmtInt(r.ticksPerSecond)} ticks/s · ${r.msPerTick.toFixed(3)} ms/tick (budget ≤ ${target} ms/tick: ${r.msPerTick <= target ? 'OK' : 'OVER'})`);
  out(`a simulated year ≈ ${((r.msPerTick * 8760) / 1000).toFixed(1)} s · slowest day ${r.slowestDayMs.toFixed(1)} ms · start-up ${(setupMs / 1000).toFixed(2)} s · events ${fmtInt(r.events)} · hash ${r.hash}`);
  if (r.modules.length) {
    out('per module (ms/tick · share):');
    for (const m of r.modules) out(`  ${m.id.padEnd(28)} ${m.msPerTick.toFixed(4).padStart(9)}  ${share(m.ms)}`);
    out(`  ${'(engine, signals, metrics)'.padEnd(28)} ${(r.engineMs / r.ticks).toFixed(4).padStart(9)}  ${share(r.engineMs)}`);
  }
  out(`memory: ${r.memory.rssMb.toFixed(0)} MB resident (heap ${r.memory.heapUsedMb.toFixed(0)} MB, typed arrays ${r.memory.arrayBuffersMb.toFixed(0)} MB)`);
  out(`save: ${(r.saveBytes / 1048576).toFixed(2)} MB in ${r.serializeMs.toFixed(1)} ms · hash ${r.hashMs.toFixed(1)} ms · bridge snapshot ${r.snapshotMs.toFixed(2)} ms · bridge delta ${r.deltaMs.toFixed(2)} ms`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  benchMain(process.argv.slice(2)).catch((err) => { process.stderr.write(`error: ${err.message}\n`); process.exit(1); });
}
