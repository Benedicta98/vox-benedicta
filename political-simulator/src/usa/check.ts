/**
 * Az amerikai modell állapotának egységes ellenőrzője. `validate(w)` nem ír az állapotba; a tesztek minden lépés után, a mérőprogramok időnként hívják.
 * Minden modul a saját fájljában regisztrálja a saját szabályait (`checker`); az itt lévők a modulokon átívelő, szerkezeti szabályok.
 */
import type { World } from '../world/types.ts';
import { CAPS, type UsState } from './types.ts';
import { tally } from './cols.ts';
import { MODS, active, type Mod } from './hooks.ts';
import { isReal } from './log.ts';
import { realNameIn } from './realkeys.ts';

export type Checker = (w: World, us: UsState, bad: (msg: string) => void) => void;
const CHECKS: { id: string; fn: Checker }[] = [];
/** Szabály regisztrálása. Az azonosító `modul:szabály` alakú; kétszer nem regisztrálható. */
export function checker(id: string, fn: Checker): void {
  if (CHECKS.some((c) => c.id === id)) throw new Error('kettős ellenőrző: ' + id);
  CHECKS.push({ id, fn }); CHECKS.sort((a, b) => (a.id < b.id ? -1 : 1));
}
/** Az összes szabály futtatása; a visszaadott lista üres, ha az állapot rendben van. Legfeljebb `max` hibát gyűjt. */
export function validate(w: World, max = 40): string[] {
  const us = w.us, out: string[] = []; if (!us) return out;
  for (const c of CHECKS) {
    if (out.length >= max) break; const m = c.id.slice(0, c.id.indexOf(':')); if ((MODS as readonly string[]).includes(m) && !active(m as Mod)) continue; // elkülönített vizsgálat (hooks.ts: isolate)
    try { c.fn(w, us, (m) => { if (out.length < max) out.push(`${c.id}: ${m}`); }); } catch (e) { out.push(`${c.id}: kivétel – ${(e as Error).message}`); }
  }
  return out;
}

// ---------------------------------------------------------------- szerkezeti szabályok
/**
 * Az állapot bejárása: minden érték egyszerű JSON-érték (véges szám, szöveg, logikai érték, sima tömb vagy objektum). A nem véges szám és az `undefined` a mentésben szó nélkül
 * `null`-ra változna vagy eltűnne, a gyűjtemények (Map, tipizált tömb) üres objektummá válnának. A hibaüzenet a hely útvonalát közli.
 */
function plain(x: unknown, at: string, bad: (m: string) => void): void {
  if (x === null) { bad('null érték az állapotban: ' + at); return; }
  switch (typeof x) {
    case 'string': case 'boolean': return;
    case 'number': if (!Number.isFinite(x)) bad(`nem véges szám az állapotban (${x}): ${at}`); else if (Object.is(x, -0)) bad('negatív nulla az állapotban: ' + at); return;
    case 'object': break;
    default: bad(`nem menthető érték az állapotban (${typeof x}): ${at}`); return;
  }
  if (Array.isArray(x)) { for (let i = 0; i < x.length; i++) if (i in x) plain(x[i], `${at}[${i}]`, bad); else bad(`lyukas tömb az állapotban: ${at}[${i}]`); return; }
  const pr = Object.getPrototypeOf(x) as unknown; if (pr !== Object.prototype && pr !== null) { bad(`nem egyszerű objektum az állapotban (${(x as object).constructor?.name ?? '?'}): ${at}`); return; }
  for (const k of Object.keys(x)) plain((x as Record<string, unknown>)[k], `${at}.${k}`, bad);
}
/** A szöveg mérete UTF-8 bájtokban (a méretkorlátok bájtban értendők, az ékezetes betű két bájt; helyettesítő párnál a két fél együtt négy). */
export function bytes(s: string): number { let n = s.length; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); if (c > 0x7f) n += c > 0x7ff && (c < 0xd800 || c > 0xdfff) ? 2 : 1; } return n; }
checker('core:json', (_w, us, bad) => {
  // az állapot egyszerű JSON: mentés és visszatöltés után ugyanaz
  const s = JSON.stringify(us);
  if (JSON.stringify(JSON.parse(s)) !== s) bad('az állapot nem áll helyre változatlanul a JSON-körből');
  plain(us, 'us', bad);
  const n = bytes(s); if (n > CAPS.bytesAny) bad(`az állapot mérete ${n} bájt (korlát: ${CAPS.bytesAny})`);
});
checker('core:versions', (_w, us, bad) => {
  for (const k of ['sv', 'vv'] as const) if (!Number.isInteger(us[k]) || us[k] < 0) bad(`a számolt mutatók számlálója hibás (${k}: ${String(us[k])})`);
});
checker('core:parties', (_w, us, bad) => {
  const ids = new Set<string>(), chs = new Set<string>();
  for (const p of us.par) {
    if (ids.has(p.id)) bad('ismétlődő pártazonosító: ' + p.id); ids.add(p.id);
    if (p.end === undefined) { if (chs.has(p.ch)) bad('ismétlődő pártkód élő pártok között: ' + p.ch); chs.add(p.ch); }
    const live = p.cur.filter((c) => c.end === undefined);
    if (live.length > CAPS.currents) bad(`${p.id}: ${live.length} élő áramlat`);
    if (live.length) { let s = 0; for (const c of live) s += c.w; if (Math.abs(s - 1) > 0.02) bad(`${p.id}: az áramlatok befolyásának összege ${s.toFixed(3)}`); }
    for (const c of p.cur) if (c.head && isReal(c.head)) bad(`${p.id}/${c.id}: az áramlat vezető alakja valós személy`);
    if (p.pos.length !== 4 || p.sty.length !== 4) bad(`${p.id}: hibás irány- vagy stílusvektor`);
    for (const v of [p.pos, p.sty, ...p.cur.map((c) => c.pos)]) if (v.some((x) => !(x >= 0 && x <= 1))) bad(`${p.id}: a 0…1 tartományon kívüli irány (${v.join(', ')})`);
  }
  if (us.par.filter((p) => p.end === undefined).length > CAPS.parties) bad('túl sok élő párt');
  if (us.par.filter((p) => p.eng === 1 && p.end === undefined).length > CAPS.engParties) bad('túl sok párt a motor pártjai között');
  if (!ids.has(us.env.top[0]) || !ids.has(us.env.top[1]) || us.env.top[0] === us.env.top[1]) bad('a két országos tömb vezető pártja hibás');
});
checker('core:people', (_w, us, bad) => {
  let n = 0;
  for (const id of Object.keys(us.ppl.a)) {
    const p = us.ppl.a[id]; n++;
    if (p.id !== id || id.charCodeAt(0) !== 102) bad('hibás személyazonosító a kitalált tárban: ' + id);
    if (p.car.length > CAPS.car) bad(`${id}: ${p.car.length} pályaállomás`);
  }
  const cap = CAPS.held + CAPS.cand + CAPS.bench + CAPS.retired; if (n > cap) bad(`${n} tárolt kitalált személy (korlát: ${cap})`);
  for (const id of Object.keys(us.ppl.r)) {
    if (!isReal(id)) bad('hibás azonosító a valós pályacsonkok között: ' + id);
    for (const s of us.ppl.r[id].car) if (!'ERDPTXS'.includes(s[1])) bad(`${id}: valós személynél nem megengedett pályaállomás (${s[1]})`);
  }
});
checker('core:chambers', (_w, us, bad) => {
  us.st.forEach((u) => u.leg.forEach((ch) => {
    const k = `${u.id}/${ch.k}`;
    if (ch.p.length !== ch.n || ch.y.length !== 2 * ch.n || ch.o.length !== ch.n || ch.c.length !== ch.n || ch.r.length !== ch.n) bad(`${k}: az oszlopok hossza nem egyezik a helyek számával (${ch.n})`);
    const t = tally(us, ch.p); let s = t.ind + t.np + t.vacant + t.unknown; for (const id of Object.keys(t.seats)) s += t.seats[id];
    if (s !== ch.n || t.none) bad(`${k}: a helyek összege ${s}, a kamara mérete ${ch.n}`);
    for (const seat of Object.keys(ch.h)) if (isReal(ch.h[Number(seat)]) && ch.c[Number(seat)] !== '.') bad(`${k}: valós tag áramlatba sorolva (hely ${seat})`);
  }));
});
checker('core:log', (_w, us, bad) => {
  if (us.log.bad > 0) bad(`a tartalmi őr ${us.log.bad} bejegyzést tartott vissza`);
  const n: Record<string, number> = { F: 0, S: 0, L: 0 };
  for (const e of us.log.e) {
    n[e.lv]++;
    if (e.a) for (const pid of e.a) if (pid && isReal(pid) && !/^\{p0\} [^{}]*\{o0\}[^{}]*\.$/.test(e.t)) bad('valós személyt megnevező bejegyzés nem rögzített sablonból: ' + e.t);
    for (const s of [e.t, ...e.why, ...(e.fx ?? [])]) { const n = realNameIn(s); if (n) bad(`valós név a bejegyzés szövegében: ${n}`); }
    if (!e.why.length && e.src === 'sim') bad('ok nélküli szimulált bejegyzés: ' + e.t);
  }
  if (n.F > CAPS.logF + 40 || n.S > CAPS.logS + 40 || n.L > CAPS.logL + 40) bad(`a napló túlnőtt: ${n.F}/${n.S}/${n.L}`);
});
checker('core:calendar', (w, us, bad) => {
  const c = us.el.cal;
  if (c.length > CAPS.cal) bad(`${c.length} naptári tétel`);
  for (let i = 0; i < c.length; i++) {
    if (c[i][0] < w.day) { bad('múltbeli naptári tétel: ' + JSON.stringify(c[i])); break; }
    if (i && c[i][0] < c[i - 1][0]) { bad('a naptár nem rendezett: ' + JSON.stringify(c[i])); break; }
  }
});
