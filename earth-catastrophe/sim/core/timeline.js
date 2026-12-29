// Timeline: keyframes, replay (seek), branches ("what if") and comparison of runs.
//
// The engine is deterministic, so history does not need to be recorded frame by frame:
// a branch keeps sparse keyframes (full saves) plus its command log. Seeking restores the
// nearest earlier keyframe and re-simulates. A fork copies the state at a tick into a new
// branch whose future commands can differ — that is how alternative histories are compared.

import { Simulation, TICKS_PER_DAY } from './engine.js';

const DEFAULT_KEYFRAME_DAYS = 30;
const MAX_KEYFRAMES = 40;

export class Timeline {
  /**
   * @param {object} o
   * @param {Simulation} o.sim       the simulation of the first branch
   * @param {number} [o.keyframeDays] simulated days between keyframes
   */
  constructor({ sim, keyframeDays = DEFAULT_KEYFRAME_DAYS }) {
    this.world = sim.world;
    this.modules = sim.modules;
    this.keyframeTicks = Math.max(1, Math.round(keyframeDays * TICKS_PER_DAY));
    this.branches = [];
    this._nextId = 1;
    this._listeners = [];
    this.current = this._addBranch(sim, { name: 'main', parent: null, forkTick: 0 });
  }

  _addBranch(sim, { name, parent, forkTick }) {
    const branch = {
      id: this._nextId++,
      name,
      parentId: parent ? parent.id : 0,
      forkTick,
      sim,
      /** tick of the furthest state this branch has reached */
      headTick: sim.tick,
      keyframes: [{ tick: sim.tick, save: sim.serialize() }],
      /** every command issued on this branch: [{ seq, issued, tick, type, by, payload }] */
      future: [],
    };
    this.branches.push(branch);
    return branch;
  }

  /** The live simulation of the current branch. */
  get sim() {
    return this.current.sim;
  }

  branch(id) {
    return this.branches.find((b) => b.id === id) || null;
  }

  /** Called with (branch) whenever the current branch's simulation object is replaced (seek, switch, fork). */
  onChange(fn) {
    this._listeners.push(fn);
    return () => { this._listeners = this._listeners.filter((f) => f !== fn); };
  }

  _changed() {
    for (const fn of this._listeners) fn(this.current);
  }

  /** Advances the current branch by n ticks, taking keyframes on the way. */
  advance(n) {
    const b = this.current, sim = b.sim, every = this.keyframeTicks;
    let left = n;
    while (left > 0) {
      const toNext = every - (sim.tick % every);
      const run = Math.min(left, toNext);
      sim.step(run);
      left -= run;
      if (sim.tick % every === 0 && sim.tick > b.keyframes[b.keyframes.length - 1].tick) {
        b.keyframes.push({ tick: sim.tick, save: sim.serialize() });
        this._thin(b);
      }
    }
    if (sim.tick > b.headTick) b.headTick = sim.tick;
  }

  /** Keeps memory bounded: when there are too many keyframes, drop every second old one. */
  _thin(b) {
    if (b.keyframes.length <= MAX_KEYFRAMES) return;
    const keep = [];
    const n = b.keyframes.length;
    for (let i = 0; i < n; i++) {
      const recent = i >= n - 12;
      if (i === 0 || recent || i % 2 === 0) keep.push(b.keyframes[i]);
    }
    b.keyframes = keep;
  }

  /**
   * Queues a player command on the current branch. If the branch has been rewound (its
   * simulation is earlier than its head), the command changes history: by default a new
   * branch is forked first so the original run stays available for comparison.
   */
  command(type, payload, opts = {}) {
    const b = this.current;
    if (b.sim.tick < b.headTick && opts.fork !== false) {
      this.fork(opts.branchName || `${b.name} · alt ${this.branches.length}`);
    }
    const cur = this.current;
    const cmd = cur.sim.command(type, payload, opts);
    // Remember it so that a later seek (restore from an older keyframe) can re-queue it.
    cur.future.push({ seq: cmd.seq, issued: cur.sim.tick, tick: cmd.tick, type: cmd.type, by: cmd.by, payload: cmd.payload });
    return cmd;
  }

  /**
   * Moves the current branch's simulation to an earlier or later tick. Going back restores a
   * keyframe and replays; going beyond the head simply advances.
   */
  seek(tick) {
    const b = this.current;
    tick = Math.max(0, Math.floor(tick));
    if (tick === b.sim.tick) return;
    let kf = b.keyframes[0];
    for (const k of b.keyframes) if (k.tick <= tick) kf = k;
    if (tick > b.sim.tick && kf.tick <= b.sim.tick) {
      // no stored state between here and there: simulate forward
      this.advance(tick - b.sim.tick);
      return;
    }
    const sim = Simulation.restore(kf.save, { world: this.world, modules: this.modules });
    // Re-queue commands that were issued after the keyframe was taken.
    for (const c of b.future) {
      if (c.issued >= kf.tick) sim._requeue(c);
    }
    b.sim = sim;
    if (tick > sim.tick) this.advance(tick - sim.tick);
    this._changed();
  }

  /**
   * Forks the current branch at its simulation's present tick. The new branch becomes
   * current; commands queued for later ticks on the parent are not inherited.
   */
  fork(name) {
    const parent = this.current;
    const save = parent.sim.serialize();
    // Drop the parent's not-yet-applied commands: the fork decides its own future.
    const state = save.state;
    state.commands.pending = state.commands.pending.filter((c) => c.by === 'scenario');
    const sim = Simulation.restore(save, { world: this.world, modules: this.modules });
    this.current = this._addBranch(sim, { name: name || `branch ${this._nextId}`, parent, forkTick: sim.tick });
    this._changed();
    return this.current;
  }

  /** Makes another branch current. */
  switchTo(id) {
    const b = this.branch(id);
    if (!b) throw new Error(`No branch ${id}`);
    this.current = b;
    this._changed();
    return b;
  }

  /** Removes a branch (not the current one, not one with children). */
  remove(id) {
    if (this.current.id === id) throw new Error('Cannot remove the current branch');
    if (this.branches.some((b) => b.parentId === id)) throw new Error('Branch has child branches');
    this.branches = this.branches.filter((b) => b.id !== id);
  }

  /**
   * Compares global metric series across branches.
   * @param {string[]} names       metric names (see Metrics.names())
   * @param {number[]} [branchIds] default: all branches
   * @returns {{ name: string, branches: { id, name, ticks: number[], values: number[], final: number }[] }[]}
   */
  compare(names, branchIds) {
    const list = branchIds ? branchIds.map((id) => this.branch(id)).filter(Boolean) : this.branches;
    return names.map((name) => ({
      name,
      branches: list.map((b) => {
        const s = b.sim.metrics.series(name) || { ticks: [], values: [] };
        return { id: b.id, name: b.name, ticks: s.ticks, values: s.values, final: s.values.length ? s.values[s.values.length - 1] : 0 };
      }),
    }));
  }

  /** Serialises all branches (current simulation state + keyframe at fork) for a save file. */
  serialize() {
    return {
      format: 'earth-catastrophe-timeline',
      version: 1,
      currentId: this.current.id,
      keyframeTicks: this.keyframeTicks,
      branches: this.branches.map((b) => ({
        id: b.id, name: b.name, parentId: b.parentId, forkTick: b.forkTick, headTick: b.headTick,
        future: b.future,
        save: b.sim.serialize(),
      })),
    };
  }

  /** Restores a timeline saved with serialize(). Keyframes restart from the saved states. */
  static restore(data, { world, modules }) {
    if (!data || data.format !== 'earth-catastrophe-timeline') throw new Error('Not an Earth: Catastrophe timeline');
    const first = data.branches[0];
    const tl = new Timeline({
      sim: Simulation.restore(first.save, { world, modules }),
      keyframeDays: data.keyframeTicks / TICKS_PER_DAY,
    });
    Object.assign(tl.branches[0], { id: first.id, name: first.name, parentId: first.parentId, forkTick: first.forkTick, headTick: first.headTick, future: first.future || [] });
    for (let i = 1; i < data.branches.length; i++) {
      const d = data.branches[i];
      const b = tl._addBranch(Simulation.restore(d.save, { world, modules }), { name: d.name, parent: null, forkTick: d.forkTick });
      Object.assign(b, { id: d.id, parentId: d.parentId, headTick: d.headTick, future: d.future || [] });
    }
    tl._nextId = Math.max(...tl.branches.map((b) => b.id)) + 1;
    tl.current = tl.branch(data.currentId) || tl.branches[0];
    return tl;
  }
}
