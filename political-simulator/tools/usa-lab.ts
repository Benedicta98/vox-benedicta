/**
 * Az amerikai mély modell mérőprogramja: kezdőállapot, méret tárolónként, építési idő, a lépések ideje a költségterv korlátaihoz mérve, a valós személyek aránya, a személyek száma fajtánként,
 * a pártok és áramlatok súlya évente. Önálló futás a világ többi része nélkül (src/usa/lab.ts).
 *
 * Használat: node tools/usa-lab.ts [mag] [évek=12]
 *            node tools/usa-lab.ts valasztas [mag,mag,…] [évek=100] [fájl]   – a választások jelentése (tools/usa-lab-elections.ts)
 *            node tools/usa-lab.ts intezmeny [mag,mag,…] [évek=40] [fájl]    – az intézmények jelentése (egy folyamat, a magok egymás után; a nyers mérés a fájlba kerül)
 *            node tools/usa-lab.ts intezmeny fajl <fájl>[,<fájl>…]           – jelentés korábbi mérésekből
 *            node tools/usa-lab.ts telepules [mag,mag,…] [évek=25] <fájl> --fic <modul>[:<megye>[:<eltolás>]] – a kitalált település hosszú futásai (tools/fic-lab.ts)
 * A `--fic` kapcsoló az első és az `intezmeny` alakkal is használható: ugyanaz a mérés bekapcsolt világmodullal.
 */
import { cpus, loadavg } from 'node:os';
import { readFileSync, writeFileSync } from 'node:fs';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import type { UsState } from '../src/usa/types.ts';
import { CAPS, DOMAINS } from '../src/usa/types.ts';
import { dayOf, iso, weekday, ymd } from '../src/core/calendar.ts';
import { initUs, usDay, usMonth, validate } from '../src/usa/index.ts';
import { labEconomy, labStep } from '../src/usa/lab.ts';
import { holder, officesOf, tallyFed, tallyStates } from '../src/usa/seats.ts';
import { isReal } from '../src/usa/log.ts';
import { startSummary } from '../src/usa/start.ts';
import { currents, live, polarisation } from '../src/usa/parties.ts';
import { stRule, type StKey } from '../src/usa/rules.ts';
import { cityFin, decQ } from '../src/usa/cols.ts';
import { compact, federalControl } from '../src/usa/elect-federal.ts';
import { rulingOf, vacancies } from '../src/usa/scotus.ts';
import { publicPos } from '../src/usa/states.ts';
import { skew } from '../src/usa/census.ts';
import { health } from '../src/usa/evolution.ts';
import type { FicOpts } from '../src/usa/fiction-types.ts';
import { apportionmentYears, ballotMeasures2026, clotureCounts, countyCols, debtLimitHistory, fedCabinetHistory, fedJustices, midDecadeMaps, seatsByCensus, shutdowns, vetoCounts } from '../src/usa/data.ts';

/** `--fic <modul>[:megye[:eltolás]]`: a kapcsoló kikerül a paraméterek közül, a többi helye nem változik. */
const FIC: { fic?: FicOpts } = await (async () => { const i = process.argv.indexOf('--fic'); if (i < 0) return {}; const v = process.argv[i + 1]; if (!v) throw new Error('--fic után a modul azonosítója kell'); process.argv.splice(i, 2); return { fic: (await import('./fic-lab.ts')).parseFic(v) }; })();
const pc = (x: number, d = 1): string => (100 * x).toFixed(d) + '%';

// ================================================================ intézményi jelentés
/**
 * Az intézmények együttes működésének mérése (`intezmeny`): magonként egy hosszú önálló futás, egy folyamaton belül egymás után. A mérés csak olvas, az állapotot nem változtatja meg.
 * A mért értékek mellett a dokumentált mérce áll, ahol az adatcsomagban van ilyen; ahol nincs, „közismert” (az adatcsomagon kívüli ismeret) vagy „nincs mérce”.
 */
interface Disp { y: number; all: number[]; same: number[]; pub: number[]; n: [number, number] }
interface Spell { k: string; d0: number; len: number; open?: 1; tries?: number }
interface InstRun {
  seed: string; years: number; done: number;
  /** évenként [év, falióra, processzoridő] ezredmásodpercben, a mérés saját költsége nélkül */
  ms: [number, number, number][]; load: number[];
  /** Kongresszusonként [sorszám, egységes, benyújtott, törvény, vétó, felülbírált, elakadt] */
  cong: number[][]; shut: Spell[]; /** az adósságplafon: a határidőnél feltételeket támasztó tömb vitája, illetve a tényleges átlépés */ dsp: Spell[]; debt: Spell[]; vac: Spell[]; cr: Spell[]; full: [number, number];
  /** bírói kinevezések elnöki ciklusonként; döntések [év, fajta, irány, kimenet, szint]: az irány a terület skáláján −1 bal, 1 jobb, 0 nincs */
  terms: number[]; /** bírójelölések [sikeres, sikertelen] az elnök pártjával azonos, illetve szembenálló szenátusi többség mellett (a hónap végi többség szerint) */ jud: [number, number, number, number]; dec: [number, string, number, number, string][];
  disp: Disp[]; rules: Record<string, number>; first: Record<string, number>; same: Record<string, number>;
  /** évenként [év, megyék átlaga, erősen feszült megyék, települések átlaga, iskolakörzetek átlaga, nagyvárosi egyenleg, hatályos felülíró törvények, tartalék nélküli tagállamok] */
  loc: number[][]; pw: [number, number[]][]; cen: [number, number, number, number][]; plans: [number, string, string, string, number][];
  npv: [number, number, number, number][]; hp: [number, number, number, number, number][]; am: Record<string, [string, string, string, number, number]>; adm: Record<string, [string, number, string]>;
  s: Record<string, number>; jan: [number, number]; any: [number, number]; bad: string[]; err?: { d: string; m: string };
}
/** A választást és a képviseletet meghatározó tagállami szabályok (a „tagállam módosította a választási szabályait” mutatóhoz). */
const ELECT_RULES: readonly StKey[] = ['rcv', 'prim.type', 'gen.runoff', 'vid', 'mail', 'avr', 'sdr', 'early', 'access', 'fusion', 'leg.sys', 'ec.alloc', 'red.cong', 'red.leg', 'npv'];
/** A méretet minden hónap első napján és a novemberi választások körül naponta mérjük (minden nap mérve a mérés a futás többszöröse volna). */
const sizeDay = (d: number, m: number): boolean => d === 1 || (m === 11 && d <= 12);
const avg = (a: readonly number[]): number => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN), sdev = (a: readonly number[]): number => { const m = avg(a); return Math.sqrt(avg(a.map((x) => (x - m) ** 2))); };
const median = (a: readonly number[]): number => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (s[(n - 1) >> 1] + s[n >> 1]) / 2 : NaN; };

/** Szóródás területenként: a tagállami szakpolitika a tagállamok között és az azonos párt által egységesen kormányzott tagállamokon belül (a pártátlagtól mért, összevont szórás), valamint a választók álláspontja. */
function dispersion(us: UsState, y: number): Disp {
  const S = us.st.map((_, i) => i).filter((i) => us.st[i].k === 'state'), G = us.env.top.map((p) => S.filter((i) => us.st[i].tri === p)), dom = DOMAINS.map((_, d) => d);
  const within = (d: number): number => { let q = 0, n = 0; for (const g of G) { const m = avg(g.map((i) => us.st[i].pol[d])); for (const i of g) { q += (us.st[i].pol[d] - m) ** 2; n++; } } return n ? Math.sqrt(q / n) : 0; };
  return { y, all: dom.map((d) => sdev(S.map((i) => us.st[i].pol[d]))), same: dom.map(within), pub: dom.map((d) => sdev(S.map((i) => publicPos(us, i, d)))), n: [G[0].length, G[1].length] };
}

function measureInst(seed: string, years: number): InstRun {
  const w = newGame({ seed, mode: 'observer', country: 'HUN' }); initUs(w, FIC); const us = w.us!, y0 = ymd(w.day).y, d0 = w.day, end = dayOf(y0 + years, 1, 2);
  const R: InstRun = { seed, years, done: 0, ms: [], load: [], cong: [], shut: [], dsp: [], debt: [], vac: [], cr: [], full: [0, 0], terms: [], jud: [0, 0, 0, 0], dec: [], disp: [], rules: {}, first: {}, same: {}, loc: [], pw: [], cen: [], plans: [], npv: [], hp: [], am: {}, adm: {}, s: {}, jan: [0, 0], any: [0, 0], bad: [] };
  const seenDec = new Set<string>(), seenBad = new Set<string>(), S = us.st.map((_, i) => i).filter((i) => us.st[i].k === 'state'), before = S.map((i) => ELECT_RULES.map((k) => String(stRule(w, i, k)))), start = before.map((r) => r.slice());
  let hs = us.st.map((u) => u.hs), plan = us.geo.cd, stand = 0, apps = 0, judged = [0, 0], wall = 0, cpu = 0;
  /** Egy állapot kezdete és vége: `on` a fennálló állapot kezdőnapja és fajtája. */
  const spell = (L: Spell[], on: { k: string; d: number; tries?: number } | null): void => { const o = L.at(-1); if (o?.open && (!on || on.d !== o.d0 || on.k !== o.k)) { delete o.open; o.len = w.day - o.d0; } if (on) { const c = L.at(-1); if (c?.open) { c.len = w.day - c.d0; } else L.push({ k: on.k, d0: on.d, len: w.day - on.d, open: 1 }); } };
  const yearly = (y: number): void => {
    if ((y - y0) % 25 === 0 || y === y0 + years) R.disp.push(dispersion(us, y)); const h = health(us); R.hp.push([y, h.v, h.parts.elect, h.parts.checks, h.parts.norms]); R.pw.push([y, us.fed.pw.slice()]);
    const c = compact(w); R.npv.push([y, c.ev, c.on ? 1 : 0, c.st.length]); const f = decQ('cty.fis', us.cty.fis), gov = countyCols().gov, C = Array.from(f).filter((_, i) => gov[i] === 1), city = us.loc.city.map((x) => cityFin(x).bal);
    R.loc.push([y, avg(C), C.filter((x) => x < -0.5).length / C.length, avg(Array.from(decQ('t2.fis', us.loc.t2.fis))), avg(Array.from(decQ('sb.fis', us.loc.sb.fis))), avg(city), us.x?.local?.pe.length ?? 0, S.filter((i) => us.st[i].bud.res <= 0).length]);
  };
  const monthly = (y: number, m: number): void => {
    for (const r of us.fed.sc.dec) if (!seenDec.has(r.id)) { seenDec.add(r.id); const q = rulingOf(us, r.id), p = q?.c.ref ?? ''; R.dec.push([ymd(r.d).y, r.k, q && q.dom !== undefined ? Math.sign(q.c.dir) * r.out : 0, r.out, /^(st:|fs:st:|rule:|map:)/.test(p) ? 'st' : /^(m:|fs:us:|eo:)/.test(p) ? 'us' : 'x']); }
    const J = [us.log.s['sc.app'] ?? 0, us.log.s['sc.nom.fail'] ?? 0], c = federalControl(us), k = c.pres && c.s.includes(c.pres) ? 0 : 2; R.jud[k] += J[0] - judged[0]; R.jud[k + 1] += J[1] - judged[1]; judged = J;
    const V = vacancies(w); R.full[1]++; if (!V.length) R.full[0]++; for (const o of R.vac) if (o.open && !V.some((v) => v.of === o.k && w.day - v.days === o.d0)) { delete o.open; o.len = w.day - o.d0; }
    for (const v of V) { const o = R.vac.find((x) => x.open && x.k === v.of && x.d0 === w.day - v.days); if (o) { o.len = v.days; o.tries = v.tries; } else R.vac.push({ k: v.of, d0: w.day - v.days, len: v.days, tries: v.tries, open: 1 }); }
    for (const a of us.evo.am) R.am[a.id] = [a.k, a.stg, a.via, ymd(a.d0).y, a.d1 === undefined ? 0 : ymd(a.d1).y]; for (const a of us.evo.adm) R.adm[a.st + ':' + a.d0] = [us.st[a.st].id, ymd(a.d0).y, a.stg];
    S.forEach((i, j) => ELECT_RULES.forEach((k, n) => { const v = String(stRule(w, i, k)); if (v === before[j][n]) return; before[j][n] = v; R.rules[k] = (R.rules[k] ?? 0) + 1; R.first[us.st[i].id] ??= y; }));
    if (m === 2) { for (const e of validate(w)) { const k = e.replace(/\d+/g, '#'); if (!seenBad.has(k) && R.bad.length < 20) { seenBad.add(k); R.bad.push(iso(w.day) + ' ' + e); } }
      if (us.geo.cd !== plan) { plan = us.geo.cd; for (const i of S) { const b = plan.by[i]; if (b && us.st[i].hs > 1 && b[2] >= Math.max(y0, y - 2)) R.plans.push([y, us.st[i].id, b[0], b[1], skew(w, plan, i)]); } }
      if (us.st.some((u, i) => u.hs !== hs[i])) { let up = 0, a = 0, b = 0; us.st.forEach((u, i) => { const d = u.hs - hs[i]; if (d > 0) { up += d; a++; } else if (d < 0) b++; }); R.cen.push([y, up, a, b]); hs = us.st.map((u) => u.hs); } }
  };
  const year0 = (): [number, number] => { const a = wall, b = cpu; wall = cpu = 0; return [a, b]; };
  yearly(y0); const sz = (jan: boolean): void => { const n = Buffer.byteLength(JSON.stringify(us)); if (n > R.any[0]) R.any = [n, w.day]; if (jan && n > R.jan[0]) R.jan = [n, w.day]; }; let clock = process.cpuUsage();
  try {
    while (w.day < end) {
      const a = performance.now(); clock = process.cpuUsage(); labStep(w); const c = process.cpuUsage(clock); wall += performance.now() - a; cpu += (c.user + c.system) / 1000; const t = ymd(w.day), b = us.fed.bud;
      spell(R.shut, b.shut && w.day >= b.shut.from ? { k: b.shut.k, d: b.shut.from } : null); stand = Object.keys(us.x?.congress?.dfight ?? {}).length ? stand || w.day : 0; spell(R.dsp, stand ? { k: 'vita', d: stand } : null); spell(R.debt, b.dlc ? { k: 'debt', d: b.dlc.from } : null); spell(R.cr, us.evo.cr ? { k: us.evo.cr.k, d: us.evo.cr.d0 } : null);
      if (sizeDay(t.d, t.m)) sz(t.m === 1 && t.d === 1); if (t.d === 1) monthly(t.y, t.m);
      if (t.d === 2 && t.m === 1 && t.y > y0) { const [x, y] = year0(); R.ms.push([t.y - 1, x, y]); R.load.push(loadavg()[0]); yearly(t.y); }
      if (t.d === 21 && t.m === 1 && t.y % 4 === 1) { const n = us.log.s['sc.app'] ?? 0; if (w.day - d0 > 1000) R.terms.push(n - apps); apps = n; }
    }
  } catch (e) { R.err = { d: iso(w.day), m: e instanceof Error ? (e.stack ?? e.message).split('\n').slice(0, 6).join(' | ') : String(e) }; }
  R.done = (w.day - d0) / 365.25; R.cong = (us.x?.congress?.st ?? []).map((x) => x.slice()); R.s = { ...us.log.s };
  // a kezdőnapon a tagállamok kevesebb mint felében érvényes értékek közül a végén legelterjedtebb, szabályonként (egyetlen reform sem terjedhet el mindenhol)
  ELECT_RULES.forEach((k, n) => { const c = new Map<string, number>(); for (const r of before) c.set(r[n], (c.get(r[n]) ?? 0) + 1); let m = 0; for (const [v, x] of c) if (2 * start.filter((r) => r[n] === v).length < S.length) m = Math.max(m, x); R.same[k] = m; }); if (us.log.bad) R.bad.push(`a tartalmi őr ${us.log.bad} bejegyzést tartott vissza`);
  return R;
}

// ---------------------------------------------------------------- dokumentált mércék az adatcsomagból
/** A bírói helyek betöltöttsége és a kinevezések üteme 1949 óta, a népszámlálásonként gazdát cserélő helyek, a leállások és a vétók. */
function documented(): { full: number; app: number; vacMax: number; shift: string; shutFy: number; shutLen: string; veto: number; over: number; cab: number; bm: number; bmN: number } {
  const J = fedJustices(), on = (d: number): number => J.filter((j) => j.oath <= d && (j.end === null || j.end > d)).length; let f = 0, n = 0, gap = 0, worst = 0; const a = dayOf(1949, 1, 20), z = dayOf(2026, 12, 1);
  for (let d = a; d < z; d += 30) { n++; if (on(d) >= 9) { f++; gap = 0; } else { gap += 30; worst = Math.max(worst, gap); } }
  const sh = apportionmentYears().filter((y) => y >= 1960).map((y) => { const q = seatsByCensus(y)!, p = seatsByCensus(y === 1960 ? 1950 : y - 10)!; return q.reduce((s, x, i) => s + Math.max(0, x - p[i]), 0); });
  const L = shutdowns(), v = vetoCounts().filter((x) => x.from >= 1989 && x.to <= 2025), yrs = v.reduce((s, x) => s + x.to - x.from, 0), H = fedCabinetHistory(), B = ballotMeasures2026(), len = L.map((x) => x.days).sort((x, y) => x - y);
  return { full: f / n, app: J.filter((j) => j.oath >= a && j.oath < z).length / ((z - a) / 1461), vacMax: worst, shift: `${Math.min(...sh)}–${Math.max(...sh)}, átlag ${avg(sh).toFixed(1)}`, shutFy: new Set(L.map((x) => x.year)).size / (2026 - 1977 + 1), shutLen: `${len[0]}–${len.at(-1)}, középső ${median(len)}`,
    veto: (2 * v.reduce((s, x) => s + x.regular + x.pocket, 0)) / yrs, over: v.reduce((s, x) => s + x.overridden, 0) / v.reduce((s, x) => s + x.regular + x.pocket, 0), cab: H.filter((x) => x.result === 1).length / H.length, bm: B.filter((x) => x.approved).length / B.length, bmN: B.length };
}

function reportInst(runs: readonly InstRun[]): string {
  const out: string[] = [], D = documented(), Y = runs.reduce((s, r) => s + r.done, 0), h = 100 / Y, S = (k: string): number => runs.reduce((s, r) => s + (r.s[k] ?? 0), 0), all = <T>(f: (r: InstRun) => readonly T[]): T[] => runs.flatMap((r) => [...f(r)]), n1 = (x: number, d = 1): string => (Number.isFinite(x) ? x.toFixed(d) : '–');
  /** Az időtávhoz kötött célokról csak akkor mondunk ítéletet, ha minden futás eléri az időtávot. */
  const long = (y: number): boolean => runs.every((r) => r.done >= y - 0.1);
  const row = (name: string, v: string, doc = 'nincs mérce', band = '–', ok?: boolean): void => { out.push(`${name.padEnd(84)} ${v.padStart(30)}   ${doc.padEnd(46)}  ${band.padEnd(28)}${ok === undefined ? '' : ok ? 'rendben' : 'SÁVON KÍVÜL'}`.trimEnd()); }, head = (t: string): void => { out.push('', `== ${t}`); };
  out.push('mutató'.padEnd(84) + ' ' + 'mért'.padStart(30) + '   ' + 'mérce (dokumentált, ha más nem áll ott)'.padEnd(46) + '  cél');
  const longest = (L: readonly Spell[]): string => `${n1(L.length * h)}, ${L.length ? Math.max(...L.map((x) => x.len)) : 0} nap`;
  head('Kongresszus és elnök'); // a kezdőnapon ülésező és a futás végén félbemaradt Kongresszus nélkül
  const C = runs.flatMap((r) => r.cong.slice(1, r.err || r.years % 2 ? -1 : undefined)), U = C.filter((c) => c[1]), V = C.filter((c) => !c[1]), m = (a: number[][], i: number): number => avg(a.map((c) => c[i]));
  row('jelentős törvény Kongresszusonként: egységes / megosztott kormányzás', `${n1(m(U, 3), 2)} (${U.length}) / ${n1(m(V, 3), 2)} (${V.length})`, 'nincs az adatcsomagban', 'egységes > megosztott', U.length && V.length ? m(U, 3) > m(V, 3) : undefined);
  row('benyújtott / elakadt jelentős ügy Kongresszusonként', `${n1(m(C, 2))} / ${n1(m(C, 6))}`, 'nincs az adatcsomagban'); row('vétó Kongresszusonként (egységes / megosztott)', `${n1(m(C, 4), 2)} (${n1(m(U, 4), 2)} / ${n1(m(V, 4), 2)})`, `${n1(D.veto)} (1989–2025, minden törvény)`);
  const ve = C.reduce((s, c) => s + c[4], 0), ov = C.reduce((s, c) => s + c[5], 0); row('felülbírált vétók', `${ov} / ${ve}${ve ? ` (${pc(ov / ve)})` : ''}`, `${pc(D.over)} (1989–2025)`); row('vitalezárás: siker / szavazás', `${S('cong.cl.ok')} / ${S('cong.cl')} (${pc(S('cong.cl.ok') / Math.max(1, S('cong.cl')))})`, (() => { const c = clotureCounts().filter((x) => x.congress >= 110); return `${pc(c.reduce((s, x) => s + x.invoked, 0) / c.reduce((s, x) => s + x.votes, 0))} (110–119., jelölésekkel)`; })());
  const sh = all((r) => r.shut), sl = sh.filter((x) => !x.open).map((x) => x.len), fy = new Set(runs.flatMap((r) => r.shut.map((x) => { const t = ymd(x.d0); return r.seed + (t.y + (t.m >= 10 ? 1 : 0)); }))).size; row('leállással érintett pénzügyi évek aránya', `${pc(fy / Y)} (${sh.length} leállás)`, `${pc(D.shutFy)} (év, 1977–2026, harmadlagos)`, 'minden 3–8. év (12–35%)', fy / Y >= 0.12 && fy / Y <= 0.35);
  row('leállás hossza, nap (legrövidebb–leghosszabb, középső)', sl.length ? `${Math.min(...sl)}–${Math.max(...sl)}, középső ${n1(median(sl))}` : '–', D.shutLen, '1–43 (kiugró: 76)', sl.length ? Math.max(...sl) <= 76 : undefined); const db = all((r) => r.debt); row('adósságplafon (100 évre): emelés / patthelyzet, leghosszabb / átlépés, leghosszabb', `${n1(S('cong.debt') * h)} / ${longest(all((r) => r.dsp))} / ${longest(db)}`, `emelés ${n1((100 * debtLimitHistory().filter((x) => x.enacted >= dayOf(1977, 1, 1) && x.kind !== 'exempt').length) / 49)}; átlépés nem volt (közismert)`);
  row('kabinetjelölések megerősítése', `${pc(S('cab.conf') / Math.max(1, S('cab.conf') + S('cab.rej')))} (${S('cab.conf')} + ${S('cab.rej')})`, `${pc(D.cab)} (1977–2026)`); row('elnöki rendelet a követett területeken: évente / visszavont / megsemmisített', `${n1(S('eo.n') / Y, 2)} / ${S('eo.undo')} / ${S('eo.struck')}`, 'közismert: évi 30–60, minden tárgyban'); row('elnöki felelősségre vonás: indított / vádemelés / elmozdítás', `${S('cong.imp')} / ${S('cong.imp.house')} / ${S('cong.imp.out')}`, '4 elnöki tárgyalás 1868 óta, 0 elmozdítás');
  head('Legfelsőbb Bíróság'); const full = runs.reduce((s, r) => s + r.full[0], 0) / Math.max(1, runs.reduce((s, r) => s + r.full[1], 0)), vac = all((r) => r.vac), tm = all((r) => r.terms);
  row('teljes létszámú hónapok aránya', `${pc(full)} (magonként ${runs.map((r) => pc(r.full[0] / Math.max(1, r.full[1]), 0)).join(', ')})`, `${pc(D.full)} (1949–2026)`, '≥ 85%', full >= 0.85); row('betöltetlen helyek: darab, leghosszabb, egy évnél hosszabb', `${vac.length}, ${vac.length ? Math.max(...vac.map((x) => x.len)) : 0} nap, ${vac.filter((x) => x.len > 365).length}`, `leghosszabb kb. ${D.vacMax} nap (1949–2026)`);
  row('bírójelölés: sikeres / sikertelen', `${S('sc.app')} / ${S('sc.nom.fail')} (${pc(S('sc.app') / Math.max(1, S('sc.app') + S('sc.nom.fail')))})`, 'közismert: nagyjából négyből három'); const ju = [0, 1, 2, 3].map((i) => runs.reduce((s, r) => s + r.jud[i], 0)), part = (i: number): string => `${ju[i]} / ${ju[i + 1]} (${pc(ju[i] / Math.max(1, ju[i] + ju[i + 1]), 0)})`; row('  azonos / szembenálló szenátusi többségnél', `${part(0)}; ${part(2)}`, 'nincs összesítve az adatcsomagban', 'szembenállónál kb. fele'); row('kinevezés elnöki ciklusonként (megoszlás)', `${n1(avg(tm), 2)} (${[...new Set(tm)].sort((a, b) => a - b).map((x) => `${x}: ${tm.filter((y) => y === x).length}`).join(', ')})`, `${n1(D.app, 2)} (1949–2026)`);
  const de = all((r) => r.dec), lv = (l: string): string => { const a = de.filter((x) => x[4] === l); return `${a.filter((x) => x[3] > 0).length}/${a.length}`; }; row('döntés évente; irány: bal / jobb / iránytalan', `${n1(de.length / Y, 2)}; ${[-1, 1, 0].map((q) => pc(de.filter((x) => x[2] === q).length / Math.max(1, de.length), 0)).join(' / ')}`, 'közismert: kb. 60 ügy, 4–10 nagy horderejű'); row('megsemmisített: szövetségi / tagállami / egyéb', `${lv('us')} / ${lv('st')} / ${lv('x')}`, 'közismert: az ügyek 60–70%-ában változás');
  head('Tagállamok');
  const at = [...new Set(all((r) => r.disp.map((d) => d.y)))].sort((a, b) => a - b), dn = (y: number, f: (d: Disp) => number[]): number[] => { const L = runs.flatMap((r) => r.disp.filter((d) => d.y === y)); return DOMAINS.map((_, i) => avg(L.map((d) => f(d)[i]))); };
  out.push('a szórás területenként (a futások átlaga)'.padEnd(46) + DOMAINS.map((d) => d.padStart(8)).join('') + '   átlag'); for (const y of at) for (const [t, f] of [['minden tagállam', (d: Disp) => d.all], ['azonos párt egységes kormányzása alatt', (d: Disp) => d.same], ['a választók álláspontja', (d: Disp) => d.pub]] as const) { const v = dn(y, f); out.push(`${y} ${t}`.padEnd(46) + v.map((x) => n1(x, 3).padStart(8)).join('') + n1(avg(v), 3).padStart(8)); }
  for (const [k, t, goal] of [['all', 'tagállami szakpolitika szórása a 2027-eshez képest', '0,7–1,6× (50. és 100. év)'], ['same', 'azonos pártú tagállamokon belül', '≥ 0,5×'], ['pub', 'a választók álláspontja', 'nem omlik össze (B11)']] as const) for (const y of at.slice(1)) { const q = runs.filter((r) => r.disp.some((d) => d.y === y)).map((r) => { const a = r.disp[0][k], b = r.disp.find((d) => d.y === y)![k]; return DOMAINS.map((_, i) => b[i] / a[i]); }), L = q.map((v) => avg(v)), good = q.filter((v) => (k === 'all' ? v.every((x) => x >= 0.7 && x <= 1.6) : v.every((x) => x >= 0.5))).length;
    row(`${t}, ${y} (${y - at[0]}. év)`, `${L.map((x) => n1(x, 2)).join(', ')}×`, `minden területen a sávban: ${good}/${q.length} mag`, y - at[0] < 50 || y - at[0] > 100 ? `${goal}, itt tájékoztató` : goal, k === 'pub' || y - at[0] < 50 ? undefined : good >= 0.75 * q.length); }
  row('választási szabályt módosító tagállam (az első 50 évben)', runs.map((r) => String(Object.values(r.first).filter((y) => y < at[0] + 50).length)).join(', '), 'nincs az adatcsomagban', '≥ 20 (50 év)', !long(50) ? undefined : runs.every((r) => Object.values(r.first).filter((y) => y < at[0] + 50).length >= 20)); const ru: Record<string, number> = {}; for (const r of runs) for (const k of Object.keys(r.rules)) ru[k] = (ru[k] ?? 0) + r.rules[k]; out.push('  módosítások szabályonként: ' + (Object.keys(ru).sort((a, b) => ru[b] - ru[a]).map((k) => `${k} ${ru[k]}`).join(', ') || 'nincs'));
  const top = runs.map((r) => Object.keys(r.same).filter((k) => r.rules[k]).sort((a, b) => r.same[b] - r.same[a])[0]); row('a legelterjedtebbé vált, kezdetben kisebbségi szabály (tagállam)', runs.map((r, i) => (top[i] ? `${top[i]} ${r.same[top[i]]}` : '–')).join(', '), 'nincs mérce', '< 50', runs.every((r, i) => !top[i] || r.same[top[i]] < 50));
  for (const [k, t] of [['ref', 'törvényhozási'], ['init', 'választói kezdeményezés'], ['veto', 'törvény elleni']] as const) { const a = S(`st.bm.${k}.ok`), b = S(`st.bm.${k}.no`); row(`tagállami népszavazás (${t}): évente, elfogadva`, `${n1((a + b) / Y, 2)}, ${a + b ? pc(a / (a + b)) : '–'}`, k === 'ref' ? `${pc(D.bm)} (2026, minden fajta, ${D.bmN} kérdés)` : ''); }
  const lo = all((r) => r.loc); row('tagállami költségvetés: tartalék nélküli tagállam (átlag, legtöbb) / késedelmes évente', `${n1(avg(lo.map((x) => x[7])))}, ${Math.max(...lo.map((x) => x[7]))} / ${n1(S('st.late') / Y)}`, 'nincs mérce', 'fizetőképes');
  head('Helyi szint'); for (const [i, t] of [[1, 'megyék költségvetési helyzete (−1…1)'], [2, 'erősen feszült megyék aránya (< −0,5)'], [3, 'közép- és kisvárosok helyzete'], [4, 'iskolakörzetek helyzete'], [5, 'nagyvárosi egyenleg (bevétel arányában)']] as const) { const a = lo.map((x) => x[i]); row(t, `${n1(avg(a), 3)} (${n1(Math.min(...a), 3)}…${n1(Math.max(...a), 3)})`, 'nincs idősor az adatcsomagban'); }
  row('felülíró törvény: elfogadott évente / eltörölt / egyszerre hatályos (legtöbb)', `${n1(S('lo.preempt') / Y, 2)} / ${S('lo.repeal')} / ${Math.max(...lo.map((x) => x[6]))}`); const lr = (k: string): string => { const a = S(`lo.ref.${k}.ok`), b = S(`lo.ref.${k}.no`); return `${n1((a + b) / Y)}, ${a + b ? pc(a / (a + b), 0) : '–'}`; }; row('helyi népszavazás évente, elfogadva: kötvény | adó | alapokmány | visszahívás', ['bond', 'tax', 'charter', 'recall'].map(lr).join(' | '), 'közismert: a kötvények kb. háromnegyede');
  head('Szövetségi–tagállami viszony'); row('évente: ellenállás / saját szabály / tagállami per / szövetségi per', ['fs.nonco', 'fs.own', 'fs.suit', 'fs.fsuit'].map((k) => n1(S(k) / Y, 2)).join(' / ')); row('hatásköri ítélet: tagállam nyert, vesztett / szövetségi nyert, vesztett', `${S('fs.rul.st.won')}, ${S('fs.rul.st.lost')} / ${S('fs.rul.us.won')}, ${S('fs.rul.us.lost')}`); row('nyílt megtagadás / kizáró törvény / hatáskört visszaadó törvény', `${S('fs.defy')} / ${S('fs.pre')} / ${S('fs.dev')}`);
  for (const y of at) { const q = runs.flatMap((r) => { const p = r.pw.find((x) => x[0] === y); return p ? [p[1].map((v, i) => v - r.pw[0][1][i])] : []; }); row(`a mérleg eltérése a kezdőnapitól, ${y}: átlag (legnagyobb)`, `${n1(avg(q.flat()), 3)} (${n1(Math.max(...q.flat().map(Math.abs)), 3)})`, 'nincs mérce', y === at[0] ? '–' : 'nem kilincskerék'); }
  const last = runs.map((r) => r.pw.at(-1)![1].map((v, i) => v - r.pw[0][1][i])); out.push('  a mérleg eltérése a futások végén, területenként: ' + DOMAINS.map((d, i) => `${d} ${n1(avg(last.map((v) => v[i])), 3)}`).join(', '));
  head('Népszámlálás és körzetek'); for (const y of [...new Set(all((r) => r.cen.map((c) => c[0])))].sort((a, b) => a - b)) { const L = all((r) => r.cen.filter((c) => c[0] === y)), a = L.map((c) => c[1]); row(`${y}: áthelyezett hely, legkevesebb–legtöbb (nyertes, vesztes tagállam)`, `${n1(avg(a))}, ${Math.min(...a)}–${Math.max(...a)} (${n1(avg(L.map((c) => c[2])))}, ${n1(avg(L.map((c) => c[3])))})`, `${D.shift} hely (1960–2020)`); }
  const P = all((r) => r.plans), T = runs.length ? ['USA-0', 'USA-1'] : []; for (const [t, f] of [['törvényhozás, első párt', (p: InstRun['plans'][number]) => p[2] === 'L' && p[3] === T[0]], ['törvényhozás, második párt', (p: InstRun['plans'][number]) => p[2] === 'L' && p[3] === T[1]], ['törvényhozás, közös', (p: InstRun['plans'][number]) => p[2] === 'L' && !T.includes(p[3])], ['bizottság', (p: InstRun['plans'][number]) => p[2] === 'C'], ['bíróság', (p: InstRun['plans'][number]) => p[2] === 'J']] as const) { const a = P.filter(f).map((p) => p[4]); row(`beosztás (${t}): darab, torzítás az első párt javára, nagysága`, a.length ? `${a.length}, ${n1(avg(a), 3)}, ${n1(avg(a.map(Math.abs)), 3)}` : '0', 'nincs az adatcsomagban', t === 'bizottság' ? 'nagysága a legkisebb' : '–'); }
  row('évtizeden belüli újrarajzolás / megtámadott / megsemmisített (100 évre)', ['redist.mid', 'redist.suit', 'redist.struck'].map((k) => n1(S(k) * h)).join(' / '), `${midDecadeMaps().length} évközi térkép 2025–2026-ban`);
  head('Alkotmányos és intézményi változás'); const am = runs.map((r) => Object.values(r.am)), pr = am.map((a) => a.filter((x) => x[2] === 'congress').length), rt = runs.map((r) => r.s['amend.ok'] ?? 0), rat = (a: number[]): string => `${a.filter((x) => x > 0).length} / ${runs.length} mag (${a.join(', ')})`;
  row('Kongresszusban javasolt módosítás', rat(pr), 'nincs az adatcsomagban', '≥ 60% (100 év alatt)', !long(100) ? undefined : pr.filter((x) => x > 0).length >= 0.6 * runs.length); row('  a két ház kétharmadával továbbküldött', rat(runs.map((r) => r.s['amend.sent'] ?? 0)), 'közismert: 33 az 1789 óta eltelt időben'); row('megerősített módosítás', rat(rt), '27 kb. 235 év alatt, 1992 óta nincs (közismert)', '≤ 35% (100 év alatt)', !long(100) ? undefined : rt.filter((x) => x > 0).length <= 0.35 * runs.length);
  for (const [i, r] of runs.entries()) if (am[i].length) out.push(`  ${r.seed}: ` + am[i].map((a) => `${a[0]} (${a[3]}${a[4] ? '–' + a[4] : ''}, ${a[2] === 'congress' ? 'Kongresszus' : 'gyűlés'}: ${a[1]})`).join('; '));
  row('szövetségi szabályt módosító törvény: javasolt / elfogadott', `${S('evo.rule.prop')} / ${S('evo.rule.ok')}`); row('népszavazati megállapodás: elektorok a végén (tagállam), hatályos évek', runs.map((r) => { const l = r.npv.at(-1)!; return `${l[1]} (${l[3]}), ${r.npv.filter((x) => x[2]).length}`; }).join('; '), `a kezdőnapon ${runs[0].npv[0][1]} elektor`, 'nem magától (rules §5)'); row('  belépés / kilépés', `${S('npv.join')} / ${S('npv.leave')}`);
  const ad = all((r) => Object.values(r.adm)); row('tagállam felvétele: indított / sikeres', `${ad.length} / ${S('admit.ok')}${ad.length ? ' (' + [...new Set(ad.map((a) => a[0]))].sort().map((k) => `${k} ${ad.filter((a) => a[0] === k).length}`).join(', ') + ')' : ''}`, '1959 óta nem volt (közismert)');
  const cr = all((r) => r.cr), kinds = [...new Set(cr.map((c) => c.k))].sort(); row('alkotmányos válság: nyílt / lezárult / leghosszabb', `${cr.length} / ${cr.filter((c) => !c.open).length} / ${cr.length ? Math.max(...cr.map((c) => c.len)) : 0} nap`, 'nincs mérce', 'nem marad nyitva', cr.every((c) => !c.open || c.len < 730)); if (kinds.length) out.push('  fajtánként: ' + kinds.map((k) => `${k} ${cr.filter((c) => c.k === k).length}`).join(', '));
  for (const [i, t] of [[1, 'intézményi egészség'], [2, '  választások tisztasága'], [3, '  hatalmi ágak egyensúlya'], [4, '  normák']] as const) row(`${t}: ${at.join(', ')}; szélsők`, `${at.map((y) => n1(avg(runs.flatMap((r) => r.hp.filter((x) => x[0] === y).map((x) => x[i]))), 2)).join(', ')}; ${n1(Math.min(...all((r) => r.hp).map((x) => x[i])), 2)}–${n1(Math.max(...all((r) => r.hp).map((x) => x[i])), 2)}`, 'nincs mérce (modellmutató)');
  head('Méret és költség'); for (const [k, t, lim] of [['jan', 'legnagyobb állapot január 1-jén (bájt)', CAPS.bytesJan1], ['any', 'legnagyobb állapot a mért napokon (hó eleje, november 1–12.)', CAPS.bytesAny]] as const) { const r = [...runs].sort((a, b) => b[k][0] - a[k][0])[0]; row(t, `${r[k][0]} (${r.seed} ${iso(r[k][1])})`, 'tervezési korlát', `≤ ${lim}`, r[k][0] <= lim); }
  const ms = runs.flatMap((r) => r.ms.slice(2).filter((x) => x[0] % 10 !== 1 && x[0] % 10 !== 0)), dec = runs.flatMap((r) => r.ms.filter((x) => x[0] % 10 === 1)); row('falióra-idő évente: középső, legrosszabb (ms)', `${n1(median(ms.map((x) => x[1])), 0)}, ${n1(Math.max(...ms.map((x) => x[1])), 0)}`, 'tervezési korlát', '≤ 300 (csendes gépen)', median(ms.map((x) => x[1])) <= 300); row('processzoridő évente: középső, legrosszabb (ms)', `${n1(median(ms.map((x) => x[2])), 0)}, ${n1(Math.max(...ms.map((x) => x[2])), 0)}`);
  if (dec.length) row('  a körzetrajzolás évei (…1): középső falióra / processzor (ms)', `${n1(median(dec.map((x) => x[1])), 0)} / ${n1(median(dec.map((x) => x[2])), 0)}`); const L = all((r) => r.load); if (L.length) row('  a gép terhelése a futás alatt (átlag, legnagyobb)', `${n1(avg(L))}, ${n1(Math.max(...L))}`, `${cpus().length} mag`);
  out.push('', 'futások: ' + runs.map((r) => `${r.seed} ${r.done.toFixed(1)}/${r.years} év${r.err ? ` MEGSZAKADT ${r.err.d}: ${r.err.m}` : ''}${r.bad.length ? `, ellenőrzési hibafajta ${r.bad.length}` : ''}`).join('\n         ')); for (const r of runs) for (const b of r.bad) out.push(`  ${r.seed}: ${b}`);
  return out.join('\n');
}

/** `intezmeny <mag,mag,…> <évek> [fájl]`: a nyers mérés minden mag után a fájlba kerül; `intezmeny fajl <fájl>`: jelentés egy korábbi mérésből. */
function institutions(argv: readonly string[]): void {
  if (argv[0] === 'fajl') { console.log(reportInst(argv[1].split(',').flatMap((f) => JSON.parse(readFileSync(f, 'utf8')) as InstRun[]))); return; }
  const seeds = (argv[0] ?? 'i1,i2,i3').split(',').filter(Boolean), years = Number(argv[1] ?? 40), runs: InstRun[] = []; if (!(years > 0)) throw new Error('hibás évszám: ' + argv[1]);
  for (const s of seeds) { runs.push(measureInst(s, years)); if (argv[2]) writeFileSync(argv[2], JSON.stringify(runs)); } console.log(reportInst(runs));
}

if (process.argv[2] === 'telepules') { const L = await import('./fic-lab.ts'), [seeds = 'f1,f2,f3', years = '25', file] = process.argv.slice(3); if (!FIC.fic || !file) throw new Error('telepules: --fic <modul> és fájl kell'); L.runAll(seeds, file, (s) => L.engineRun(FIC.fic!, s, Number(years))); process.exit(0); }
if (process.argv[2] === 'valasztas') { if (FIC.fic) throw new Error('a választási jelentés a világmodul nélkül készül'); await (await import('./usa-lab-elections.ts')).main(process.argv.slice(3)); process.exit(0); }
if (process.argv[2] === 'intezmeny') { institutions(process.argv.slice(3)); process.exit(0); }
const seed = process.argv[2] ?? 'usa-lab', years = Number(process.argv[3] ?? 12), log = (...a: unknown[]): void => console.log(...a);
const make = (s: string): World => newGame({ seed: s, mode: 'observer', country: 'HUN' }), size = (x: unknown): number => JSON.stringify(x)?.length ?? 0;
const q = (a: number[], p: number): number => a[Math.min(a.length - 1, Math.floor(a.length * p))] ?? 0;

// ---------------------------------------------------------------- építési idő
const worlds = Array.from({ length: 9 }, (_, i) => make(i ? `${seed}/${i}` : seed)), T = worlds.map((w) => { const t = performance.now(); initUs(w, FIC); return performance.now() - t; });
const w = worlds[0], us = w.us!, warm = T.slice(1).sort((a, b) => a - b);

// ---------------------------------------------------------------- kezdőállapot
const summary = startSummary(w), fed = (u: UsState): string => { const h = tallyFed(u, 'H'), s = tallyFed(u, 'S'), g = tallyStates(u).gov, [a, b] = u.env.top; return `képviselőház ${h.seats[a] ?? 0}–${h.seats[b] ?? 0}, független ${h.ind}, üres ${h.vac}; Szenátus ${s.seats[a] ?? 0}–${s.seats[b] ?? 0}, független ${s.ind}, üres ${s.vac}; kormányzók ${g[a] ?? 0}–${g[b] ?? 0}`; };
log(`\n== Kezdőállapot (${iso(w.day)}, mag: ${seed})`); log(fed(us)); log(`dokumentált elemek: ${summary.doc}, becsült helyek: ${summary.est}, függő változások: ${summary.pend.length}, ellenőrzési hibák: ${validate(w).length}`);
const byDay = new Map<number, number>(); for (const p of summary.pend) byDay.set(p.d, (byDay.get(p.d) ?? 0) + 1); log('függő változások naponta: ' + [...byDay].map(([d, n]) => `${iso(d)}: ${n}`).join(', '));

const box = (u: UsState): Map<string, number> => new Map(Object.entries(u).map(([k, v]): [string, number] => [k, size(v)])), at0 = box(us), total0 = size(us);

// ---------------------------------------------------------------- lépések ideje: négy év
// kétszer mérve: a folyamat első futása a fordító bemelegedését és az első használatkor kibomló táblákat is tartalmazza, a második (másik világon) az üzemi érték
// szerkezeti hónap: február, május, augusztus, november (ekkor frissül a pártok képe, és ekkor fut a választói modell szerkezeti számítása)
const KINDS = ['csendes nap', 'vasárnap', 'hónap eleje', 'szerkezeti hónap', 'január 1.', 'naptári tétel napja'] as const, LIMIT = [0.02, 2, 12, 12, 12, 80];
interface Times { S: number[][]; slow: [number, string][] }
function timing(s: string): Times {
  const o: Times = { S: KINDS.map(() => []), slow: [] }, v = make(s); initUs(v, FIC); const stop = v.day + 1461;
  while (v.day < stop) {
    v.day++; const t = ymd(v.day), cal = v.us!.el.cal, due = cal.length > 0 && cal[0][0] <= v.day; if (t.d === 1) labEconomy(v);
    const a = performance.now(); if (t.d === 1) usMonth(v); usDay(v); const ms = performance.now() - a, k = t.d === 1 ? (t.m === 1 ? 4 : t.m % 3 === 2 ? 3 : 2) : due ? 5 : weekday(v.day) === 0 ? 1 : 0; o.S[k].push(ms); o.slow.push([ms, iso(v.day)]);
  }
  return o;
}
const runs: [string, Times][] = [['első futás a folyamatban', timing(`${seed}/idő`)], ['második futás', timing(`${seed}/idő2`)]];

// ---------------------------------------------------------------- évek
const KEEP = ['P', 'VP', 'C', 'J', 'H', 'D', 'S', 'G', 'LG', 'AG', 'SS', 'M'] as const;
const people = (u: UsState): string => { const P = Object.values(u.ppl.a), n = (f: (p: (typeof P)[number]) => boolean): number => P.filter(f).length; return `kitalált: hivatalban ${n((p) => p.of !== undefined)}, várományos ${n((p) => p.of === undefined && p.out === undefined && p.dead === undefined)}, visszavonult vagy elhunyt ${n((p) => p.of === undefined && (p.out !== undefined || p.dead !== undefined))}; valós pályacsonk ${Object.keys(u.ppl.r).length}`; };
const real = (u: UsState): string => { let n = 0, r = 0; const by = KEEP.map((k) => { const L = officesOf(u, k); let a = 0; for (const of of L) if (isReal(holder(u, of)?.h ?? '')) a++; n += L.length; r += a; return `${k} ${pc(a / Math.max(1, L.length), 0)}`; }); return `összesen ${pc(r / n)} (${r}/${n}); ${by.join(', ')}`; };
const rows: string[] = [], year = (): void => {
  rows.push(`\n${ymd(w.day).y}: ${size(us)} bájt; ${fed(us)}; megítélés ${us.env.ap.toFixed(1)}; programtávolság ${polarisation(us).toFixed(3)}`, `  valós betöltők: ${real(us)}`, `  személyek: ${people(us)}`);
  for (const p of live(us)) { const c = currents(p); rows.push(`  ${p.n}: szavazatarány ${pc(p.v)}, szervezettség ${pc(p.org, 0)}${c.length > 1 ? '; ' + c.map((x) => `${x.n} ${pc(x.w, 0)}`).join(', ') : ''}`); }
};
year(); const end = w.day + Math.round(years * 365.25), r0 = performance.now(); let bad = 0, last = ymd(w.day).y; while (w.day < end) { labStep(w); const t = ymd(w.day); if (t.d === 1) bad += validate(w).length; if (t.y !== last && t.m === 1 && t.d === 2) { last = t.y; year(); } }
const run = performance.now() - r0;

log(`\n== Méret tárolónként (bájt; indulás → ${years} év után; korlát: ${CAPS.bytesStart} induláskor, ${CAPS.bytesJan1} január 1-jén)`); const at1 = box(us);
for (const [k, n] of [...at0].sort((a, b) => b[1] - a[1])) log(`${k.padEnd(8)}${String(n).padStart(9)}${String(at1.get(k) ?? 0).padStart(9)}`); log(`${'összesen'.padEnd(8)}${String(total0).padStart(9)}${String(size(us)).padStart(9)}`);
log(`\n== Építési idő (ms)\nelső hívás (az adatcsomag kibontásával) ${T[0].toFixed(0)}; további világok: legjobb ${warm[0].toFixed(1)}, középső ${q(warm, 0.5).toFixed(1)}, legrosszabb ${warm.at(-1)!.toFixed(1)} (korlát 40)`);
for (const [name, { S, slow }] of runs) {
  log(`\n== Lépések ideje négy év alatt, ${name} (ms)\n` + 'fajta'.padEnd(22) + ['darab', 'középső', '90%', 'legnagyobb', 'korlát'].map((x) => x.padStart(12)).join(''));
  KINDS.forEach((k, i) => { const a = S[i].sort((x, y) => x - y); if (a.length) log(k.padEnd(22) + [String(a.length), q(a, 0.5).toFixed(3), q(a, 0.9).toFixed(3), a.at(-1)!.toFixed(2), String(LIMIT[i])].map((x) => x.padStart(12)).join('') + (q(a, 0.5) > LIMIT[i] ? '  a középső érték a korlát fölött' : a.at(-1)! > LIMIT[i] ? '  a legnagyobb a korlát fölött' : '')); });
  const sum = slow.reduce((s, x) => s + x[0], 0); log(`négy év összesen ${sum.toFixed(0)} ms, évente ${(sum / 4).toFixed(0)} ms; a leglassabb napok: ` + slow.sort((a, b) => b[0] - a[0]).slice(0, 6).map(([m, d]) => `${d} ${m.toFixed(1)}`).join(', '));
}
log(`\n== ${years} év (havi ellenőrzéssel ${run.toFixed(0)} ms; ellenőrzési hibák: ${bad}; a tartalmi őr által visszatartott bejegyzések: ${us.log.bad})`); for (const r of rows) log(r);
