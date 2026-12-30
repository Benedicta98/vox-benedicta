// A hirtelen romlás (egy naptári év alatt legalább két osztály) gyakorisága csoportonként: jövedelem, ellensúlyok, a besorolás kora szerint.
//   node tools/bench/breakdowns.ts <ország> <mag> <évek> > ki.json   → JSON-sorok: [osztály, egy főre jutó GDP, ellensúlyok, választások, romlott-e, katonai vezetés-e az év elején]
const APP = process.env.APP ?? new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const { newGame } = await import(`${APP}/src/game/newgame.ts`); const { tick } = await import(`${APP}/src/game/tick.ts`); const { I } = await import(`${APP}/src/polity/dims.ts`);
const [cc, seed, yrs] = [process.argv[2] ?? 'HUN', process.argv[3] ?? 'a1', Number(process.argv[4] ?? 25)];
const w: any = newGame({ seed, mode: 'observer', country: cc }); const days = Math.round(yrs * 365.25); let yr = -1; const jan: Record<string, any> = {}, rows: any[] = [];
for (let d = 0; d < days; d++) { tick(w); const y = new Date(w.day * 864e5).getUTCFullYear(); if (y === yr) continue; yr = y;
  for (const c of Object.values(w.countries) as any[]) { const P = c.pol; if (!P) continue; const k = P.regime, j = jan[c.id];
    if (j) rows.push([j.k, Math.round(j.g), +j.ch.toFixed(2), +j.el.toFixed(2), k - j.k, j.ju ? 1 : 0, c.id, y - 1]);
    jan[c.id] = { k, g: (1000 * (P.xr ?? c.eco.gdp / c.eco.real) * c.eco.real) / Math.max(0.001, c.demo.pop), ch: P.i[I.checks], el: P.i[I.elect], ju: !!P.junta }; } }
console.log(JSON.stringify(rows));
