/**
 * Eseményszálak az intézmények életében (a GPS eseményszálainak mintájára: esély → indulás → döntés → következmény).
 * A döntést az illetékes vezető hozza: ha ez a játékos (és nem bízta a gépre), a döntés a postaládájába kerül; különben a gép
 * dönt az intézmény állapota szerint. A személyes konfliktusok szereplői mindig generált szereplők: valós személyhez a program
 * nem rendel konfliktust, botrányt vagy fegyelmi ügyet.
 */
import { clamp, type Rng } from '../engine/index.ts';
import { MAJOR_HU, PD, SK, TR, pdist, plabel } from './dims.ts';
import { acc, addStat, ageOf, chron, erase, inst, leaveInst, liveInsts, note, posOf, relOf, rngOf, shiftRel, studentsOf, teachersOf, uid, yearOf } from './core.ts';
import { econOf, relation } from './context.ts';
import { opBase, startProject } from './finance.ts';
import { bestOption, propose } from './gov.ts';
import { appeal } from './staff.ts';
import { canFound, foundInst } from './found.ts';
import { deptForMajor } from './inst.ts';
import type { Decision, Inst, MWorld, Option, P, Thread } from './types.ts';

interface Made { title: string; body: string; options: Option[]; data: Record<string, unknown>; actors?: string[] }
interface EvDef {
  id: string; /** havi esély az adott intézményben */ p(m: MWorld, i: Inst): number;
  make(m: MWorld, i: Inst, r: Rng): Made | null; /** a gép választása */ ai(m: MWorld, i: Inst, d: Record<string, unknown>, r: Rng): string;
  /** a következmény; a visszaadott szöveg a krónikába kerül */ resolve(m: MWorld, i: Inst, d: Record<string, unknown>, opt: string, r: Rng): string;
}
const P_ = (m: MWorld, id: unknown): P | undefined => m.people[String(id)];
const sat = (l: P[], v: number): void => { for (const p of l) p.sat = clamp(p.sat + v, 0.03, 0.97); };
const spend = (i: Inst, v: number, line: 'other' | 'admin' | 'maint' | 'intl' | 'schol' | 'pay' = 'admin'): void => { i.fin.cash -= v; i.fin.cur[line] += v; };
const gain = (i: Inst, v: number): void => { i.fin.cash += v; i.fin.cur.donors += v; };

const EVENTS: EvDef[] = [
  { id: 'donor', p: (m, i) => 0.012 * econOf(i.iso).donors * (0.5 + i.prestige) * 2,
    make: (m, i, r) => { const base = opBase(m, i), amt = Math.round(base * r.range(0.03, 0.1) * 1000) / 1000, cond = r.pick(['a terem viselje a támogató nevét', 'az összeg felét egy általa megnevezett műfaj műsoraira kell fordítani', 'a támogató helyet kér az intézmény tanácsadó testületében']);
      return { title: 'Nagyobb adomány feltétellel', body: `Egy magántámogató jelentős összeget ajánl ${i.short} számára, azzal a feltétellel, hogy ${cond}.`, data: { amt, cond }, options: [{ id: 'accept', label: 'Elfogadjuk a feltétellel', hint: 'Az összeg megérkezik; az oktatók egy része a függetlenséget félti.' }, { id: 'talk', label: 'Tárgyalunk a feltételről', hint: 'A vezetői képességen múlik: feltétel nélkül is megjöhet, de vissza is léphet a támogató.' }, { id: 'no', label: 'Köszönettel elhárítjuk', hint: 'Nincs pénz, de az oktatói kar értékeli az önállóságot.' }] }; },
    ai: (m, i) => (i.fin.austerity || i.fin.debt > 0 ? 'accept' : i.pos[PD.colleg] > 0.6 ? 'talk' : 'accept'),
    resolve: (m, i, d, opt, r) => { const amt = Number(d.amt), T = teachersOf(m, i).filter((t) => !t.q), rec = m.people[i.rector ?? ''];
      if (opt === 'accept') { gain(i, amt); sat(T.filter((t) => posOf(m, t)[PD.colleg] > 0.6), -0.02); return `${i.short} elfogadta egy magántámogató feltételhez kötött adományát.`; }
      if (opt === 'talk') { if (r.bool(0.3 + 0.6 * (rec?.sk[SK.lead] ?? 0.4))) { gain(i, amt * 0.9); sat(T, 0.01); return `${i.short} vezetése tárgyalással elérte, hogy a magántámogató feltétel nélkül adja az adományát.`; } return `${i.short} tárgyalni próbált egy adomány feltételeiről; a támogató visszalépett.`; }
      sat(T, 0.015); return `${i.short} nem fogadta el egy magántámogató feltételhez kötött adományát.`; } },
  { id: 'protest', p: (m, i) => (i.ssat < 0.47 ? 0.05 + 0.5 * (0.47 - i.ssat) : 0),
    make: (m, i) => ({ title: 'Hallgatói tiltakozás', body: `${i.short} hallgatói önkormányzata nyílt levélben tiltakozik a tanulmányi feltételek miatt: a hallgatók elégedettsége tartósan alacsony (${Math.round(i.ssat * 100)}%).`, data: {}, options: [{ id: 'give', label: 'Engedünk: több ösztöndíj és gyakorlási idő', hint: 'Költséges, de a hallgatók megnyugszanak.' }, { id: 'talk', label: 'Fórumot hívunk össze', hint: 'A vezetői képességen múlik, mennyit ér.' }, { id: 'no', label: 'Nem változtatunk', hint: 'Nincs költség; néhányan elmennek, az intézmény híre romlik.' }] }),
    ai: (m, i) => (i.fin.austerity ? 'talk' : i.pos[PD.colleg] > 0.45 ? 'give' : 'talk'),
    resolve: (m, i, d, opt, r) => { const S = studentsOf(m, i), rec = m.people[i.rector ?? ''];
      if (opt === 'give') { i.pol.schol = Math.round((i.pol.schol + 0.012) * 1000) / 1000; spend(i, opBase(m, i) * 0.006, 'schol'); sat(S, 0.07); i.ssat = clamp(i.ssat + 0.05, 0, 1); return `${i.short} a hallgatói tiltakozás után megemelte az ösztöndíjkeretet.`; }
      if (opt === 'talk') { const ok = r.bool(0.25 + 0.6 * (rec?.sk[SK.lead] ?? 0.4)); sat(S, ok ? 0.04 : -0.01); return ok ? `${i.short} vezetése fórumon egyeztetett a tiltakozó hallgatókkal; a feszültség enyhült.` : `${i.short} hallgatói fóruma eredmény nélkül zárult.`; }
      sat(S, -0.03); i.prestige = clamp(i.prestige - 0.006, 0, 1); return `${i.short} vezetése nem engedett a hallgatói tiltakozásnak.`; } },
  { id: 'petition', p: (m, i) => (i.tsat < 0.44 ? 0.04 + 0.5 * (0.44 - i.tsat) : 0),
    make: (m, i) => ({ title: 'Oktatói petíció', body: `${i.short} oktatóinak egy csoportja petícióban kéri a bérek és a munkafeltételek javítását. Az oktatói elégedettség ${Math.round(i.tsat * 100)}%.`, data: {}, options: [{ id: 'raise', label: 'Béremelés', hint: 'A bérszint 4 százalékponttal nő; tartós kiadás.' }, { id: 'talk', label: 'Ütemtervet ígérünk', hint: 'A vezetői képességen múlik, elhiszik-e.' }, { id: 'no', label: 'Nincs rá keret', hint: 'A legelégedetlenebbek máshol keresnek állást.' }] }),
    ai: (m, i) => (i.fin.austerity || i.fin.debt > 0 ? 'talk' : 'raise'),
    resolve: (m, i, d, opt, r) => { const T = teachersOf(m, i), rec = m.people[i.rector ?? ''];
      if (opt === 'raise') { i.pol.pay = Math.round(Math.min(1.6, i.pol.pay + 0.04) * 1000) / 1000; sat(T, 0.05); return `${i.short} az oktatói petíció nyomán béremelést hajtott végre.`; }
      if (opt === 'talk') { const ok = r.bool(0.2 + 0.6 * (rec?.sk[SK.lead] ?? 0.4)); sat(T, ok ? 0.03 : -0.015); return ok ? `${i.short} vezetése bérrendezési ütemtervben állapodott meg az oktatókkal.` : `${i.short} oktatói nem fogadták el a vezetés ígéreteit.`; }
      sat(T, -0.03); return `${i.short} vezetése elutasította az oktatói bérpetíciót.`; } },
  { id: 'offer', p: (m, i) => 0.02 + 0.03 * (1 - i.pol.pay),
    make: (m, i, r) => { const others = liveInsts(m).filter((o) => o.id !== i.id && !o.fin.austerity), T = teachersOf(m, i).filter((t) => !t.you && !t.t!.office && t.fame > 0.3 && ageOf(m, t) < 60 && t.t!.rank < 4); if (!others.length || !T.length) return null;
      const t = r.weighted(T, (t) => t.fame)!, o = r.weighted(others, (o) => Math.max(0.01, appeal(m, o, t) - appeal(m, i, t) + 0.25)); if (!o) return null;
      return { title: 'Külső ajánlat egy vezető oktatónak', body: `${t.name} (${MAJOR_HU[t.major]}) állásajánlatot kapott: ${o.name} (${o.city}) hívja tanárának.`, actors: [t.id], data: { who: t.id, to: o.id }, options: [{ id: 'counter', label: 'Ellenajánlat', hint: 'Személyi bérkiegészítés: egyszeri költség, és a többiek is figyelik.' }, { id: 'office', label: 'Műhelyt és szabad kezet ígérünk', hint: 'Nem kerül pénzbe; az újító alkatú oktatóknál hat.' }, { id: 'go', label: 'Elengedjük', hint: 'Az oktató távozik, ha az ajánlat jobb.' }] }; },
    ai: (m, i) => (i.fin.austerity ? 'office' : 'counter'),
    resolve: (m, i, d, opt, r) => { const t = P_(m, d.who), o = inst(m, String(d.to)); if (!t || !o || t.inst !== i.id || o.closed) return '';
      const pull = appeal(m, o, t) - appeal(m, i, t) + 0.1 * (0.6 - t.sat);
      if (opt === 'counter') { spend(i, i.wage * 0.5 * i.wt, 'pay'); if (pull < 0.22 + r.n(0, 0.05)) { t.sat = clamp(t.sat + 0.1, 0, 0.97); return `${t.name} maradt ${i.short} tanára, miután az intézmény ellenajánlatot tett ${o.short} hívására.`; } }
      else if (opt === 'office') { if (pull < 0.06 + 0.2 * (t.q ? 0.5 : t.tr[TR.innov]) + r.n(0, 0.05)) { t.sat = clamp(t.sat + 0.06, 0, 0.97); return `${t.name} nem fogadta el ${o.short} ajánlatát, és ${i.short} tanára maradt.`; } }
      else if (pull < -0.05) return `${t.name} végül nem fogadta el ${o.short} ajánlatát.`;
      leaveInst(m, t); t.inst = o.id; t.dept = deptForMajor(o, t.major).id; t.t!.since = m.day; t.t!.load = 0; t.sat = 0.7; o.teachers.push(t.id); acc(i, 'transferOut'); acc(o, 'transferIn'); addStat(m, 'transfers'); note(m, t, `Átigazolt: ${i.short} → ${o.short}.`);
      return `${t.name} (${MAJOR_HU[t.major]}) elfogadta ${o.short} ajánlatát, és távozott ${i.short} oktatói karából.`; } },
  { id: 'pressure', p: (m, i) => { const c = m.ctx[i.iso]; return c && !i.priv ? Math.max(0, 0.42 - c.freedom) * 0.12 : 0; },
    make: (m, i, r) => { const what = r.pick(['a kortárs zenei és a jazzprogramok visszafogását', 'egy külföldi partnerség felfüggesztését', 'a tanterv „nemzeti hagyományokat erősítő” átdolgozását']);
      return { title: 'Politikai nyomás', body: `A fenntartó minisztérium ${what} várja ${i.short} vezetésétől. A felsőoktatási autonómia az országban alacsony.`, data: { what }, options: [{ id: 'comply', label: 'Eleget teszünk', hint: 'A finanszírozás biztos; az oktatók és a hallgatók egy része csalódott, a repertoár szűkül.' }, { id: 'half', label: 'Részben engedünk', hint: 'Kisebb engedmény, kisebb kockázat.' }, { id: 'resist', label: 'Ellenállunk', hint: 'A normatíva csökkenhet; az oktatói kar összezár a vezetés mögött.' }] }; },
    ai: (m, i) => { const rec = m.people[i.rector ?? '']; return rec && !rec.q && rec.tr[TR.resil] > 0.65 && i.pos[PD.colleg] > 0.5 ? 'resist' : i.fin.austerity ? 'comply' : 'half'; },
    resolve: (m, i, d, opt, r) => { const T = teachersOf(m, i).filter((t) => !t.q), S = studentsOf(m, i);
      if (opt === 'comply') { i.pos[PD.canon] = clamp(i.pos[PD.canon] - 0.03, 0.02, 0.98); i.pos[PD.intl] = clamp(i.pos[PD.intl] - 0.03, 0.02, 0.98); if (/partnerség/.test(String(d.what)) && i.partners.length) i.partners.pop(); sat(T, -0.03); sat(S, -0.02); return `${i.short} vezetése eleget tett a minisztérium kérésének (${d.what}).`; }
      if (opt === 'half') { sat(T, -0.012); i.norm *= 0.995; return `${i.short} részben engedett a minisztériumi nyomásnak.`; }
      sat(T, 0.03); if (r.bool(0.6)) { i.norm *= 0.96; return `${i.short} ellenállt a minisztériumi nyomásnak; a fenntartó válaszul csökkentette a normatívát.`; } return `${i.short} ellenállt a minisztériumi nyomásnak, és a fenntartó meghátrált.`; } },
  { id: 'crisis', p: (m, i) => { const w = Math.min(i.infra.build, ...i.infra.halls.map((h) => h.cond)); return w < 0.4 ? 0.04 + 0.4 * (0.4 - w) : 0; },
    make: (m, i) => { const h = [...i.infra.halls].sort((a, b) => a.cond - b.cond)[0], hall = h && h.cond <= i.infra.build; return { title: 'Műszaki vészhelyzet', body: hall ? `${i.short}: a(z) ${h.name} állapota miatt a hatóság korlátozta a terem használatát.` : `${i.short}: az épület elhanyagolt gépészete miatt több gyakorlótermet le kellett zárni.`, data: { hall }, options: [{ id: 'fix', label: 'Azonnali helyreállítás', hint: 'Drága, de gyors.' }, { id: 'project', label: 'Rendes felújítást indítunk', hint: 'Tartós megoldás; addig korlátozott a használat.' }, { id: 'wait', label: 'Kivárunk', hint: 'Nem kerül pénzbe; a feltételek tovább romlanak.' }] }; },
    ai: (m, i) => (i.fin.austerity ? 'fix' : 'project'),
    resolve: (m, i, d, opt) => { const base = opBase(m, i), X = i.infra, h = [...X.halls].sort((a, b) => a.cond - b.cond)[0];
      if (opt === 'fix') { spend(i, base * 0.03, 'maint'); if (d.hall && h) h.cond = Math.max(h.cond, 0.55); else { X.build = Math.max(X.build, 0.5); X.roomCond = Math.max(X.roomCond, 0.5); } return `${i.short} rendkívüli kiadással helyreállította a ${d.hall ? 'hangversenytermét' : 'lezárt gyakorlótermeit'}.`; }
      if (opt === 'project') { const p = startProject(m, i, d.hall ? 'hall' : 'building', true); return p ? `${i.short} a műszaki vészhelyzet után ${d.hall ? 'teremfelújítást' : 'épületfelújítást'} indított.` : ''; }
      sat(studentsOf(m, i), -0.02); return `${i.short} vezetése elhalasztotta a szükséges felújítást.`; } },
  { id: 'conflict', p: (m, i) => 0.03 * (1.2 - i.pos[PD.colleg]),
    make: (m, i) => { const T = teachersOf(m, i).filter((t) => !t.q && !t.you && t.t!.rank < 4); let best: [P, P] | null = null, bv = -30; for (const a of T) for (const [id, v] of Object.entries(a.rel)) { const b = m.people[id]; if (v < bv && b && !b.q && !b.you && b.inst === i.id && b.kind === 'teacher' && a.id < b.id) { bv = v; best = [a, b]; } } if (!best) return null; const [a, b] = best;
      return { title: 'Szakmai vita elmérgesedése', body: `${a.name} és ${b.name} (${i.short}) között a tanítási elvekről szóló vita személyes ellentétté vált: az egyik ${plabel(posOf(m, a))}, a másik ${plabel(posOf(m, b))} felfogást képvisel.`, actors: [a.id, b.id], data: { a: a.id, b: b.id }, options: [{ id: 'med', label: 'Közvetítünk', hint: 'A vezetői képességen múlik.' }, { id: 'a', label: `${a.name} mellé állunk` }, { id: 'b', label: `${b.name} mellé állunk` }, { id: 'none', label: 'Nem avatkozunk be' }] }; },
    ai: (m, i, d) => { const rec = m.people[i.rector ?? ''], a = P_(m, d.a), b = P_(m, d.b); if (!rec || !a || !b) return 'none'; return rec.sk[SK.lead] > 0.55 ? 'med' : pdist(posOf(m, rec), posOf(m, a)) < pdist(posOf(m, rec), posOf(m, b)) - 0.08 ? 'a' : pdist(posOf(m, rec), posOf(m, b)) < pdist(posOf(m, rec), posOf(m, a)) - 0.08 ? 'b' : 'none'; },
    resolve: (m, i, d, opt, r) => { const a = P_(m, d.a), b = P_(m, d.b), rec = m.people[i.rector ?? '']; if (!a || !b || a.inst !== i.id || b.inst !== i.id) return '';
      if (opt === 'med') { if (r.bool(0.25 + 0.65 * (rec?.sk[SK.lead] ?? 0.4))) { shiftRel(a, b, 40); sat([a, b], 0.03); return `${i.short}: a vezetés közvetítésével rendeződött ${a.name} és ${b.name} szakmai vitája.`; } shiftRel(a, b, -8); return `${i.short}: a közvetítés nem hozott megoldást ${a.name} és ${b.name} vitájában.`; }
      if (opt === 'a' || opt === 'b') { const w = opt === 'a' ? a : b, l = opt === 'a' ? b : a; w.sat = clamp(w.sat + 0.05, 0, 0.97); l.sat = clamp(l.sat - 0.12, 0.03, 0.97); if (rec) { shiftRel(rec, w, 15); shiftRel(rec, l, -25); } return `${i.short} vezetése ${w.name} álláspontját támogatta a ${l.name} elleni szakmai vitában.`; }
      shiftRel(a, b, -10); sat([a, b], -0.02); return ''; } },
  { id: 'invite', p: (m, i) => 0.006 + 0.03 * i.prestige * (m.ctx[i.iso]?.open ?? 0.6),
    make: (m, i, r) => { const others = liveInsts(m).filter((o) => o.iso !== i.iso && relation(m, i.iso, o.iso) > 0); if (!others.length) return null; const o = r.pick(others);
      return { title: 'Meghívás külföldi vendégszereplésre', body: `${i.short} zenekarát és kamaraegyütteseit vendégszereplésre hívták: a házigazda ${o.name} (${o.city}).`, data: { to: o.id }, options: [{ id: 'go', label: 'Elfogadjuk', hint: 'Költséges; növeli az intézmény hírét és a hallgatók kapcsolatait.' }, { id: 'small', label: 'Kamaraegyüttest küldünk', hint: 'Olcsóbb, kisebb hatás.' }, { id: 'no', label: 'Lemondjuk' }] }; },
    ai: (m, i) => (i.fin.austerity ? 'no' : i.pos[PD.intl] > 0.5 ? 'go' : 'small'),
    resolve: (m, i, d, opt) => { const o = inst(m, String(d.to)), base = opBase(m, i), S = studentsOf(m, i); if (!o || opt === 'no') return '';
      const k = opt === 'go' ? 1 : 0.4; spend(i, base * 0.012 * k, 'intl'); i.prestige = clamp(i.prestige + 0.006 * k, 0, 0.98); for (const s of S) if (s.sk[SK.ens] > 0.5) { s.sk[SK.net] = clamp(s.sk[SK.net] + 0.01 * k, 0, 0.97); s.sat = clamp(s.sat + 0.015 * k, 0, 0.97); }
      const p = i.partners.find((x) => x.with === o.id); if (p) p.v = Math.min(1, p.v + 0.08 * k); acc(i, 'tours'); return `${i.short} ${opt === 'go' ? 'zenekara' : 'kamaraegyüttese'} vendégszerepelt: a házigazda ${o.short} (${o.city}).`; } },
];
const DEF: Record<string, EvDef> = Object.fromEntries(EVENTS.map((e) => [e.id, e]));
/** Ki dönt: a játékos, ha ő az intézmény rektora, játék módban van, és nem bízta a gépre a döntéseket. */
const playerDecides = (m: MWorld, i: Inst): boolean => !!m.player && m.mode === 'play' && !m.player.auto && i.rector === m.player.id;
function outcome(m: MWorld, i: Inst, text: string, who?: string[]): void { if (text) chron(m, 'staff', text, { inst: i.id, who, w: i.id === m.focus ? 0.45 : 0.22 }); }
/** Havi lépés: események indulása minden intézményben, a lejárt döntések lezárása, a reformmozgalmak előrehaladása, ritkán új intézmény alapítása. */
export function eventsMonth(m: MWorld): void {
  expireDecisions(m);
  for (const i of liveInsts(m)) {
    const r = rngOf(m, 'ev:' + i.id), k = m.settings.events * (i.id === m.focus ? 1 : 0.5);
    for (const e of EVENTS) {
      if (!r.bool(clamp(e.p(m, i) * k, 0, 0.5))) continue; const x = e.make(m, i, r); if (!x) continue; addStat(m, 'events');
      if (playerDecides(m, i)) { const d: Decision = { id: uid(m, 'q'), day: m.day, due: m.day + 30, inst: i.id, kind: e.id, title: x.title, body: x.body, options: x.options, data: x.data }; m.player!.inbox.push(d); }
      else outcome(m, i, e.resolve(m, i, x.data, e.ai(m, i, x.data, r), r), x.actors);
      break; // intézményenként havonta legfeljebb egy új esemény
    }
    movements(m, i, r);
  }
  for (const t of m.threads) if (!t.over && t.next <= m.day) stepMovement(m, t);
  if (m.threads.length > 60) m.threads = m.threads.filter((t) => !t.over).concat(m.threads.filter((t) => t.over).slice(-30));
  aiFounding(m);
}
/** A homokozóban elindítható események, a felületen megjelenő nevükkel. */
export const EVENT_HU: [string, string][] = [['donor', 'Nagyobb adomány feltétellel'], ['protest', 'Hallgatói tiltakozás'], ['petition', 'Oktatói petíció'], ['offer', 'Külső ajánlat egy vezető oktatónak'], ['pressure', 'Politikai nyomás'], ['crisis', 'Műszaki vészhelyzet'], ['conflict', 'Szakmai vita elmérgesedése'], ['invite', 'Meghívás külföldi vendégszereplésre']];
/**
 * Homokozó: egy esemény azonnali elindítása az esély kivárása nélkül. Az esemény ugyanúgy zajlik le, mint máskor: ha a játékos
 * dönt (rektorként, játék módban), a postaládájába kerül, különben az intézmény vezetése dönt. Ha a helyzethez nincsenek meg
 * a szereplők (például nincs két generált oktató, akik között vita támadhatna), null.
 */
export function fireEvent(m: MWorld, i: Inst, kind: string): { title: string; mine: boolean } | null {
  const e = DEF[kind]; if (!e) return null; const r = rngOf(m, 'ev:' + i.id), x = e.make(m, i, r); if (!x) return null; addStat(m, 'events');
  if (playerDecides(m, i)) { m.player!.inbox.push({ id: uid(m, 'q'), day: m.day, due: m.day + 30, inst: i.id, kind: e.id, title: x.title, body: x.body, options: x.options, data: x.data }); return { title: x.title, mine: true }; }
  outcome(m, i, e.resolve(m, i, x.data, e.ai(m, i, x.data, r), r), x.actors); return { title: x.title, mine: false };
}
/** A játékos döntése egy postaládában lévő ügyben. */
export function decideEvent(m: MWorld, id: string, opt: string): boolean {
  const pl = m.player; if (!pl) return false; const k = pl.inbox.findIndex((d) => d.id === id); if (k < 0) return false; const d = pl.inbox[k], e = DEF[d.kind], i = m.insts[d.inst];
  if (!d.options.some((o) => o.id === opt)) return false; pl.inbox.splice(k, 1); if (!e || !i || i.closed) return true;
  const text = e.resolve(m, i, d.data, opt, rngOf(m, 'ev:' + i.id)); outcome(m, i, text); pl.log.push({ day: m.day, text: `${d.title}: ${d.options.find((o) => o.id === opt)!.label}.${text ? ' ' + text : ''}` }); return true;
}
function expireDecisions(m: MWorld): void {
  const pl = m.player; if (!pl) return;
  for (const d of pl.inbox.filter((d) => d.due <= m.day || pl.auto)) { const e = DEF[d.kind], i = m.insts[d.inst]; pl.inbox.splice(pl.inbox.indexOf(d), 1); if (!e || !i || i.closed) continue; const r = rngOf(m, 'ev:' + i.id); outcome(m, i, e.resolve(m, i, d.data, e.ai(m, i, d.data, r), r)); pl.log.push({ day: m.day, text: `${d.title}: határidőre nem döntöttél, a helyetteseid intézkedtek.` }); }
}

// ---------------------------------------------------------------- reformmozgalmak
/**
 * Reformmozgalom: ha egy pedagógiai iskola elég nagy, és a vonala távol esik az intézményétől, a vezetője köré szerveződve
 * javaslatcsomagot visz a szenátus elé. Siker esetén az iskola megerősödik; kudarc esetén a tagok elégedetlenek, és a vezető távozhat.
 */
function movements(m: MWorld, i: Inst, r: Rng): void {
  if (m.threads.some((t) => !t.over && t.inst === i.id && t.kind === 'movement')) return;
  for (const s of i.schools) {
    const head = m.people[s.head ?? '']; if (!head || head.you || s.share < 0.16) continue; const d = pdist(s.pos, i.pos); if (d < 0.1) continue;
    if (!r.bool(clamp(0.015 + 0.25 * (d - 0.1) + 0.03 * (head.tr[TR.innov] - 0.5) + 0.03 * (0.55 - i.tsat), 0, 0.2))) continue;
    const dir = s.pos[PD.integ] + s.pos[PD.creat] + s.pos[PD.auton] > i.pos[PD.integ] + i.pos[PD.creat] + i.pos[PD.auton] ? 'megújító' : 'hagyományőrző';
    const t: Thread = { id: uid(m, 't'), kind: 'movement', inst: i.id, stage: 0, day: m.day, next: m.day + r.int(40, 80), actors: [head.id], data: { school: s.id, name: s.name, dir }, over: false }; m.threads.push(t); addStat(m, 'movements'); acc(i, 'movements');
    chron(m, 'reform', `${dir === 'megújító' ? 'Reformmozgalom' : 'Hagyományőrző mozgalom'} szerveződik ${i.short} oktatói között: a(z) „${s.name}” (${Math.round(s.share * 100)}%) ${head.name} vezetésével a tanterv és a módszerek megváltoztatását követeli.`, { inst: i.id, who: [head.id], w: i.id === m.focus ? 0.6 : 0.4 });
    return;
  }
}
function stepMovement(m: MWorld, t: Thread): void {
  const i = m.insts[t.inst], head = m.people[t.actors[0]], s = i?.schools.find((x) => x.id === t.data.school) ?? i?.schools.find((x) => x.head === head?.id); if (!i || i.closed || !head || head.inst !== i.id || !s) { t.over = true; return; }
  const r = rngOf(m, 'ev:' + i.id);
  if (t.stage === 0) {
    const ids: string[] = [], skip = new Set<string>(); for (let k = 0; k < 2; k++) { const o = bestOption(m, i, s.pos, head, skip); if (!o) break; skip.add(o.kind + JSON.stringify(o.data)); const pr = propose(m, i, o.kind, o.data, head, 30 + 5 * k); if (pr) ids.push(pr.id); }
    if (!ids.length) { t.over = true; return; } t.data.props = ids.join(','); t.stage = 1; t.next = m.day + 50; return;
  }
  const P = String(t.data.props ?? '').split(',').map((id) => i.proposals.find((p) => p.id === id)).filter(Boolean), open = P.some((p) => p!.state === 'open'); if (open) { t.next = m.day + 15; return; }
  const won = P.filter((p) => p!.state === 'passed').length, mem = teachersOf(m, i).filter((x) => x.t!.school === s.id); t.over = true;
  if (won) { sat(mem.filter((x) => !x.q), 0.05); head.fame = clamp(head.fame + 0.02, 0, 1); chron(m, 'reform', `${i.short}: a(z) „${s.name}” mozgalma ${won === P.length ? 'sikerrel járt' : 'részsikert ért el'}: a szenátus ${won} javaslatát elfogadta.`, { inst: i.id, who: [head.id], w: i.id === m.focus ? 0.6 : 0.4 }); addStat(m, 'movementsWon'); }
  else {
    sat(mem.filter((x) => !x.q), -0.05); let tail = '';
    if (!head.q && !head.you && !head.t!.office && r.bool(0.35)) { const o = r.weighted(liveInsts(m).filter((x) => x.id !== i.id), (x) => Math.max(0.01, 1 - 2.5 * pdist(s.pos, x.pos))); if (o) { leaveInst(m, head); head.inst = o.id; head.dept = deptForMajor(o, head.major).id; head.t!.since = m.day; head.t!.load = 0; head.sat = 0.65; o.teachers.push(head.id); acc(i, 'transferOut'); acc(o, 'transferIn'); addStat(m, 'transfers'); note(m, head, `A mozgalma kudarca után átigazolt: ${i.short} → ${o.short}.`); tail = ` ${head.name} távozott, és ${o.short} tanára lett.`; } }
    chron(m, 'reform', `${i.short}: a(z) „${s.name}” mozgalma elbukott a szenátusban.${tail}`, { inst: i.id, who: [head.id], w: i.id === m.focus ? 0.55 : 0.35 });
  }
}

// ---------------------------------------------------------------- gépi intézményalapítás
const CITIES: [string, string, string][] = [['Debrecen', 'HUN', 'Debreceni'], ['Szeged', 'HUN', 'Szegedi'], ['Pécs', 'HUN', 'Pécsi'], ['Graz', 'AUT', 'Grazi'], ['München', 'DEU', 'Müncheni'], ['Köln', 'DEU', 'Kölni'], ['Manchester', 'GBR', 'Manchesteri'], ['Glasgow', 'GBR', 'Glasgow-i'], ['Chicago', 'USA', 'Chicagói'], ['Los Angeles', 'USA', 'Los Angeles-i'], ['Lyon', 'FRA', 'Lyoni'], ['Szentpétervár', 'RUS', 'Szentpétervári'], ['Krakkó', 'POL', 'Krakkói'], ['Brno', 'CZE', 'Brnói'], ['Oszaka', 'JPN', 'Oszakai'], ['Tampere', 'FIN', 'Tamperei']];
/** Ritkán egy ismert, vezetői alkatú generált művész saját intézményt alapít egy olyan városban, ahol még nincs. */
function aiFounding(m: MWorld): void {
  const r = rngOf(m, 'found'); if (!r.bool(0.004 * m.settings.events) || Object.keys(m.insts).length >= 24) return;
  const C = Object.values(m.people).filter((p) => !p.q && !p.you && (p.kind === 'alum' || (p.kind === 'teacher' && !p.t!.office)) && p.tr[TR.amb] > 0.65 && canFound(m, p).ok && ageOf(m, p) < 62 && ageOf(m, p) > 34); if (!C.length) return;
  const f = r.weighted(C, (p) => p.fame + p.sk[SK.lead])!, used = new Set(Object.values(m.insts).map((i) => i.city)), opts = CITIES.filter(([c, iso]) => !used.has(c) && m.ctx[iso] && (m.ctx[iso].freedom > 0.35 || iso === f.home)); if (!opts.length) return;
  const [city, iso, adj] = r.weighted(opts, ([, x]) => (x === f.home ? 6 : 1))!, pos = f.pos ?? posOf(m, f), kind = pos[PD.creat] > 0.6 || pos[PD.integ] > 0.6 ? 'Zenei Műhelyakadémia' : 'Zeneakadémia';
  foundInst(m, f, { name: `${adj} ${kind}`, short: `${adj} ${kind.replace('Zenei ', '')}`, city, iso, pos }, false);
  void erase; void relOf; void yearOf;
}
