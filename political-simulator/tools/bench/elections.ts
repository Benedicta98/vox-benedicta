// Választási hatalomváltás a szimulációban a választás előtti osztály szerint:  node tools/bench/elections.ts <játszott ország> <mag> <évek> > ki.json
const APP = process.env.APP ?? new URL('../..', import.meta.url).pathname.replace(/\/$/, ''); const { newGame } = await import(APP + '/src/game/newgame.ts'); const { tick } = await import(APP + '/src/game/tick.ts'); const { tilt } = await import(APP + '/src/polity/regime.ts');
const [, , cc = 'HUN', seed = 'a1', yrs = '25'] = process.argv; const w: any = newGame({ seed, mode: 'observer', country: cc }); const d0 = w.day;
const leadOf = (c: any): string => c.parties.filter((p: any) => p.inGov).sort((a: any, b: any) => b.seats - a.seats)[0]?.id ?? '';
const snap = (c: any) => ({ r: c.pol.regime, lead: leadOf(c), el: c.lastElection, sup: c.parties.reduce((a: number, p: any) => a + (p.inGov ? p.support : 0), 0), tl: tilt(c), sat: c.satisfaction, n: c.pol.log.length, no: c.govNo, ten: (w.day - c.govSince) / 365.25, junta: !!c.pol.junta, tr: c.pol.tr?.k ?? '', unel: !!c.pol.unel });
const prev: Record<string, any> = {}; const out: any[] = []; let m = -1; const hist: Record<string, number[]> = {}; const scoresOf = (await import(APP + '/src/polity/dims.ts')).scores; const demH: Record<string, number[]> = {};
for (const c of Object.values(w.countries) as any[]) if (c.pol && c.id !== w.nation?.id) prev[c.id] = snap(c);
while (w.day - d0 < 365.25 * +yrs) { tick(w); const mm = Math.floor((w.day - d0) / 15); if (mm === m) continue; m = mm;
  for (const c of Object.values(w.countries) as any[]) { const p = prev[c.id]; if (!p) continue; const s = snap(c); (hist[c.id] ??= []).push(s.r); (demH[c.id] ??= []).push(+scoresOf(c.pol.i).dem.toFixed(3));
    if (s.el !== p.el) { const ks = c.pol.log.slice(p.n).map((e: any) => e.k).filter((k: string) => ['breakthrough', 'disputed', 'annul', 'founding', 'squeeze', 'chamber'].includes(k));
      out.push([c.id, +((w.day - d0) / 365.25).toFixed(1), p.r, p.lead && s.lead !== p.lead ? 1 : 0, +p.sup.toFixed(3), +p.tl.toFixed(2), Math.round(p.sat), ks.join(','), p.lead ? 1 : 0, +p.ten.toFixed(1), p.junta ? 1 : 0, p.tr, p.unel ? 1 : 0, c.inst.system, hist[c.id].length - 1]); }
    prev[c.id] = s; } }
for (const e of out) { const h = hist[e[0]], dh = demH[e[0]], i = e[14]; e.push([3, 5, 10].map((y) => h[i + Math.round(y * 24.35)] ?? -1), [3, 5, 10].map((y) => (dh[i + Math.round(y * 24.35)] === undefined ? null : +(dh[i + Math.round(y * 24.35)] - dh[Math.max(0, i - 1)]).toFixed(3)))); }
console.log(JSON.stringify(out));
