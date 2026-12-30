/**
 * A játékos: szerepek a hallgatótól a rektorig, pályázatok, javaslatok, szavazás, saját módszer, intézményváltás, intézményalapítás.
 * A játékos karaktere generált szereplő, ugyanazokkal a szabályokkal, mint bárki más; a parancsai naplózódnak (m.commands),
 * így egy játék visszajátszható. Megfigyelő módban a rendszer magától él, és a kiemelt intézmény váltható.
 *
 * A megfigyelő mód játék közben bármikor be- és kikapcsolható:
 *  – karakterrel: a karakter megmarad, de a gép viszi (m.mode = 'observer'); kikapcsoláskor a játékos ott folytatja, ahová a gép vitte;
 *  – karakter nélkül: a játékos beléphet új, generált szereplővel (bármelyik intézménybe, bármelyik szerepben), vagy átvehet egy
 *    meglévő generált szereplőt; valós személy nem vehető át;
 *  – a karakter el is engedhető: ezután a szimuláció közönséges szereplője.
 */
import { clamp } from '../engine/index.ts';
import { MAJOR_HU, NPD, PATH, PATHS, PD, PROG_YEARS, SK, TR, c01, type Major, type Prog } from './dims.ts';
import { ageOf, chron, deptOf, fit, inst, leaveInst, liveDepts, note, posOf, prefOf, rngOf, teachersOf, yearOf, acc, addStat } from './core.ts';
import { makeMethod } from './methods.ts';
import { assignTeachers, audition, examScore, type Grad } from './edu.ts';
import { pathFit } from './career.ts';
import { appoint, contest, decide, levelOf, propose, votersOf } from './gov.ts';
import { appeal, toTeacher } from './staff.ts';
import { compose, foundEnsemble } from './arts.ts';
import { decideEvent } from './events.ts';
import { canFound, foundInst, setDetail, setFocus, type FoundOpts } from './found.ts';
import { deptForMajor } from './inst.ts';
import { makeStudent, makeTeacher } from './people.ts';
import { relation } from './context.ts';
import { sandboxCmd } from './sandbox.ts';
import type { Command, Decision, Inst, MWorld, P, Player } from './types.ts';

export type Role = 'observer' | 'student' | 'teacher' | 'head' | 'dean' | 'vice' | 'rector';
export const ROLE_HU: Record<Role, string> = { observer: 'Megfigyelő', student: 'Hallgató', teacher: 'Oktató', head: 'Tanszékvezető', dean: 'Dékán', vice: 'Rektorhelyettes', rector: 'Rektor' };
export interface Res { ok: boolean; msg: string }
const ok = (msg = ''): Res => ({ ok: true, msg }), no = (msg: string): Res => ({ ok: false, msg });
const num = (x: unknown, d = 0): number => (typeof x === 'number' && Number.isFinite(x) ? x : d);
export const me = (m: MWorld): P | undefined => (m.player ? m.people[m.player.id] : undefined);
/** A játékos pillanatnyi szerepe az állapotából. */
export function roleOf(m: MWorld): Role { const p = me(m); if (!p) return 'observer'; if (p.kind === 'student') return 'student'; if (p.kind !== 'teacher') return 'observer'; return p.t!.office ?? 'teacher'; }
const say = (pl: Player, m: MWorld, text: string): void => { pl.log.push({ day: m.day, text }); if (pl.log.length > 240) pl.log.splice(0, pl.log.length - 240); };

/**
 * A játékos karakterének létrehozása a választott szerepben: a kezdéskor, vagy (late) játék közben, a megfigyelő módból belépve.
 * A tisztségben kezdő játékos a hivatalban lévő helyére lép: ez a játék feltétele, nem dokumentált tény.
 */
export function makePlayer(m: MWorld, i: Inst, role: Role, o: { name?: string; sex?: 0 | 1; major?: Major; late?: boolean }): P | null {
  if (role === 'observer') return null; const r = rngOf(m, 'player'), y = yearOf(m), major = (o.major ?? 'piano') as Major, d = deptForMajor(i, major); let p: P;
  if (role === 'student') { p = makeStudent(m, r, i, major, 'BA', y, i.iso); p.talent = Math.max(p.talent, 0.72); p.dept = d.id; p.s!.schol = 0.5; i.students.push(p.id); }
  else {
    const age = role === 'teacher' ? 33 : role === 'head' ? 44 : role === 'dean' ? 48 : role === 'vice' ? 50 : 53; p = makeTeacher(m, r, i, major, y, i.iso, age, d.pos, 0.08); p.dept = d.id; p.talent = Math.max(p.talent, 0.75); p.sk[SK.lead] = Math.max(p.sk[SK.lead], role === 'teacher' ? 0.4 : 0.6); p.sk[SK.ped] = Math.max(p.sk[SK.ped], 0.6);
    p.t!.rank = role === 'teacher' ? 1 : role === 'head' ? 2 : 3; p.t!.since = m.day - 365 * (age - 30); p.fame = Math.max(p.fame, role === 'teacher' ? 0.12 : role === 'rector' ? 0.4 : 0.28); i.teachers.push(p.id);
    const out = (q: P | undefined): void => { if (q?.t) { delete q.t.office; delete q.t.of; } }, set = (office: 'rector' | 'vice' | 'dean' | 'head', of?: string): void => { p.t!.office = office; if (of) p.t!.of = of; p.t!.senator = true; if (!i.senate.includes(p.id)) i.senate.push(p.id); };
    if (role === 'head') { out(m.people[d.head ?? '']); d.head = p.id; set('head', d.id); }
    else if (role === 'dean') { out(m.people[i.deans[d.fac] ?? '']); i.deans[d.fac] = p.id; set('dean', d.fac); }
    else if (role === 'vice') { out(m.people[i.vices.edu ?? '']); i.vices.edu = p.id; set('vice', 'edu'); }
    else if (role === 'rector') { const old = m.people[i.rector ?? '']; out(old); i.rector = p.id; i.rectorSince = m.day; i.rectorTerms = 1; set('rector'); if (old) chron(m, 'lead', `${o.late ? 'A játékos belépése: mostantól' : 'Kezdőfeltétel: ebben a játékban'} ${i.short} rektori székében a játékos karaktere, ${o.name?.trim() || p.name} ül; ${old.name} professzorként folytatja.`, { inst: i.id, who: [p.id, old.id], w: 0.6 }); }
  }
  if (o.name?.trim()) p.name = o.name.trim().slice(0, 40); if (o.sex === 0 || o.sex === 1) p.sex = o.sex; p.you = true;
  m.player = newPlayer(p.id); m.mode = 'play';
  say(m.player, m, `${ROLE_HU[role]}ként ${o.late ? 'lépsz be' : 'kezdesz'}: ${i.name}, ${MAJOR_HU[major]}.`); return p;
}
/** Havi lépés: cselekvési pontok; játék módban a kiemelt intézmény a játékossal tart (megfigyelő módban szabadon választható). */
export function playerMonth(m: MWorld): void {
  const pl = m.player, p = me(m); if (!pl || !p) return; pl.actions = 3;
  if (m.mode === 'play' && p.inst && p.inst !== m.focus && m.insts[p.inst] && !m.insts[p.inst].closed) setFocus(m, p.inst);
  pl.apps = pl.apps.filter((a) => m.day - a.day < 365 * 2);
}
/** A diploma után a játékos maga dönt a folytatásról (a gép addig a legjobban illő pályát jelöli ki). */
export function afterGraduation(m: MWorld, grads: Grad[]): void {
  const pl = m.player, p = me(m); if (!pl || !p || pl.auto) return; const g = grads.find((x) => x.p.id === p.id); if (!g || !p.a) return;
  const paths = PATHS.filter((d) => d.id !== 'left' && (!d.majors || d.majors.includes(p.major)) && !(d.not ?? []).includes(p.major)).sort((a, b) => pathFit(p, b) - pathFit(p, a)).slice(0, 5);
  const opts = [...(g.deg !== 'DLA' && (g.deg === 'BA' || yearOf(m) >= 1990) ? [{ id: 'cont', label: g.deg === 'BA' ? 'Mesterképzésre jelentkezem ugyanitt' : 'Doktori képzésre jelentkezem ugyanitt', hint: 'A felvétel a diplomakoncerted eredményén múlik.' }] : []), ...paths.map((d) => ({ id: 'path:' + d.id, label: `Pályára lépek: ${d.name}`, hint: `Illeszkedés: ${Math.round(clamp(pathFit(p, d) * 100, 0, 99))}` })), { id: 'job', label: 'Tanársegédi állásra pályázom az intézményemben', hint: 'Pedagógiai készség és zenei képesség kell hozzá.' }];
  pl.inbox.push({ id: 'g' + m.seq++, day: m.day, due: m.day + 60, inst: g.inst.id, kind: 'grad', title: 'Diploma után', body: `Megszerezted a diplomádat (${g.inst.name}). Merre tovább? A pálya később is váltható, és más intézménybe is jelentkezhetsz.`, options: opts, data: { deg: g.deg, score: g.score } });
}
function reenroll(m: MWorld, p: P, i: Inst, prog: Prog): void {
  if (p.inst) leaveInst(m, p); p.kind = 'student'; delete p.a; delete p.t; p.inst = i.id; p.dept = deptForMajor(i, p.major).id;
  p.s = { prog, year: 1, since: m.day, teacher: null, credits: 0, gpa: 4, fee: p.home !== i.iso, schol: p.home !== i.iso ? 0 : 0.4, stress: 0.3, comps: p.s?.comps ?? 0, concerts: p.s?.concerts ?? 0, works: p.s?.works ?? 0, rep: 0 };
  i.students.push(p.id); note(m, p, `Felvették: ${i.short}, ${prog === 'MA' ? 'mesterképzés' : prog === 'DLA' ? 'doktori képzés' : 'alapképzés'}.`);
}
function gradDecision(m: MWorld, pl: Player, p: P, d: Decision, opt: string): Res {
  const i = m.insts[d.inst];
  if (opt === 'cont') { if (!i || i.closed) return no('Az intézmény megszűnt.'); const deg = String(d.data.deg); if (num(d.data.score) < i.pol.adm.thr + 0.08) { say(pl, m, 'A továbbtanuláshoz a diplomakoncerted eredménye kevés volt; a pályád a kijelölt úton folytatódik.'); return ok('Nem vettek fel.'); } reenroll(m, p, i, deg === 'BA' ? 'MA' : 'DLA'); say(pl, m, 'Felvettek a következő képzési szintre.'); return ok('Felvettek.'); }
  if (opt === 'job') return applyJob(m, pl, p, i);
  if (opt.startsWith('path:') && p.a) { const id = opt.slice(5); if (PATH[id]) { p.a.path = id; p.a.since = m.day; say(pl, m, `Pályát választottál: ${PATH[id].name}.`); note(m, p, `Pályakezdés: ${PATH[id].name}.`); } }
  return ok();
}
/** Állásra jelentkezés (végzettként vagy más intézmény oktatójaként): a felkészültség, az ismertség és a tanszék vonalához való közelség dönt. */
function applyJob(m: MWorld, pl: Player, p: P, i: Inst | undefined): Res {
  if (!i || i.closed) return no('Nincs ilyen intézmény.'); if (p.kind === 'student') return no('Előbb fejezd be a tanulmányaidat.'); if (p.inst === i.id && p.kind === 'teacher') return no('Már itt tanítasz.');
  if (pl.apps.some((a) => a.kind === 'job' && a.inst === i.id && m.day - a.day < 300)) return no('Ide egy éven belül már pályáztál.'); pl.apps.push({ kind: 'job', inst: i.id, day: m.day });
  if (i.fin.austerity) { say(pl, m, `${i.short}: megszorítás miatt nem vesznek fel új oktatót.`); return ok('Felvételi stop van.'); }
  const d = deptForMajor(i, p.major), head = m.people[d.head ?? ''], hp = head ? posOf(m, head) : d.pos, pos = p.pos ?? [...prefOf(p), 0.5, 0.5, 0.5, 0.5, 0.5];
  const q = 0.4 * (0.5 * p.sk[SK.ped] + 0.5 * p.sk[SK.mus]) + 0.25 * p.fame + 0.3 * fit(pos, hp) + 0.05 * (p.a?.success ?? 0.5), need = 0.4 + 0.22 * i.prestige;
  if (q < need) { say(pl, m, `${i.short} nem vett fel oktatónak (${Math.round(q * 100)} pont, a küszöb ${Math.round(need * 100)}). A pedagógiai készség, a zenei képesség, az ismertség és a tanszék vonalához való közelség számít.`); return ok('Elutasítottak.'); }
  const from = inst(m, p.inst); if (p.kind === 'teacher' && from) { leaveInst(m, p); p.inst = i.id; p.dept = d.id; p.t!.since = m.day; p.t!.load = 0; i.teachers.push(p.id); acc(from, 'transferOut'); acc(i, 'transferIn'); addStat(m, 'transfers'); note(m, p, `Átigazolt: ${from.short} → ${i.short}.`); }
  else toTeacher(m, p, i, d);
  say(pl, m, `Felvettek: ${i.name}, ${d.name}.`); chron(m, 'career', `${p.name} ${i.short} oktatója lett (${d.name}).`, { inst: i.id, who: [p.id], w: 0.45 }); if (i.id !== m.focus) setFocus(m, i.id); return ok('Felvettek.');
}
function applyAdmission(m: MWorld, pl: Player, p: P, i: Inst | undefined): Res {
  if (!i || i.closed) return no('Nincs ilyen intézmény.'); if (p.kind === 'teacher') return no('Oktatóként nem jelentkezhetsz hallgatónak.'); if (p.inst === i.id) return no('Már itt tanulsz.');
  if (pl.apps.some((a) => a.kind === 'admission' && a.inst === i.id && m.day - a.day < 300)) return no('Ide egy éven belül már jelentkeztél.'); pl.apps.push({ kind: 'admission', inst: i.id, day: m.day });
  if (relation(m, p.home, i.iso) < -40) return ok('A két ország viszonya miatt most nem fogadnak jelentkezőt.');
  const sc = audition(i, p); if (sc < i.pol.adm.thr) { say(pl, m, `${i.short}: a felvételin ${Math.round(sc * 100)} pontot értél el, a ponthatár ${Math.round(i.pol.adm.thr * 100)}.`); return ok('Nem vettek fel.'); }
  const prog: Prog = p.s ? p.s.prog : p.a?.deg === 'BA' ? 'MA' : p.a?.deg === 'MA' ? 'DLA' : 'BA'; const old = inst(m, p.inst); reenroll(m, p, i, p.a?.deg === 'DLA' ? 'DLA' : prog); if (old) { acc(old, 'mobOut'); acc(i, 'mobIn'); addStat(m, 'mobility'); }
  say(pl, m, `Felvettek: ${i.name}.`); if (i.id !== m.focus) setFocus(m, i.id); return ok('Felvettek.');
}
/** A játékos parancsainak végrehajtása. Minden sikeres parancs naplózódik. */
export function exec(m: MWorld, c: Command): Res {
  const res = run(m, c); if (res.ok) { m.commands.push({ day: m.day, c }); if (m.commands.length > 4000) m.commands.splice(0, m.commands.length - 4000); } return res;
}
const newPlayer = (id: string): Player => ({ id, log: [], inbox: [], actions: 3, focus: [0.4, 0.15, 0.15, 0.15, 0.15], apps: [], auto: false });
const JOIN_ROLES: Role[] = ['student', 'teacher', 'head', 'dean', 'vice', 'rector'];
/** Átvehető-e egy szereplő a játékos karakterének: csak generált szereplő, aki a szimuláció élő tagja (hallgató, oktató vagy végzett). */
export const canTake = (p: P | undefined): boolean => !!p && !p.q && !p.you && (p.kind === 'student' || p.kind === 'teacher' || p.kind === 'alum');
/** A megfigyelő mód be- és kikapcsolása, belépés a játékba, a karakter elengedése. Ezek a parancsok bármikor kiadhatók. */
function modeCmd(m: MWorld, c: Command): Res {
  const pl = m.player, p = me(m), live = (id: string | null | undefined): Inst | undefined => { const i = m.insts[id ?? '']; return i && !i.closed ? i : undefined; };
  switch (c.k) {
    case 'observe': {
      if (!pl || !p) return no(c.on ? 'Nincs karaktered: a világot már megfigyelőként követed.' : 'Nincs karaktered, akihez visszatérhetnél: lépj be a játékba egy szereplővel.');
      if (c.on) {
        if (m.mode === 'observer') return ok(); pl.was = pl.auto; pl.auto = true; m.mode = 'observer'; for (const i of Object.values(m.insts)) for (const pr of i.proposals) if (pr.mine) delete pr.mine;
        say(pl, m, 'Megfigyelő módba váltottál: a karakteredet a gép viszi.'); return ok('Megfigyelő mód: a karakteredet a gép viszi, amíg vissza nem térsz hozzá.');
      }
      if (m.mode === 'play') return ok(); m.mode = 'play'; pl.auto = pl.was ?? false; delete pl.was; pl.actions = Math.max(pl.actions, 1);
      if (live(p.inst) && p.inst !== m.focus) setFocus(m, p.inst!);
      say(pl, m, 'Visszatértél a karakteredhez.'); return ok(`Visszatértél a karakteredhez: ${p.name}.`);
    }
    case 'release': {
      if (!pl || !p) return no('Nincs karaktered.'); delete p.you; m.player = null; m.mode = 'observer'; for (const i of Object.values(m.insts)) for (const pr of i.proposals) if (pr.mine) delete pr.mine;
      note(m, p, 'A játékos elengedte: mostantól a szimuláció szereplője.'); return ok(`Elengedted a karakteredet: ${p.name} mostantól a szimuláció szereplője. Megfigyelő módban vagy.`);
    }
    case 'join': {
      if (pl) return no('Már van karaktered: térj vissza hozzá, vagy előbb engedd el.'); const i = live(String(c.inst ?? m.focus)), role = String(c.role) as Role;
      if (!i) return no('Nincs ilyen intézmény.'); if (!JOIN_ROLES.includes(role)) return no('Ismeretlen szerep.');
      if (i.id !== m.focus) setFocus(m, i.id);
      const q = makePlayer(m, i, role, { name: typeof c.name === 'string' ? c.name : '', sex: c.sex === 0 ? 0 : c.sex === 1 ? 1 : undefined, major: (typeof c.major === 'string' && c.major in MAJOR_HU ? c.major : 'piano') as Major, late: true });
      if (!q) return no('A belépés nem sikerült.'); assignTeachers(m, i); return ok(`Beléptél a játékba: ${q.name}, ${ROLE_HU[role].toLowerCase()} (${i.short}).`);
    }
    case 'take': {
      if (pl) return no('Már van karaktered: térj vissza hozzá, vagy előbb engedd el.'); const q = m.people[String(c.who)]; if (!q) return no('Nincs ilyen szereplő.');
      if (q.q) return no('Valós személy nem vehető át: a játékos karaktere mindig generált szereplő.'); if (!canTake(q)) return no('Ez a szereplő nem vehető át.');
      q.you = true; m.player = newPlayer(q.id); m.mode = 'play'; if (live(q.inst) && q.inst !== m.focus) setFocus(m, q.inst!);
      say(m.player, m, `Átvetted a szereplő irányítását: ${q.name}.`); note(m, q, 'Mostantól a játékos irányítja.'); return ok(`Mostantól vele játszol: ${q.name}.`);
    }
    default: return no('Ismeretlen parancs.');
  }
}
function run(m: MWorld, c: Command): Res {
  const pl = m.player, p = me(m), i = inst(m, p?.inst);
  if (c.k === 'watch') { if (pl && p?.inst && m.mode === 'play') return no('Játék közben a kiemelt intézmény a karaktereddel tart.'); const t = m.insts[String(c.inst)]; if (!t || t.closed) return no('Nincs ilyen intézmény.'); setFocus(m, t.id); return ok(); }
  if (c.k === 'events') { m.settings.events = clamp(num(c.v, 1), 0.25, 3); return ok(); }
  if (c.k === 'pause') { m.settings.pause = !!c.on; return ok(); }
  if (c.k === 'sandbox') return sandboxCmd(m, c);
  if (c.k === 'observe' || c.k === 'release' || c.k === 'join' || c.k === 'take') return modeCmd(m, c);
  if (!pl || !p) return no('Megfigyelő módban nincs játékos karakter.');
  if (m.mode === 'observer') return no('Megfigyelő módban a karakteredet a gép viszi. Kapcsold ki a megfigyelő módot, ha magad akarsz dönteni.');
  switch (c.k) {
    case 'auto': pl.auto = !!c.on; return ok(pl.auto ? 'A hétköznapi döntéseket a gép viszi.' : 'Magad döntesz.');
    case 'focus': { if (!Array.isArray(c.v) || c.v.length !== 5) return no('Öt arány kell.'); const v = (c.v as unknown[]).map((x) => Math.max(0.02, num(x))), s = v.reduce((a, b) => a + b, 0); pl.focus = v.map((x) => Math.round((x / s) * 100) / 100); return ok(); }
    case 'decide': { const d = pl.inbox.find((x) => x.id === c.id); if (!d) return no('Nincs ilyen ügy.'); if (d.kind === 'grad') { if (!d.options.some((o) => o.id === c.opt)) return no('Nincs ilyen lehetőség.'); pl.inbox.splice(pl.inbox.indexOf(d), 1); return gradDecision(m, pl, p, d, String(c.opt)); } return decideEvent(m, d.id, String(c.opt)) ? ok() : no('Nincs ilyen lehetőség.'); }
    case 'vote': { if (!i) return no('Nem tartozol intézményhez.'); const pr = i.proposals.find((x) => x.id === c.id && x.state === 'open'); if (!pr) return no('Nincs ilyen nyitott javaslat.'); if (!votersOf(m, i, pr).some((v) => v.id === p.id)) return no('Ebben a kérdésben nincs szavazati jogod.');
      (pr.roll ??= {})[p.id] = num(c.v) > 0 ? 1 : num(c.v) < 0 ? -1 : 0; if (pr.level === 'rector' && i.rector === p.id) { pr.due = m.day; decide(m, i, pr); } return ok('A szavazatodat rögzítettük.'); }
    case 'propose': { if (!i || p.kind === 'alum') return no('Javaslatot az intézményed tagjaként tehetsz.'); const kind = String(c.kind), data = (c.data ?? {}) as Record<string, unknown>, lv = levelOf(kind), sen = i.senate.includes(p.id) || !!p.t?.office;
      if (lv === 'dept') { if (p.t?.office !== 'head' && i.rector !== p.id) return no('Tanszéki ügyben a tanszékvezető tehet javaslatot.'); if (p.t?.office === 'head') data.dept = p.dept; }
      else if (lv === 'rector') { if (i.rector !== p.id && p.t?.office !== 'vice') return no('Ebben a kérdésben a rektor dönt; javaslatot a rektor vagy a helyettese tehet.'); }
      else if (!sen) return no('Szenátusi javaslatot a szenátus tagja tehet.');
      const pr = propose(m, i, kind, data, p, lv === 'senate' ? 30 : 21); if (!pr) return no('A javaslat érvénytelen, vagy ugyanilyen már napirenden van.'); (pr.roll ??= {})[p.id] = 1; delete pr.mine;
      if (lv === 'rector' && i.rector === p.id) { pr.due = m.day; decide(m, i, pr); return ok('Rektori hatáskörben döntöttél.'); } return ok(`A javaslat napirendre került; szavazás ${pr.due - m.day} nap múlva.`); }
    case 'apply': { const kind = String(c.kind), t = c.inst ? m.insts[String(c.inst)] : i;
      if (kind === 'job') return applyJob(m, pl, p, t); if (kind === 'admission') return applyAdmission(m, pl, p, t);
      if (p.kind !== 'teacher' || !p.t) return no('Vezetői tisztségre oktatóként pályázhatsz.');
      if (kind === 'rector') { if (!t || t.closed) return no('Nincs ilyen intézmény.'); if (t.id !== p.inst) return no('Rektornak a saját intézményedben indulhatsz; előbb pályázz oda oktatónak.'); if (p.t.rank < 2) return no('Rektornak legalább docensként indulhatsz.'); if (!pl.apps.some((a) => a.kind === 'rector' && a.inst === t.id)) pl.apps.push({ kind: 'rector', inst: t.id, day: m.day }); return ok(`Jelöltként indulsz a következő rektorválasztáson (${Math.max(0, Math.round((t.nextRector - m.day) / 30))} hónap múlva).`); }
      if (kind === 'head' || kind === 'dean') { if (!i) return no('Nem tartozol intézményhez.'); const of = kind === 'head' ? p.dept ?? '' : deptOf(i, p.dept)?.fac ?? ''; if (pl.apps.some((a) => a.kind === kind && a.of === of && m.day - a.day < 365 * 2)) return no('Erre a tisztségre két éven belül már pályáztál.'); const r = contest(m, i, kind, of, p); if (!r.ok) return no(r.text); pl.apps.push({ kind, inst: i.id, of, day: m.day }); say(pl, m, r.text); return ok(r.text); }
      return no('Ismeretlen pályázat.'); }
    case 'teacher': { if (!i || !p.s) return no('Tanárt hallgatóként választhatsz.'); const t = m.people[String(c.id)]; if (!t || t.inst !== i.id || t.kind !== 'teacher') return no('Ő nem tanít az intézményedben.'); const old = m.people[p.s.teacher ?? '']; if (old?.t) old.t.load = Math.max(0, old.t.load - 1); p.s.teacher = t.id; t.t!.load++; (p.masters ??= []).includes(t.id) || p.masters.push(t.id); if (p.masters.length > 3) p.masters.shift(); say(pl, m, `Új tanárod: ${t.name}.`); return ok(); }
    case 'exchange': { if (!i || !p.s) return no('Részképzésre hallgatóként mehetsz.'); const o = m.insts[String(c.inst)]; if (!o || !i.partners.some((x) => x.with === o.id)) return no('Csak partnerintézménybe mehetsz.'); if (p.s.exch) return no('Már részképzésen vagy.'); if (i.pol.exch <= 0) return no('Az intézményed szabályzata most nem enged részképzést.'); p.s.exch = { at: o.id, until: m.day + 150 }; acc(i, 'exchOut'); acc(o, 'exchIn'); addStat(m, 'exchanges'); say(pl, m, `Egy félévre ${o.name} vendéghallgatója leszel.`); return ok(); }
    case 'method.new': { if (p.kind !== 'teacher') return no('Módszert oktatóként dolgozhatsz ki.'); if (!Array.isArray(c.pos) || c.pos.length < 6) return no('A módszer hat jellemzője kell.'); const name = String(c.name ?? '').trim(); if (name.length < 3) return no('Adj nevet a módszernek.'); if (Object.values(m.methods).some((x) => x.name === name)) return no('Ilyen nevű módszer már van.');
      const x = makeMethod(m, name, (c.pos as unknown[]).map((v) => num(v, 0.5)), p, yearOf(m), String(c.desc ?? '')); if (x.need > p.sk[SK.ped] + 0.15) say(pl, m, `Figyelem: a(z) ${x.name} több pedagógiai felkészültséget kíván (${Math.round(x.need * 100)}), mint amennyid van (${Math.round(p.sk[SK.ped] * 100)}).`);
      p.t!.method = x.id; p.t!.mexp = 0; note(m, p, `Új módszert dolgozott ki: ${x.name}.`); chron(m, 'reform', `${p.name} új tanítási módszert dolgozott ki: ${x.name}.`, { inst: p.inst ?? undefined, who: [p.id], w: 0.55 }); addStat(m, 'methods'); return ok(`Létrejött: ${x.name}. Mostantól ezzel tanítasz; intézményi bevezetését a szenátusnál kezdeményezheted.`); }
    case 'method.use': { if (p.kind !== 'teacher') return no('Módszert oktatóként választhatsz.'); const x = m.methods[String(c.id)]; if (!x) return no('Nincs ilyen módszer.'); if (p.t!.method !== x.id) { p.t!.method = x.id; p.t!.mexp = 0; note(m, p, `Új módszerre tért át: ${x.name}.`); } return ok(); }
    case 'program': { if (!Array.isArray(c.pos) || c.pos.length !== NPD) return no('Tíz érték kell.'); p.pos = (c.pos as unknown[]).map((v) => Math.round(c01(num(v, 0.5)) * 1000) / 1000); return ok('A programod frissült.'); }
    case 'act': { if (pl.actions <= 0) return no('Ebben a hónapban nincs több cselekvési pontod.'); const r = rngOf(m, 'player'), what = String(c.what); let msg = '';
      if (what === 'concert') { const q = examScore(p) + r.n(0, 0.04); p.fame = clamp(p.fame + 0.012 * Math.max(0, q - 0.5), 0, 1); p.sk[SK.net] = clamp(p.sk[SK.net] + 0.006, 0, 0.97); if (p.s) { p.s.concerts++; p.s.stress = Math.min(0.95, p.s.stress + 0.03); } if (p.t) p.t.concerts++; if (i) acc(i, 'concerts'); msg = q > 0.75 ? 'Nagy sikerű hangversenyt adtál.' : q > 0.6 ? 'Jól sikerült hangversenyt adtál.' : 'A hangversenyed vegyes visszhangot kapott.'; }
      else if (what === 'compose') { const w = compose(m, p, r); msg = `Új műved: ${w.title} (minőség ${Math.round(w.q * 100)}).`; }
      else if (what === 'ensemble') { if (!i) return no('Együttest az intézményedben alapíthatsz.'); const busy = new Map<string, number>(); for (const e of m.ensembles) if (!e.ended) for (const id of e.members) busy.set(id, (busy.get(id) ?? 0) + 1); const e = foundEnsemble(m, i, p, r, busy); if (!e) return no('Nem találtál társakat a szakodnak megfelelő együtteshez.'); msg = `Megalapítottad: ${e.name}.`; }
      else if (what === 'network') { p.sk[SK.net] = clamp(p.sk[SK.net] + 0.02, 0, 0.97); msg = 'Szakmai kapcsolatokat építettél.'; }
      else if (what === 'practice') { const top = 0.3 + 0.7 * p.talent; p.sk[SK.tech] = clamp(p.sk[SK.tech] + 0.03 * Math.max(0, top - p.sk[SK.tech]), 0, 0.985); if (p.s) p.s.stress = Math.min(0.95, p.s.stress + 0.04); msg = 'Többet gyakoroltál.'; }
      else if (what === 'study') { p.sk[SK.theory] = clamp(p.sk[SK.theory] + 0.012, 0, 0.985); p.sk[SK.ai] = clamp(p.sk[SK.ai] + 0.01, 0, 0.985); msg = 'Elemzéssel és olvasással töltötted az időt.'; }
      else if (what === 'teach') { p.sk[SK.ped] = clamp(p.sk[SK.ped] + 0.01, 0, 0.985); msg = 'A tanításodat fejlesztetted (hospitálás, módszertani munka).'; }
      else if (what === 'rest') { if (p.s) p.s.stress = Math.max(0.05, p.s.stress - 0.12); p.sat = clamp(p.sat + 0.04, 0, 0.97); msg = 'Pihentél.'; }
      else return no('Ismeretlen tevékenység.');
      pl.actions--; say(pl, m, msg); return ok(msg); }
    case 'appoint': { if (!i || i.rector !== p.id) return no('Rektorhelyettest a rektor nevez ki.'); const who = m.people[String(c.who)]; if (!who || !appoint(m, i, String(c.of), who)) return no('A kinevezés nem lehetséges.'); return ok(); }
    case 'offer': { if (!i || (i.rector !== p.id && p.t?.office !== 'head' && p.t?.office !== 'dean')) return no('Oktatót a rektor, a dékán vagy a tanszékvezető hívhat meg.'); const t = m.people[String(c.who)], o = inst(m, t?.inst); if (!t || t.kind !== 'teacher' || !o || o.id === i.id) return no('Ő most nem hívható.'); if (i.fin.austerity) return no('Megszorítás idején nincs új állás.'); if (pl.actions <= 0) return no('Ebben a hónapban nincs több cselekvési pontod.'); pl.actions--;
      if (t.t!.office === 'rector' || appeal(m, i, t) + 0.06 + 0.05 * p.sk[SK.net] < appeal(m, o, t) + 0.25 * (t.sat - 0.5)) { say(pl, m, `${t.name} nem fogadta el a meghívást.`); return ok('Nem fogadta el.'); }
      leaveInst(m, t); t.inst = i.id; t.dept = deptForMajor(i, t.major).id; t.t!.since = m.day; t.t!.load = 0; t.sat = 0.72; i.teachers.push(t.id); acc(o, 'transferOut'); acc(i, 'transferIn'); addStat(m, 'transfers'); note(m, t, `Átigazolt: ${o.short} → ${i.short}.`); chron(m, 'intl', `${t.name} (${MAJOR_HU[t.major]}) elfogadta ${i.short} meghívását, és távozott ${o.short} oktatói karából.`, { inst: i.id, who: [t.id], w: 0.5 }); say(pl, m, `${t.name} elfogadta a meghívást.`); return ok('Elfogadta.'); }
    case 'found': { const chk = canFound(m, p); if (!chk.ok) return no(chk.why); const o = c as unknown as FoundOpts; if (!o.name?.trim() || !o.city?.trim() || !m.ctx[o.iso]) return no('Név, város és ország kell.'); if (Object.values(m.insts).some((x) => x.name === o.name.trim())) return no('Ilyen nevű intézmény már van.');
      const old = m.insts[m.focus], n = foundInst(m, p, { name: o.name.trim().slice(0, 60), short: (o.short ?? o.name).trim().slice(0, 28), city: o.city.trim().slice(0, 30), iso: o.iso, pos: p.pos }, true); m.focus = n.id; if (old && !old.closed) setDetail(m, old, false); pl.founded = n.id; say(pl, m, `Megalapítottad: ${n.name}.`); return ok(`Megalapítottad: ${n.name}.`); }
    case 'path': { if (!p.a) return no('Pályát végzettként válthatsz.'); const d = PATH[String(c.id)]; if (!d || (d.majors && !d.majors.includes(p.major)) || (d.not ?? []).includes(p.major)) return no('Ez a pálya a szakoddal nem választható.'); p.a.path = d.id; p.a.since = m.day; p.a.success = Math.min(p.a.success, 0.35); say(pl, m, `Pályát váltottál: ${d.name}.`); return ok(); }
    case 'resign': { if (!i || !p.t) return no('Nincs miről lemondanod.'); if (c.what === 'office' && p.t.office) { const was = p.t.office; if (was === 'rector') { i.rector = null; i.nextRector = m.day + 30; } for (const k in i.vices) if (i.vices[k] === p.id) i.vices[k] = null; for (const k in i.deans) if (i.deans[k] === p.id) i.deans[k] = null; for (const d of liveDepts(i)) if (d.head === p.id) d.head = null; delete p.t.office; delete p.t.of; say(pl, m, 'Lemondtál a tisztségedről.'); chron(m, 'lead', `${p.name} lemondott ${i.short} ${was === 'rector' ? 'rektori' : was === 'vice' ? 'rektorhelyettesi' : was === 'dean' ? 'dékáni' : 'tanszékvezetői'} tisztségéről.`, { inst: i.id, who: [p.id], w: 0.6 }); return ok(); }
      leaveInst(m, p); p.kind = 'alum'; p.a = { path: 'academic', since: m.day, success: 0.5, from: i.id, deg: 'DLA', peak: 0.5 }; say(pl, m, `Távoztál: ${i.name}.`); return ok(); }
    default: return no('Ismeretlen parancs.');
  }
}
void ageOf; void teachersOf; void TR; void PD; void PROG_YEARS;
