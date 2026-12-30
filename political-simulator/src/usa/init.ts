/**
 * A mély modell gyökerének felépítése: üres, de érvényes szerkezet, amelyet a modulok `init` lépései töltenek ki az adatcsomagból.
 * A dokumentált kezdőállapot (ki milyen tisztséget tölt be a kezdőnapon) a start.ts dolga; itt csak a szerkezet dől el.
 */
import type { World } from '../world/types.ts';
import { parseDay } from '../core/calendar.ts';
import { DOMAINS, type UsState, type UsStateUnit } from './types.ts';
import { fillQ } from './cols.ts';
import { encYear } from './util.ts';
import { stateUnits, unitCount } from './pack-units.ts';
import { placeCount, placeTierCount, schoolCount } from './pack-places.ts';

const half = (): number[] => DOMAINS.map(() => 0.5);

/** Egy egység váza: azonosító, jogállás, a tagállammá válás napja; minden más mező semleges alapértékkel – a tulajdonos modul tölti ki az `init` lépésében. */
function unit(usps: string, k: 'state' | 'dc' | 'terr', adm: number): UsStateUnit {
  return {
    id: usps, k, adm, ev: 0, hs: 0, pop: 0,
    off: {}, so: { p: '???', y: encYear(0).repeat(3) }, leg: [], tri: '',
    pol: half(), mood: half(),
    bud: { fy: 0, rev: 0, exp: 0, res: 0, tax: [0, 0, 0, 0], sh: [0, 0, 0] },
    eco: { g: 0, u: 0, inc: 1, mig: 0 },
    ru: {}, org: {}, ap: 50, ct: 0.5, cf: 0, bm: [], am: 0,
  };
}

/**
 * Az üres gyökér: az 56 egység váza az adatcsomag sorrendjében, és az egységenként egy-egy értéket tároló tömörített oszlopok a megfelelő hosszban, semleges alapértékkel
 * (megyék, közép- és kisvárosok, iskolakörzetek). A testületi helyek oszlopait (kamarák, megyei testületek, tanácsok, iskolaszékek) a kezdőállapot építése hozza létre.
 * A `seed` a világ magjából képződik, és a világ elágaztatásakor sem változik (a lappangó személyek azonossága ezen múlik).
 */
export function buildRoot(w: World): UsState {
  const d = w.day;
  const nc = unitCount('cty'), n2 = placeCount() - placeTierCount(1), ns = schoolCount();
  const y0 = encYear(0);
  const us: UsState = {
    v: 2, seed: w.seed, pk: { v: 0, n: [], dig: '' }, on: 1, d0: d, at: { w: d, m: d, y: d }, sv: 0, vv: 0,
    env: { d, p: {}, top: ['USA-0', 'USA-1'], st: [], sl: [], pid: 0.8, ap: 50, apd: [0, 0, 0, 0, 0, 0, 0, 0], to: 0, V: [], T: {}, h: [] },
    par: [], ppl: { a: {}, r: {}, n: 0 },
    fed: {
      pres: { h: '', p: '', since: d }, vp: { h: '', p: '', since: d }, term: { from: d, until: d, no: 0 },
      cab: [], hou: [], del: [], sen: [], cong: { no: 0, from: d }, ctl: { h: [], s: [] }, lead: {}, com: [], msr: [], done: [],
      pol: half(), bud: { fy: 0, stt: 'ok', until: d, dl: 0, hist: [], rev: 0, out: 0, debt: 0, lim: 0 }, sc: { j: [], doc: [], dec: [] }, pw: half(),
    },
    st: stateUnits().map((u) => unit(u.usps, u.kind, u.admitted ? parseDay(u.admitted) : 0)),
    cty: {
      de: fillQ('cty.de', nc, 0), ds: fillQ('cty.ds', nc, 0), dx: fillQ('cty.dx', 2 * nc, 0), pg: fillQ('cty.pg', nc, 0), bd: '?'.repeat(nc),
      ex: '?'.repeat(nc), sh: '?'.repeat(nc), da: '?'.repeat(nc),
      y: { bd: y0.repeat(nc), ex: y0.repeat(nc), sh: y0.repeat(nc), da: y0.repeat(nc) },
      o: { ex: '?'.repeat(nc), sh: '?'.repeat(nc), da: '?'.repeat(nc) },
      fis: fillQ('cty.fis', nc, 0), pol: fillQ('cty.pol', nc, 0.5), bs: {}, h: {},
    },
    loc: {
      city: [],
      t2: { m: '?'.repeat(n2), y: y0.repeat(n2), o: '?'.repeat(n2), cb: '?'.repeat(n2), pg: fillQ('t2.pg', n2, 0), fis: fillQ('t2.fis', n2, 0) },
      sb: { p: '', y: '', o: '', fis: fillQ('sb.fis', ns, 0), ten: fillQ('sb.ten', ns, 0) },
      h: {}, refs: [],
    },
    el: { cal: [], races: [], nom: [], res: [], hist: [], bh: [] },
    geo: { cd: { y: 0, base: 1, n: [], by: {} }, cen: 0, cp: [], rd: [] },
    evo: { q: {}, shut: {}, am: [], n: 0, ru: {}, mv: [], adm: [], h: [] },
    log: { e: [], s: {}, fw: 0, fy: 0, bad: 0 },
    nx: [],
  };
  w.us = us;
  return us;
}
