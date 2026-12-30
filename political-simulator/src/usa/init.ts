/**
 * A mély modell gyökerének felépítése: üres, de érvényes szerkezet, amelyet a modulok `init` lépései töltenek ki az adatcsomagból.
 * A dokumentált kezdőállapot (ki milyen tisztséget tölt be a kezdőnapon) a start.ts dolga; itt csak a szerkezet dől el.
 */
import type { World } from '../world/types.ts';
import { DOMAINS, type UsState } from './types.ts';

const half = (): number[] => DOMAINS.map(() => 0.5);

/** Az üres gyökér. A `seed` a világ magjából képződik, és a világ elágaztatásakor sem változik (a lappangó személyek azonossága ezen múlik). */
export function buildRoot(w: World): UsState {
  const d = w.day;
  const us: UsState = {
    v: 2, seed: w.seed, pk: { v: 0, n: [], dig: '' }, on: 1, d0: d, at: { w: d, m: d, y: d }, sv: 0, vv: 0,
    env: { d, p: {}, top: ['USA-0', 'USA-1'], st: [], sl: [], pid: 0.8, ap: 50, apd: [0, 0, 0, 0, 0, 0, 0, 0], to: 0, V: [], T: {}, h: [] },
    par: [], ppl: { a: {}, r: {}, n: 0 },
    fed: {
      pres: { h: '', p: '', since: d }, vp: { h: '', p: '', since: d }, term: { from: d, until: d, no: 0 },
      cab: [], hou: [], del: [], sen: [], cong: { no: 0, from: d }, ctl: { h: [], s: [] }, lead: {}, com: [], msr: [], done: [],
      pol: half(), bud: { fy: 0, stt: 'ok', until: d, dl: 0, hist: [], rev: 0, out: 0, debt: 0, lim: 0 }, sc: { j: [], doc: [], dec: [] }, pw: half(),
    },
    st: [],
    cty: { de: '', ds: '', dx: '', pg: '', bd: '', ex: '', sh: '', da: '', y: { bd: '', ex: '', sh: '', da: '' }, o: { ex: '', sh: '', da: '' }, fis: '', pol: '', bs: {}, h: {} },
    loc: { city: [], t2: { m: '', y: '', o: '', cb: '', pg: '', fis: '' }, sb: { p: '', y: '', o: '', fis: '', ten: '' }, h: {}, refs: [] },
    el: { cal: [], races: [], nom: [], res: [], hist: [], bh: [] },
    geo: { cd: { y: 0, base: 1, n: [], by: {} }, cen: 0, cp: [], rd: [] },
    evo: { q: {}, shut: {}, am: [], n: 0, ru: {}, mv: [], adm: [], h: [] },
    log: { e: [], s: {}, fw: 0, fy: 0, bad: 0 },
    nx: [],
  };
  w.us = us;
  return us;
}
