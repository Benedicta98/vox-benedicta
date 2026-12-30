/**
 * A mély modell gyökerének felépítése: üres, de érvényes szerkezet, amelyet a modulok `init` lépései töltenek ki az adatcsomagból.
 * A dokumentált kezdőállapot (ki milyen tisztséget tölt be) a start.ts dolga; itt csak a szerkezet és a méretek dőlnek el.
 */
import type { World } from '../world/types.ts';
import { DOMAINS, type UsState } from './types.ts';

const half = (): number[] => DOMAINS.map(() => 0.5);

/** Az üres gyökér. A kezdőpont kulcsa a kezdőnapból következik (pl. `us-2027-01`). */
export function buildRoot(w: World): UsState {
  const d = w.day;
  const us: UsState = {
    v: 1, on: 1, d0: d, sc: '', at: { w: d, m: d, y: d },
    env: { d, p: {}, top: ['USA-0', 'USA-1'], st: [], ap: 50, apd: [0, 0, 0, 0, 0, 0, 0], to: 0, h: [] },
    par: [], ppl: { a: {}, n: 0 },
    fed: {
      pres: { h: '', p: '', since: d }, vp: { h: '', p: '', since: d }, term: { from: d, until: d, no: 0 },
      cab: [], hou: [], del: [], sen: [], cong: { no: 0, from: d }, ctl: { h: '', s: '' }, lead: {}, com: [], msr: [], done: [],
      pol: half(), bud: { fy: 0, stt: 'ok', until: d, dl: 0, hist: [] }, sc: { j: [], doc: [], dec: [] }, pw: half(),
    },
    st: [],
    cty: { de: '', pg: '', bd: '', ex: '', sh: '', da: '', y: { bd: '', ex: '', sh: '', da: '' }, fis: '', pol: '', h: {} },
    loc: { city: [], t2: { m: '', y: '', cb: '', pg: '', fis: '' }, sd: { b: '', y: '', fis: '', ten: '' }, h: {}, refs: [] },
    el: { cal: [], races: [], nom: [], res: [], hist: [] },
    geo: { cd: { y: 0, base: 1, n: [], by: {} }, su: {}, sl: {}, cen: 0, cp: [], rd: [] },
    evo: { q: {}, shut: {}, am: [], n: 0, ru: {}, mv: [], adm: [], h: [] },
    log: { e: [], s: {} },
    pend: [],
  };
  w.us = us;
  return us;
}
