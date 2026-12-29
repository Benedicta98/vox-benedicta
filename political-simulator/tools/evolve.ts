/**
 * Hosszú távú politikai valószerűség mérése egy játékos nélküli világban: rezsimek, állam- és kormányformák, pártrendszerek,
 * a pártok ideológiai mozgása, kormányváltások és vezetőváltások, országonkénti pályák (több mag összevetéséhez).
 *
 *   node tools/evolve.ts [ország] [évek] [mag] [forgatókönyv|-] [--json]
 *
 * A kimenet egyetlen futás összegzése; több futás összevetését (ismétlődő pályák, szórás) a hívó végzi.
 * A mércék forrása: docs/POLITIKAI_RENDSZER.md („Mérési eredmények”). A program csak mér, a motor állapotát nem módosítja.
 */
import { newGame } from '../src/game/newgame.ts'; import { tick } from '../src/game/tick.ts'; import { ymd } from '../src/core/calendar.ts';
import { ROW } from '../src/world/data.ts'; import { D, scores } from '../src/polity/dims.ts';
import type { Country, World } from '../src/world/types.ts';

/** a dokumentált mércével (V-Party) összevethető hat dimenzió */
const K6 = [D.econ, D.soc, D.nat, D.dem, D.rad, D.pop];
const q = (l: number[], p: number): number => (l.length ? +[...l].sort((a, b) => a - b)[Math.floor(p * (l.length - 1))].toFixed(4) : NaN);
const leadOf = (c: Country): string => [...c.parties].filter((p) => p.inGov).sort((a, b) => b.seats - a.seats)[0]?.id ?? '-';
/** a pártok tényleges száma (Laakso–Taagepera) a támogatottságból */
const enp = (c: Country): number => { const s = c.parties.reduce((a, p) => a + p.support, 0) || 1; return 1 / c.parties.reduce((a, p) => a + (p.support / s) ** 2, 0); };
const sov = (w: World): Country[] => Object.values(w.countries).filter((c) => c.id !== w.focus && ROW.get(c.id)?.sov && c.pol);

export interface Evolve {
  country: string; seed: string; years: number; secs: number;
  /** országok száma rezsimtípusonként évtizedenként (az első sor a kezdőnap) */ regimes: number[][];
  /** rezsimváltások: „honnan>hová” → darab; és a váltások listája */ trans: Record<string, number>; changes: [string, number, number, number][];
  /** országonkénti rezsimpálya: „kezdő:év>új:év>új…” (több mag összevetéséhez) */ paths: Record<string, string>;
  /** államforma- és kormányforma-váltások: [ország, év, „form”|„system”, honnan, hová] */ forms: [string, number, string, string, string][];
  /** a vezető kormánypárt váltása a kiinduló rezsimtípus szerint (0…5): választás, váltás, legalább négy választást tartó ország, ebből soha nem váltó, leghosszabb sorozat */
  turnover: { el: number; ch: number; n4: number; never: number; longest: number }[];
  /** választási ingadozás (Pedersen, százalékpont) mediánja a kiinduló rezsimtípus szerint */ vol: number[];
  /** a kormányfő személyének váltásai a kiinduló rezsimtípus szerint: országok, váltások, egyetlen váltás nélküli országok */ heads: { n: number; ch: number; none: number }[];
  /** a pártok tényleges számának átlaga a (kezdőnapi) demokráciákban, évtizedenként */ enp: number[];
  /** pártok: a kezdőnapon létezők, közülük a végén is élők; a szimulációban születettek, közülük a végén élők */ parties: { start: number; survive: number; born: number; bornAlive: number };
  /** a kezdőnapi pártok elmozdulása (hat dimenzió RMS-távolsága) a megadott évek után: [n, alsó kvartilis, medián, felső kvartilis, 90%] */ move: Record<string, number[]>;
  /** dimenziónkénti medián abszolút elmozdulás a futás végén (econ, soc, nat, dem, rad, pop) */ moveDim: number[];
  /** a jelleg változása a futás végén a kezdőnapi pártoknál (két pontnál nagyobb elmozdulások száma) */ style: Record<string, number>;
  /** az átlagos demokráciaindex évtizedenként */ dem: number[];
  /** a pártrendszer megújulása a dokumentált mércével (V-Party) azonos mértékben, a megadott évek után: a kezdőnapon legalább 5%-os pártok közül hány százalék
   *  legalább 5%-os ekkor is [minden ország, csak a kezdőnapi demokráciák], és a kezdőnapon még nem létező pártok aránya a legalább 5%-os pártok szavazatai között (országok mediánja, felső kvartilise) */
  renew: Record<string, { n: number; keep: number; keepDem: number; newMed: number; newQ3: number }>;
  /** a demokráciaindex abszolút elmozdulása a kezdőnaphoz képest a megadott évek után: az összes ország kvartilisei és 90%-a, majd a kiinduló rezsim szerint [medián, 90%] */
  demMove: Record<string, { all: number[]; by: number[][]; up: number; down: number }>;
}

export function evolveRun(country: string, years: number, seed: string, scenario?: string): Evolve {
  const t0 = Date.now(), w = newGame({ seed, mode: 'observer', country, ...(scenario ? { scenario } : {}) });
  for (let i = 0; i < 35; i++) tick(w); // a politikai profilok az első hónap végére készülnek el
  const start = w.day, end = start + Math.round(years * 365.25), L = sov(w), r0 = new Map(L.map((c) => [c.id, c.pol!.regime]));
  const v0 = new Map<string, number[]>(), ids0 = new Set<string>(); for (const c of L) for (const p of c.parties) { ids0.add(c.id + '/' + p.id); if (p.ideo && p.support > 0.03) v0.set(c.id + '/' + p.id, [...p.ideo.v]); }
  const big0 = new Map(L.map((c) => [c.id, new Set(c.parties.filter((p) => p.support >= 0.05).map((p) => p.id))])), all0 = new Map(L.map((c) => [c.id, new Set(c.parties.map((p) => p.id))])), renew: Evolve['renew'] = {};
  const dem0 = new Map(L.map((c) => [c.id, scores(c.pol!.i).dem])), demMove: Evolve['demMove'] = {};
  const seen = new Set(ids0), lead = new Map(L.map((c) => [c.id, [leadOf(c)]])), lastEl = new Map(L.map((c) => [c.id, { day: c.lastElection ?? 0, sh: Object.fromEntries(c.parties.map((p) => [p.id, p.support])) }]));
  const volL: number[][] = [[], [], [], [], [], []], hd = new Map(L.map((c) => [c.id, { name: c.leader, ch: 0 }])), fm = new Map(L.map((c) => [c.id, { form: c.pol!.form, sys: c.inst.system as string }]));
  const forms: Evolve['forms'] = [], regimes: number[][] = [], enpL: number[] = [], dem: number[] = [], move: Evolve['move'] = {}, marks = [10, 20, 30, 50, 75, 100].filter((y) => y <= years);
  const count = (): void => { const n = [0, 0, 0, 0, 0, 0]; let e = 0, k = 0, d = 0; for (const c of sov(w)) { n[c.pol!.regime]++; d += scores(c.pol!.i).dem; if ((r0.get(c.id) ?? 9) <= 1) { e += enp(c); k++; } } regimes.push(n); enpL.push(+(e / Math.max(1, k)).toFixed(2)); dem.push(+(d / Math.max(1, sov(w).length)).toFixed(4)); };
  const dist = (id: string, v: number[]): number => { const a = v0.get(id)!; return Math.sqrt(K6.reduce((s, k) => s + (v[k] - a[k]) ** 2, 0) / K6.length); };
  count(); let nextDec = start + 3652.5, mi = 0, m = 0;
  while (w.day < end) { tick(w); if (++m % 30) continue; const y = ymd(w.day).y;
    for (const c of sov(w)) { const le = lastEl.get(c.id); if (!le) continue;
      for (const p of c.parties) seen.add(c.id + '/' + p.id);
      if ((c.lastElection ?? 0) > le.day) { const sh = Object.fromEntries(c.parties.map((p) => [p.id, p.support])); let v = 0; for (const k of new Set([...Object.keys(sh), ...Object.keys(le.sh)])) v += Math.abs((sh[k] ?? 0) - (le.sh[k] ?? 0)); volL[r0.get(c.id)!].push(50 * v); lastEl.set(c.id, { day: c.lastElection!, sh }); lead.get(c.id)!.push(leadOf(c)); }
      const h = hd.get(c.id)!; if (c.leader !== h.name) { h.name = c.leader; h.ch++; }
      const f = fm.get(c.id)!; if (c.pol!.form !== f.form) { forms.push([c.id, y, 'form', f.form, c.pol!.form]); f.form = c.pol!.form; } if (c.inst.system !== f.sys) { forms.push([c.id, y, 'system', f.sys, c.inst.system]); f.sys = c.inst.system; } }
    if (w.day >= nextDec) { count(); nextDec += 3652.5; }
    if (mi < marks.length && w.day >= start + 365.25 * marks[mi]) { const l: number[] = []; for (const c of sov(w)) for (const p of c.parties) if (p.ideo && v0.has(c.id + '/' + p.id)) l.push(dist(c.id + '/' + p.id, p.ideo.v)); { let n = 0, k = 0, nd = 0, kd = 0; const nw: number[] = [];
        for (const c of sov(w)) { const b0 = big0.get(c.id), a0 = all0.get(c.id); if (!b0 || !a0 || !b0.size) continue; const now = c.parties.filter((p) => p.support >= 0.05); if (!now.length) continue; const ids = new Set(now.map((p) => p.id)), dem = (r0.get(c.id) ?? 9) <= 1;
          for (const id of b0) { n++; if (dem) nd++; if (ids.has(id)) { k++; if (dem) kd++; } } const tot = now.reduce((a, p) => a + p.support, 0); nw.push(now.filter((p) => !a0.has(p.id)).reduce((a, p) => a + p.support, 0) / tot); }
        renew[String(marks[mi])] = { n, keep: Math.round((100 * k) / Math.max(1, n)), keepDem: Math.round((100 * kd) / Math.max(1, nd)), newMed: Math.round(100 * q(nw, 0.5)), newQ3: Math.round(100 * q(nw, 0.75)) }; }
      { const all: number[] = [], by: number[][] = [[], [], [], [], [], []]; let up = 0, down = 0; for (const c of sov(w)) { const a = dem0.get(c.id); if (a === undefined) continue; const dd = scores(c.pol!.i).dem - a; all.push(Math.abs(dd)); by[r0.get(c.id)!].push(Math.abs(dd)); if (dd > 0.02) up++; else if (dd < -0.02) down++; }
        demMove[String(marks[mi])] = { all: [q(all, 0.25), q(all, 0.5), q(all, 0.75), q(all, 0.9)], by: by.map((l) => [q(l, 0.5), q(l, 0.9)]), up, down }; }
      move[String(marks[mi++])] = [l.length, q(l, 0.25), q(l, 0.5), q(l, 0.75), q(l, 0.9)]; }
  }
  if (regimes.length < 1 + Math.floor(years / 10)) count();
  const trans: Record<string, number> = {}, changes: Evolve['changes'] = [], paths: Record<string, string> = {};
  for (const c of sov(w)) { const P = c.pol!; paths[c.id] = String(P.r0) + P.hist.map((h) => `:${ymd(h[0]).y}>${h[2]}`).join(''); for (const h of P.hist) { changes.push([c.id, ymd(h[0]).y, h[1], h[2]]); const k = `${h[1]}>${h[2]}`; trans[k] = (trans[k] ?? 0) + 1; } }
  changes.sort((a, b) => a[1] - b[1]);
  const turnover = [0, 1, 2, 3, 4, 5].map(() => ({ el: 0, ch: 0, n4: 0, never: 0, longest: 0 })), heads = [0, 1, 2, 3, 4, 5].map(() => ({ n: 0, ch: 0, none: 0 }));
  for (const c of sov(w)) { const r = r0.get(c.id); if (r === undefined) continue; const l = lead.get(c.id)!, T = turnover[r]; let e = 0, k = 0, run = 1;
    for (let i = 1; i < l.length; i++) { e++; if (l[i] !== l[i - 1]) { k++; run = 1; } else run++; T.longest = Math.max(T.longest, run); } T.el += e; T.ch += k; if (e >= 4) { T.n4++; if (!k) T.never++; }
    const h = hd.get(c.id)!; heads[r].n++; heads[r].ch += h.ch; if (!h.ch) heads[r].none++; }
  let survive = 0, born = 0, bornAlive = 0; const alive = new Set<string>(); for (const c of sov(w)) for (const p of c.parties) alive.add(c.id + '/' + p.id);
  for (const id of ids0) if (alive.has(id)) survive++; for (const id of seen) if (!ids0.has(id)) { born++; if (alive.has(id)) bornAlive++; }
  const per: number[][] = K6.map(() => []), style: Record<string, number> = { radUp: 0, radDown: 0, popUp: 0, popDown: 0, demUp: 0, demDown: 0, lawUp: 0, lawDown: 0, n: 0 };
  for (const c of sov(w)) for (const p of c.parties) { const a = v0.get(c.id + '/' + p.id); if (!a || !p.ideo) continue; style.n++; K6.forEach((k, i) => per[i].push(Math.abs(p.ideo!.v[k] - a[k])));
    for (const [nm, k] of [['rad', D.rad], ['pop', D.pop], ['dem', D.dem], ['law', D.law]] as [string, number][]) { const d = p.ideo.v[k] - a[k]; if (d > 0.02) style[nm + 'Up']++; else if (d < -0.02) style[nm + 'Down']++; } }
  return { country, seed, years, secs: Math.round((Date.now() - t0) / 1000), regimes, trans, changes, paths, forms, turnover, vol: volL.map((l) => q(l, 0.5)), heads, enp: enpL, parties: { start: ids0.size, survive, born, bornAlive }, move, moveDim: per.map((l) => q(l, 0.5)), style, dem, renew, demMove };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2), json = args.includes('--json'), [country = 'DEU', years = '50', seed = 'e1', scenario] = args.filter((a) => a !== '--json');
  const r = evolveRun(country, +years, seed, scenario && scenario !== '-' ? scenario : undefined);
  if (json) console.log(JSON.stringify(r));
  else {
    const N = ['lib. dem.', 'vál. dem.', 'hibrid', 'vers. aut.', 'zárt aut.', 'totális'];
    console.log(`${r.country} ${r.years} év, mag: ${r.seed} (${r.secs} mp)`);
    console.log('rezsimek évtizedenként:', r.regimes.map((x) => x.join('/')).join('  '));
    console.log('rezsimváltások:', Object.entries(r.trans).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k.split('>').map((x) => N[+x]).join('→')} ${n}`).join(', ') || 'nincs');
    console.log('állam- és kormányforma-váltások:', r.forms.length ? r.forms.map((f) => `${f[0]} ${f[1]} ${f[3]}→${f[4]}`).join(', ') : 'nincs');
    r.turnover.forEach((t, i) => { if (t.el) console.log(`  ${N[i].padEnd(11)} választás ${t.el}, vezetőpárt-váltás ${t.ch} (${Math.round((100 * t.ch) / t.el)}%), soha nem váltott ${t.never}/${t.n4}, leghosszabb sorozat ${t.longest}, ingadozás medián ${r.vol[i]}`); });
    r.heads.forEach((h, i) => { if (h.n) console.log(`  ${N[i].padEnd(11)} kormányfőváltás országonként ${(h.ch / h.n).toFixed(1)}, váltás nélkül ${h.none}/${h.n}`); });
    console.log('pártok tényleges száma a demokráciákban:', r.enp.join(' → '), '| pártok: kezdő', r.parties.start, 'megmaradt', r.parties.survive, 'született', r.parties.born, 'közülük él', r.parties.bornAlive);
    console.log('elmozdulás (n, kvartilisek, 90%):', Object.entries(r.move).map(([y, v]) => `${y} év: ${v.slice(1).join(' / ')} (n=${v[0]})`).join(' | '));
    console.log('jelleg:', JSON.stringify(r.style), '| demokráciaindex:', r.dem.join(' → '));
    console.log('a demokráciaindex elmozdulása (kvartilisek, 90%; javult/romlott):', Object.entries(r.demMove).map(([y, v]) => `${y} év: ${v.all.join(' / ')} (${v.up}/${v.down})`).join(' | '));
    console.log('pártrendszer megújulása (a kezdő ≥5%-os pártokból megvan; új pártok aránya, medián / felső kvartilis):', Object.entries(r.renew).map(([y, v]) => `${y} év: ${v.keep}% (demokráciák: ${v.keepDem}%), új: ${v.newMed}% / ${v.newQ3}%`).join(' | '));
  }
}
