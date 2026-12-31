/**
 * Alkotmányos folytonosság a teljes modellel, napról napra: mindig van elnök vagy ügyvezető elnök; a Kongresszus a megalakulásától napokon belül szervezett; minden megüresedést betöltenek, vagy törvényes oka van a
 * betöltetlenségnek; minden naptári tétel a maga napján sorra kerül; egyetlen eljárás (ügy, per, válság, módosítás, körzetrajzolás, felvétel, népszavazás, verseny) sem áll tovább a törvényes határidejénél.
 * A második próba kényszerített megüresedésekkel (kitalált tisztségviselők halála) vizsgálja ugyanezt.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { dayOf, iso, ymd } from '../src/core/calendar.ts';
import { initUs, usLoad, validate } from '../src/usa/index.ts';
import { labStep } from '../src/usa/lab.ts';
import { setStrict } from '../src/usa/guard.ts';
import { UNKNOWN, VACANT, type OfficeKey } from '../src/usa/types.ts';
import { OF } from '../src/usa/office.ts';
import { congressStart, inaugurationDay, stRule } from '../src/usa/rules.ts';
import { electOf, holder, officesOf } from '../src/usa/seats.ts';
import { die, isFict, person } from '../src/usa/people.ts';
import { presidency } from '../src/usa/executive.ts';
import { vacancies } from '../src/usa/scotus.ts';
import { pending } from '../src/usa/local.ts';

setStrict(true);
const YEAR = 365.25;
/** Leghosszabb törvényes időtartamok napokban. A kongresszusi ügy az azt tárgyaló Kongresszussal elévül; a per a következő ülésszak végéig; a megerősítés hét évig (evolution.ts), a gyűlés kérelme tíz évig élhet. */
const MAX = { cong: 3, msr: 2 * YEAR + 2, docket: 2 * YEAR, rat: 7 * YEAR + 32, app: 10 * YEAR + 32, prop: 2 * YEAR + 2, vote: 2 * YEAR, act: 9 * YEAR, rd: 2 * YEAR, plan: 2 * YEAR + 5, crisis: 4 * YEAR + 30, vp: 420, state: 91, house: 330 };

/** Az állapot napi ellenőrzése a nap lezárása után; a hibák listája. `since`: tisztségek üresedésének első napja (a hívó tartja a napok között). */
function audit(w: World, since: Map<OfficeKey, number>): string[] {
  const us = w.us!, d = w.day, t = ymd(d), F = us.fed, out: string[] = [], bad = (s: string): void => { out.push(`${iso(d)}: ${s}`); }, age = (d0: number): number => d - d0;
  if (presidency(us) === 'vacant') bad('nincs sem elnök, sem ügyvezető elnök'); if (d >= F.term.until) bad('az elnöki ciklus lejárt, új nem kezdődött');
  if (us.el.cal.length && us.el.cal[0][0] <= d) bad('ki nem osztott naptári tétel: ' + JSON.stringify(us.el.cal[0])); if (us.nx.length && us.nx[0].d <= d) bad('elmaradt hivatalba lépés: ' + us.nx[0].of);
  // a Kongresszus: páratlan év elején, napokon belül szervezett, működő vezetéssel
  const c0 = congressStart(w, t.y % 2 ? t.y : t.y - 1); if (t.y % 2 && d >= c0 + MAX.cong && d < c0 + 40) { if (F.cong.from !== c0) bad(`a Kongresszus nem alakult meg (${iso(F.cong.from)})`); if (!F.ctl.h.length && !F.ctl.s.length) bad('egyik kamarában sincs többség'); if (F.lead.spk === undefined || F.lead.spk === VACANT) bad('nincs házelnök'); }
  if (F.msr.some((m) => m.d0 < F.cong.from)) bad('előző Kongresszusból megmaradt ügy');
  // megüresedések: kongresszusi hely a kiírt időközi vagy a rendes választásig, a többi névvel követett tisztség utóddal vagy már megválasztott betöltővel
  for (const k of ['H', 'D', 'S', 'G', 'LG', 'AG', 'SS', 'M', 'VP'] as const) for (const of of officesOf(us, k)) {
    const h = holder(us, of)!; if (h.h !== VACANT) { since.delete(of); continue; } const from = since.get(of) ?? d, n = d - from; since.set(of, from);
    if (k === 'H' || k === 'D') { const s = (k === 'H' ? F.hou : F.del).find((x) => (k === 'H' ? OF.house(x.st, x.d) : OF.del(x.st)) === of)!; if (n > 1 && s.sp === undefined && !electOf(us, of) && !lateTerm(w)) bad(`${of}: üres, kiírt választás nélkül`); if (n > MAX.house) bad(`${of}: ${n} napja üres`); }
    else if (k === 'S') { const s = F.sen.find((x) => OF.sen(x.st, x.cl) === of)!; if (n > 1 && s.sp === undefined && us.x!['elect-federal']!.ap[of] === undefined && !electOf(us, of) && !lateTerm(w)) bad(`${of}: üres, kinevezés és választás nélkül`); if (n > (stRule(w, s.st, 'sen.vac') === 's' || d - us.st[s.st].adm < 800 ? 420 : 91)) bad(`${of}: ${n} napja üres`); }
    else if (k === 'VP') { const wait = F.term.until - d < 80 || F.pres.act === 1; if (wait) since.set(of, d); else if (n > MAX.vp) bad(`alelnök: ${n} napja üres`); else if (n > 15 && !F.msr.some((m) => m.k === 'vp') && !F.done.some((m) => m.k === 'vp' && age(m.d1!) <= 15)) bad(`alelnök: ${n} napja üres, jelölés nélkül`); }
    else if (n > MAX.state) bad(`${of}: ${n} napja üres`);
  }
  for (const c of F.cab) if (c.stt === 'vac') bad(`${c.k}: kormányposzt megbízott nélkül`);
  for (const v of vacancies(w)) if (v.days > 60 && !us.x!.scotus!.nm[v.of] && F.term.until - d > 400 && v.of === `J:${Math.min(F.sc.j.length, Number(v.of.slice(2)))}`) bad(`${v.of}: ${v.days} napja üres, a jelölés el sem indult`);
  // eljárások
  for (const m of F.msr) if (m.due < d || age(m.d0) > MAX.msr) bad(`elakadt ügy: ${m.id} (${m.k}, ${m.st}, ${age(m.d0)} nap)`);
  for (const c of F.sc.doc) if (c.due <= d || age(c.d0) > MAX.docket) bad(`elakadt per: ${c.id} (${age(c.d0)} nap)`);
  const cr = us.evo.cr; if (cr && age(cr.d0) > MAX.crisis) bad(`elhúzódó válság: ${cr.k} (${age(cr.d0)} nap)`);
  for (const a of us.evo.am) if ((a.stg === 'rat' && (a.due < d || age(a.d0) > MAX.rat + 2 * YEAR)) || (a.stg === 'app' && age(a.d0) > MAX.app) || (a.stg === 'prop' && (age(a.d0) > MAX.prop || !F.msr.some((m) => m.ref === a.id)))) bad(`elakadt módosítás: ${a.id} (${a.stg}, ${age(a.d0)} nap)`);
  for (const a of us.evo.adm) if ((a.stg === 'vote' && age(a.d0) > MAX.vote) || (a.stg === 'act' && age(a.d0) > MAX.act)) bad(`elakadt felvétel: ${a.st} (${a.stg}, ${age(a.d0)} nap)`);
  for (const r of us.geo.rd) if (r.due <= d || age(r.d0) > MAX.rd) bad(`elakadt körzetrajzolás: ${r.st}/${r.k} (${age(r.d0)} nap)`); if (us.geo.nx && age(us.geo.nx.from) > 400) bad('az elfogadott beosztás nem lépett hatályba');
  for (const u of us.st) for (const b of u.bm) if (b.day <= d) bad(`elmaradt népszavazás: ${b.id}`); for (const p of pending(us)) if (p.d <= d) bad(`elmaradt helyi népszavazás: ${p.id}`);
  for (const r of us.el.races) if (r.stg !== 'done' && ((r.stg === 'rec' && r.rc!.due <= d) || (r.stg === 'run' && r.rd! <= d) || ((r.stg === 'field' || r.stg === 'gen') && r.day <= d))) bad(`elakadt verseny: ${r.id} (${r.stg})`);
  const e = us.el.ec; if (e && e.stg !== 'done' && d >= inaugurationDay(w, e.y + 1) && !us.el.cal.some((c) => c[1] === 'contingent')) bad('eldöntetlen elnökválasztás további forduló nélkül');
  for (const n of us.el.nom) if (n.stg !== 'done' && d > n.conv + 1) bad(`lezáratlan jelölés: ${n.pa} ${n.y}`); if (d - (us.geo.cen * YEAR - 1970 * YEAR) > 11.4 * YEAR) bad('elmaradt népszámlálás');
  return out;
}
/** A ciklus vége előtt keletkezett kongresszusi üresedést már a rendes választás tölti be. */
function lateTerm(w: World): boolean { const t = ymd(w.day); return t.y % 2 === 0 || (t.m === 1 && t.d < 8); }

test('huszonkét év napról napra: a hatalmi ágak folytonosak, semmilyen eljárás nem akad el', (t) => {
  const w = newGame({ seed: 'usa-cont', mode: 'observer', country: 'HUN' }); initUs(w); const us = w.us!, since = new Map<OfficeKey, number>(), end = dayOf(2049, 2, 10); let acting = 0, vac = 0, last = us.fed.cong.no; const seen = new Set<number>();
  while (w.day < end) {
    labStep(w); const e = audit(w, since); assert.deepEqual(e, []); if (presidency(us) === 'acting') acting++; vac = Math.max(vac, since.size); if (us.fed.cong.no !== last) { assert.equal(us.fed.cong.no, last + 1); last = us.fed.cong.no; seen.add(ymd(w.day).y); }
    if (ymd(w.day).d === 1 && ymd(w.day).m % 6 === 1) assert.deepEqual(validate(w), [], iso(w.day));
  }
  assert.deepEqual([...seen], [2027, 2029, 2031, 2033, 2035, 2037, 2039, 2041, 2043, 2045, 2047, 2049]); assert.equal(us.geo.cen, 2040); assert.equal(us.log.bad, 0); t.diagnostic(`ügyvezető elnök ${acting} napig; egyszerre legfeljebb ${vac} üres, névvel követett tisztség`);
});

/** Közös induló állapot 2033 márciusában (a futás egyszer készül el). */
let memo = '';
function at2033(): string { if (!memo) { const w = newGame({ seed: 'usa-cont-2', mode: 'observer', country: 'HUN' }); initUs(w); while (w.day < dayOf(2033, 3, 1)) labStep(w); memo = JSON.stringify(w); } return memo; }

test('az ellenőrzés jelzi a szándékosan elrontott állapotot, hibafajtánként (23 fajta)', () => {
  const base = at2033(), old = (w: World): number => w.day - 12 * 366;
  const L: [string, RegExp, (w: World, since: Map<OfficeKey, number>) => void][] = [
    ['nincs elnök', /nincs sem elnök/, (w) => { w.us!.fed.pres.h = ''; }], ['lejárt ciklus', /az elnöki ciklus lejárt/, (w) => { w.us!.fed.term.until = w.day; }],
    ['ki nem osztott tétel', /ki nem osztott naptári tétel/, (w) => { w.us!.el.cal.unshift([w.day, 'gen', 'x']); }], ['elmaradt beiktatás', /elmaradt hivatalba lépés/, (w) => { w.us!.nx.unshift({ d: w.day, of: 'G:OH', h: 'f1', p: 'USA-0', by: 'el', src: 'sim' }); }],
    ['meg nem alakult Kongresszus', /a Kongresszus nem alakult meg/, (w) => { w.day = dayOf(2033, 1, 20); w.us!.fed.cong.from -= 731; }], ['nincs házelnök', /nincs házelnök/, (w) => { w.day = dayOf(2033, 1, 20); delete w.us!.fed.lead.spk; }],
    ['üres képviselői hely', /üres, kiírt választás nélkül/, (w, m) => { const h = w.us!.fed.hou[7]; h.h = ''; delete h.sp; w.us!.nx = []; m.set(OF.house(h.st, h.d), w.day - 9); }], ['üres szenátori hely', /üres, kinevezés és választás nélkül/, (w, m) => { const h = w.us!.fed.sen[7]; h.h = ''; delete h.sp; m.set(OF.sen(h.st, h.cl), w.day - 9); }],
    ['üres kormányzói szék', /^.{12}G:OH: \d+ napja üres/, (w, m) => { w.us!.st[35].off.G!.h = ''; m.set('G:OH', w.day - 200); }], ['üres alelnöki tisztség', /alelnök: \d+ napja üres/, (w, m) => { w.us!.fed.vp.h = ''; w.us!.fed.msr = []; w.us!.fed.done = []; m.set('VP', w.day - 40); }],
    ['kormányposzt megbízott nélkül', /kormányposzt megbízott nélkül/, (w) => { const c = w.us!.fed.cab[2]; c.h = ''; c.stt = 'vac'; }],
    ['elakadt ügy', /elakadt ügy/, (w) => { w.us!.fed.msr.push({ id: 'mX', k: 'law', t: 'próba', by: 'USA-0', ch: 'H', wt: 0.5, d0: w.day - 9, st: 'com', due: w.day - 1, why: ['1'] }); }], ['elakadt per', /elakadt per/, (w) => { w.us!.fed.sc.doc.push({ id: 'cX', k: 'reg', t: 'próba', d0: old(w), due: w.day + 9, why: ['1'] } as never); }],
    ['elhúzódó válság', /elhúzódó válság/, (w) => { w.us!.evo.cr = { k: 'shut', d0: old(w), sev: 0.5, why: ['1'] } as never; }], ['elakadt módosítás', /elakadt módosítás/, (w) => { w.us!.evo.am.push({ id: 'amX', k: 'era', t: 'próba', d0: old(w), stg: 'rat', via: 'congress', rat: [], rej: [], due: w.day - 1, why: ['1'] }); }],
    ['elakadt felvétel', /elakadt felvétel/, (w) => { w.us!.evo.adm.push({ st: 52, d0: old(w), stg: 'act', due: w.day + 9, why: ['1'] }); }], ['elakadt rajzolás', /elakadt körzetrajzolás/, (w) => { w.us!.geo.rd.push({ st: 3, k: 'cd', d0: w.day - 9, due: w.day, a: 'L', pa: '', why: ['1'] }); }],
    ['hatályba nem lépett beosztás', /az elfogadott beosztás nem lépett hatályba/, (w) => { w.us!.geo.nx = { cd: w.us!.geo.cd, from: w.day - 500 }; }], ['elmaradt népszavazás', /elmaradt népszavazás/, (w) => { w.us!.st[3].bm.push({ id: 'bX', day: w.day } as never); }],
    ['elakadt verseny', /elakadt verseny/, (w) => { w.us!.el.races.push({ id: 'X', of: 'G:OH', lv: 'S', st: 35, u: 'st:35', day: w.day - 1, stg: 'gen', c: [] }); }], ['eldöntetlen elnökválasztás', /eldöntetlen elnökválasztás/, (w) => { const e = w.us!.el.ec!; e.stg = 'cont'; w.us!.el.cal = w.us!.el.cal.filter((c) => c[1] !== 'contingent'); }],
    ['lezáratlan jelölés', /lezáratlan jelölés/, (w) => { w.us!.el.nom.push({ y: 2032, pa: 'USA-0', stg: 'prim', c: [], cal: [], conv: w.day - 5, need: 1 } as never); }], ['elmaradt népszámlálás', /elmaradt népszámlálás/, (w) => { w.us!.geo.cen = 2020; }],
  ];
  const w0 = JSON.parse(base) as World; assert.deepEqual(audit(w0, new Map()), [], 'az ép állapot hibátlan');
  for (const [name, re, harm] of L) { const w = JSON.parse(base) as World, since = new Map<OfficeKey, number>(); harm(w, since); assert.ok(audit(w, since).some((e) => re.test(e)), `${name}: ${audit(w, since).join('; ')}`); }
});

test('kényszerített megüresedések: elnök, alelnök, házelnök, bíró, szenátor, kormányzó és miniszter halála után a rend helyreáll', () => {
  const base = at2033(), w = JSON.parse(base) as World, us = w.us!; let tried = 0;
  const go = (name: string, victims: (v: World) => string[], after: (v: World, day: number) => void): void => { const v = JSON.parse(base) as World; usLoad(v); const L = victims(v).filter((p) => isFict(p) && person(v.us!, p)?.dead === undefined); if (!L.length) return; tried++; for (const p of L) die(v, p); const day = v.day, since = new Map<OfficeKey, number>(); after(v, day); for (let i = 0; i < 260; i++) { labStep(v); assert.deepEqual(audit(v, since), [], name); } assert.deepEqual(validate(v), [], name); };
  const vp = us.fed.vp.h; go('elnök', (v) => [v.us!.fed.pres.h], (v) => { assert.equal(presidency(v.us!), 'full'); assert.equal(v.us!.fed.pres.h, vp, 'az alelnök aznap elnök lesz'); });
  go('elnök és alelnök', (v) => [v.us!.fed.vp.h, v.us!.fed.pres.h], (v) => { assert.equal(presidency(v.us!), 'acting'); assert.ok(v.us!.fed.pres.until); });
  go('az utódlási sor eleje', (v) => { const f = v.us!.fed; return [f.vp.h, f.lead.spk, f.lead.ppt, f.pres.h].filter((x) => x && x !== UNKNOWN); }, (v) => assert.notEqual(presidency(v.us!), 'vacant'));
  go('bíróság', (v) => v.us!.fed.sc.j.map((j) => j.h), () => {}); go('szenátorok', (v) => v.us!.fed.sen.filter((s) => isFict(s.h)).slice(0, 6).map((s) => s.h), () => {});
  go('képviselők', (v) => v.us!.fed.hou.filter((s) => isFict(s.h)).slice(0, 12).map((s) => s.h), () => {}); go('kormányzók', (v) => v.us!.st.map((u) => u.off.G?.h ?? '').filter(isFict).slice(0, 8), (v) => { for (const u of v.us!.st) if (u.k === 'state' && u.off.G) assert.notEqual(u.off.G.h, VACANT, u.id); });
  go('kabinet', (v) => v.us!.fed.cab.map((c) => c.h).filter(isFict), (v) => assert.ok(v.us!.fed.cab.every((c) => c.stt !== 'vac'))); assert.ok(tried >= 7, String(tried));
});
