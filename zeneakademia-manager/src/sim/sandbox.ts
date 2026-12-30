/**
 * Homokozó mód (a Global Political Simulator 2.0 homokozójának mintájára): a szabályos utat megkerülő beavatkozások.
 * A homokozó a világ tulajdonsága (m.sandbox): új játék indítható így, vagy egy futó játékból ág nyitható (az eredeti játék
 * és a mentései érintetlenek maradnak). Homokozón kívül minden itteni parancs elutasításra kerül.
 *
 * Elvek:
 *  – minden beavatkozás „Homokozó:” jelzéssel, külön fajtaként kerül a krónikába, így utólag is elválik a szimuláció saját
 *    eseményeitől; a beavatkozások száma a világ számlálói között is megjelenik (stats.sandbox);
 *  – a beavatkozás a világ állapotát állítja át, a szimuláció innen a rendes szabályai szerint számol tovább (a beállított érték
 *    kiindulópont, nem rögzített érték);
 *  – valós személy dokumentált álláspontja, szakmai profilja, képesség- és jellemértékei a homokozóban sem szerkeszthetők;
 *    valós személy kinevezése vagy áthívása a játékos beavatkozása, a krónika külön jelzi, hogy nem dokumentált tény;
 *  – a homokozó nem használ véletlent, ha nem adnak ki parancsot: a homokozó nélküli futások eredménye változatlan.
 */
import { clamp, hashString } from '../engine/index.ts';
import { MAJOR_HU } from './dims.ts';
import { acc, addStat, chron, inst, leaveInst, note, studentsOf, teachersOf, yearOf } from './core.ts';
import { countryName, relKey } from './context.ts';
import { opBase } from './finance.ts';
import { enact, fmtM, force, install, rectorElection } from './gov.ts';
import { EVENT_HU, fireEvent } from './events.ts';
import { deptForMajor } from './inst.ts';
import type { Command, Ctx, MWorld } from './types.ts';

interface Res { ok: boolean; msg: string }
const ok = (msg = ''): Res => ({ ok: true, msg }), no = (msg: string): Res => ({ ok: false, msg });
const has = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const r3 = (x: number): number => Math.round(x * 1000) / 1000, pt = (x: number): string => String(Math.round(x * 100));
const NOT_FACT = ' Valós személyről lévén szó: ez a játékos beavatkozása, nem dokumentált tény.';
/** A beavatkozás krónikabejegyzése; az `at` a krónika azon helye, ahová kerül (a beavatkozás által kiváltott események elé). */
function log(m: MWorld, text: string, o: { inst?: string; who?: string[]; at?: number } = {}): void {
  chron(m, 'sandbox', `Homokozó: ${text}`, { inst: o.inst, who: o.who, w: 0.7 }); addStat(m, 'sandbox');
  if (o.at !== undefined && o.at < m.chron.length - 1) m.chron.splice(o.at, 0, m.chron.pop()!);
}
/** Az országkörnyezet homokozóban állítható értékei: kulcs, megnevezés, alsó és felső határ, százalékban jelenik-e meg. */
export const CTX_FIELDS: [keyof Ctx & ('cult' | 'edu' | 'lib' | 'auton' | 'freedom' | 'open' | 'infl' | 'growth'), string, number, number, string][] = [
  ['cult', 'A kormány szándéka a kulturális kiadásokkal', -1, 1, 'takarékosság ↔ bővítés'], ['edu', 'A kormány szándéka a felsőoktatási kiadásokkal', -1, 1, 'takarékosság ↔ bővítés'],
  ['lib', 'A kormány viszonya az egyetemi önállósághoz', 0.05, 0.95, 'szoros felügyelet ↔ önállóság'], ['auton', 'Felsőoktatási autonómia', 0.03, 0.97, ''], ['freedom', 'Tudományos és kulturális szabadság', 0.03, 0.97, ''],
  ['open', 'Nemzetközi nyitottság', 0.03, 0.97, ''], ['infl', 'Infláció', -0.01, 0.4, 'éves'], ['growth', 'Gazdasági növekedés', -0.08, 0.08, 'éves'],
];
/** A homokozó parancsai. Minden művelet az `op` mezővel választható; az intézményre vonatkozók az `inst` mezőben kapják az intézményt (alapértelmezés: a kiemelt). */
export function sandboxCmd(m: MWorld, c: Command): Res {
  if (!m.sandbox) return no('Csak homokozó módban érhető el.');
  const op = String(c.op ?? '');
  if (op === 'ctx') {
    const x = m.ctx[String(c.iso)]; if (!x) return no('Nincs ilyen ország.');
    if (x.src !== 'own') return no('Összekapcsolt világban ennek az országnak az állapota a politikai szimulációból érkezik: itt nem írható át.');
    const ch: string[] = [];
    for (const [k, name, lo, hi] of CTX_FIELDS) { const v = c[k]; if (!has(v)) continue; const n = r3(clamp(v, lo, hi)); if (n === r3(x[k])) continue; const f = (q: number): string => (k === 'infl' || k === 'growth' ? `${(q * 100).toFixed(1).replace('.', ',')}%` : lo < 0 ? (q * 100 > 0 ? '+' : '') + pt(q) : pt(q)); ch.push(`${name.toLowerCase()} ${f(x[k])} → ${f(n)}`); x[k] = n; }
    if (!ch.length) return no('Nincs változás.'); log(m, `${countryName(x.iso)} – ${ch.join('; ')}.`); return ok('Beállítva. A szimuláció innen számol tovább.');
  }
  if (op === 'rel') {
    const a = m.ctx[String(c.a)], b = m.ctx[String(c.b)]; if (!a || !b || a === b || !has(c.v)) return no('Két különböző ország és egy érték kell.');
    if (a.src !== 'own' || b.src !== 'own') return no('Összekapcsolt világban az országok viszonya a politikai szimulációból érkezik: itt nem írható át.');
    const k = relKey(a.iso, b.iso), v = Math.round(clamp(c.v, -100, 100)), old = Math.round(m.rel[k] ?? 20); if (v === old) return no('Nincs változás.'); m.rel[k] = v;
    log(m, `${countryName(a.iso)} és ${countryName(b.iso)} viszonya ${old} → ${v}.`); return ok('Beállítva. A szimuláció innen számol tovább.');
  }
  const i = m.insts[String(c.inst ?? m.focus)]; if (!i || i.closed) return no('Nincs ilyen intézmény.');
  switch (op) {
    case 'inst': {
      const ch: string[] = [];
      if (has(c.prestige)) { const v = r3(clamp(c.prestige, 0.05, 0.98)); if (v !== i.prestige) { ch.push(`presztízs ${pt(i.prestige)} → ${pt(v)}`); i.prestige = v; m.rank = Object.values(m.insts).filter((x) => !x.closed).map((x): [string, number] => [x.id, x.prestige]).sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1)); } }
      // az elégedettség munkahelyi állapot, nem jellemvonás: a szimuláció is mindenkinél mozgatja (a jellem- és képességértékekhez a homokozó nem nyúl)
      if (has(c.ssat)) { const v = r3(clamp(c.ssat, 0.05, 0.95)), d = v - i.ssat; if (Math.abs(d) >= 0.001) { for (const s of studentsOf(m, i)) s.sat = clamp(s.sat + d, 0.03, 0.97); ch.push(`hallgatói elégedettség ${pt(i.ssat)} → ${pt(v)}`); i.ssat = v; } }
      if (has(c.tsat)) { const v = clamp(c.tsat, 0.05, 0.95), d = v - i.tsat, T = teachersOf(m, i); if (Math.abs(d) >= 0.001 && T.length) { for (const t of T) t.sat = clamp(t.sat + d, 0.03, 0.97); const n = r3(T.reduce((s, t) => s + t.sat, 0) / T.length); ch.push(`oktatói elégedettség ${pt(i.tsat)} → ${pt(n)}`); i.tsat = n; } }
      if (!ch.length) return no('Nincs változás.'); log(m, `${i.short} – ${ch.join(', ')}.`, { inst: i.id }); return ok('Beállítva. A szimuláció innen számol tovább.');
    }
    case 'fin': {
      const F = i.fin, base = opBase(m, i), ch: string[] = [];
      if (has(c.grant) && c.grant) { const x = r3(clamp(c.grant, -1, 5) * base); F.cash = r3(F.cash + x); if (F.cash < 0) { F.debt = r3(F.debt - F.cash); F.cash = 0; } ch.push(x > 0 ? `egyszeri támogatás: ${fmtM(x, i)}` : `egyszeri elvonás: ${fmtM(-x, i)}`); }
      if (has(c.debt)) { const x = r3(clamp(c.debt, 0, 3) * base); if (x !== r3(F.debt)) { ch.push(`adósság: ${fmtM(F.debt, i)} → ${fmtM(x, i)}`); F.debt = x; } }
      if (has(c.endow)) { const x = r3(clamp(c.endow, 0, 30) * base); if (x !== r3(F.endow)) { ch.push(`alapítványi vagyon: ${fmtM(F.endow, i)} → ${fmtM(x, i)}`); F.endow = x; } }
      if (c.austerity !== undefined) { if (c.austerity && !F.austerity) { F.austerity = yearOf(m); ch.push('megszorítás bevezetése'); } else if (!c.austerity && F.austerity) { delete F.austerity; ch.push('a megszorítás feloldása'); } }
      if (!ch.length) return no('Nincs változás.'); log(m, `${i.short} – ${ch.join('; ')}.`, { inst: i.id }); return ok('Beállítva. A szimuláció innen számol tovább.');
    }
    case 'enact': {
      const t = enact(m, i, String(c.kind), (c.data ?? {}) as Record<string, unknown>); if (!t) return no('A beavatkozás érvénytelen: a kért állapot már fennáll, vagy az adatok hibásak.');
      log(m, `${i.short} – szavazás nélkül életbe lépett: ${t}.`, { inst: i.id }); return ok(`Életbe lépett: ${t}.`);
    }
    case 'vote': {
      const pr = i.proposals.find((x) => x.id === c.id && x.state === 'open'); if (!pr) return no('Nincs ilyen nyitott javaslat.'); const pass = !!c.pass, at = m.chron.length; force(m, i, pr, pass);
      log(m, `${i.short} – a napirenden lévő javaslat szavazás nélkül ${pass ? 'életbe lépett' : 'lekerült a napirendről'}: ${pr.title}.`, { inst: i.id, who: pr.by ? [pr.by] : [], at });
      return ok(pass ? 'A javaslat életbe lépett.' : 'A javaslat lekerült a napirendről.');
    }
    case 'office': {
      const who = m.people[String(c.who)], office = String(c.office); if (!who) return no('Nincs ilyen szereplő.'); if (office !== 'rector' && office !== 'vice' && office !== 'dean' && office !== 'head') return no('Ismeretlen tisztség.');
      const t = install(m, i, office, String(c.of ?? ''), who);
      if (!t) return no('A kinevezés nem lehetséges. A kinevezett az intézmény oktatója legyen (dékánnál a kar, tanszékvezetőnél a tanszék oktatója), ne töltse be már ezt a tisztséget, és a hivatalban lévő rektor más tisztséget nem kaphat.');
      log(m, `${i.short} – kinevezés választás nélkül: ${who.name}, ${t}.${who.q ? NOT_FACT : ''}`, { inst: i.id, who: [who.id] }); return ok(`${who.name}: ${t}.`);
    }
    case 'hire': {
      const t = m.people[String(c.who)], o = inst(m, t?.inst); if (!t || t.kind !== 'teacher' || !t.t) return no('Csak oktató hívható át.'); if (o?.id === i.id) return no('Ő már itt tanít.');
      if (t.you) return no('A saját karaktered a Pályám képernyőn, pályázattal válthat intézményt.');
      if (o) { leaveInst(m, t); acc(o, 'transferOut'); } t.inst = i.id; t.dept = deptForMajor(i, t.major).id; t.t.since = m.day; t.t.load = 0; t.sat = Math.max(t.sat, 0.72); i.teachers.push(t.id); acc(i, 'transferIn'); addStat(m, 'transfers');
      note(m, t, o ? `Átigazolt: ${o.short} → ${i.short}.` : `${i.short} oktatója lett.`);
      log(m, `${t.name} (${MAJOR_HU[t.major]}) ${i.short} oktatója lett${o ? `; korábban: ${o.short}` : ''}.${t.q ? NOT_FACT : ''}`, { inst: i.id, who: [t.id] }); return ok(`${t.name} mostantól itt tanít.`);
    }
    case 'event': {
      const kind = String(c.kind), at = m.chron.length;
      if (kind === 'election') { const n = i.elections.length, next = i.nextRector; rectorElection(m, i); if (i.elections.length === n) { i.nextRector = next; return no('A választáshoz most nincs jelölt.'); } log(m, `${i.short} – rendkívüli vezetőválasztás.`, { inst: i.id, at }); return ok('A választás lezajlott: az eredmény a Szenátus képernyőn és a krónikában látható.'); }
      if (!EVENT_HU.some((e) => e[0] === kind)) return no('Ismeretlen esemény.');
      const r = fireEvent(m, i, kind); if (!r) return no('Ehhez az eseményhez most nincsenek meg a feltételek az intézményben.');
      log(m, `${i.short} – elindított esemény: ${r.title}.`, { inst: i.id, at }); return ok(r.mine ? `${r.title}: a döntés rád vár (Pályám).` : `${r.title}: az intézmény vezetése döntött, az eredmény a krónikában olvasható.`);
    }
    default: return no('Ismeretlen homokozó-művelet.');
  }
}
/**
 * Homokozó-ág: a világ egy (már lemásolt) példányát homokozóvá teszi, új azonosítóval. Az eredeti világ és a mentései érintetlenek;
 * az ág a `parent` mezőben őrzi, melyik világból nyílt.
 */
export function toSandbox(m: MWorld): void {
  if (m.sandbox) return; const old = m.id; m.parent = old; m.id = 'z' + hashString(`${old}|${m.day}|${m.seq}|${m.commands.length}|homokozo`).toString(36); m.sandbox = true;
  chron(m, 'sandbox', 'Homokozó-ág nyílt ebből az állapotból: innen a szabályokat megkerülő beavatkozások is lehetségesek. Az ágban kapott eredmény szimuláció: nem valós adat és nem előrejelzés.', { inst: m.focus, w: 0.9 });
}
