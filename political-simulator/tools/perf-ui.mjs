/**
 * Teljesítménymérő a kész oldalhoz (fejnélküli Chromium, szoftveres rajzolás).
 *   node tools/perf-ui.mjs [mérések] [--page új.html] [--base régi.html] [--runs 3] [--secs 5] [--quality low,high] [--size 1440x860] [--json fájl] [--check]
 * Mérések (vesszővel): start, hidden, speed, save, scenes, context; alapértelmezés: hidden.
 *   start    betöltési idő, fordított programok, feltöltések, hosszú feladatok, az első terem megnyitása hidegen
 *   hidden   rajzolás, amikor a színpad nem látszik vagy nyugalomban van
 *   speed    nap/másodperc teljes sebességnél, az idő megoszlása (szimuláció, felület, színpad)
 *   save     tízéves futás alapértelmezett automatikus mentéssel és anélkül, felváltva
 *   scenes   rajzolási hívások és háromszögek képkockánként, mind a kilenc helyszínen
 *   context  a WebGL-környezet elvesztése és visszaállítása hat nézetben; kikapcsolt mozgásnál a visszaállt képnek a korábbival kell egyeznie
 * A gép terhelése változik: a két oldalt (--base és --page) minden körben felváltva méri, és a középértékek arányát írja ki.
 * --check: hibával lép ki, ha rejtett vagy nyugvó színpad rajzol, ha egy arány túllépi a határt, vagy ha a visszaállítás nem sikerül.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const opt = (name, def) => (argv.includes(`--${name}`) ? argv[argv.indexOf(`--${name}`) + 1] : def);
const what = (argv[0] && !argv[0].startsWith('--') ? argv[0] : 'hidden').split(',');
const PAGE = path.resolve(opt('page', path.join(root, 'dist/index.html')));
const BASE = opt('base', '') && path.resolve(opt('base', ''));
const RUNS = +opt('runs', 1), SECS = +opt('secs', 5), QUAL = opt('quality', 'low').split(',');
const [W, H] = opt('size', '1440x860').split('x').map(Number), CHECK = argv.includes('--check');
/** megengedett arány (új / régi); az abszolút idő a közös, változó terhelésű gépen semmit sem mond */
const LIMIT = { 'start.low.cpu': 1.1, 'start.low.első terem.cpu': 1.05, 'start.off.cpu': 1.05, 'save.ratio': 1.1 };
const builds = [...(BASE ? [['régi', BASE]] : []), ['új', PAGE]];
const load = () => fs.readFileSync('/proc/loadavg', 'utf8').split(' ')[0];
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : NaN; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** mérőszámok a lapon: minden rajzolási hívás, háromszög, feltöltés, programfordítás és hosszú feladat */
function probe([quality, autosave]) {
  if (!localStorage.getItem('gps.settings')) localStorage.setItem('gps.settings', JSON.stringify({ quality, autosave, voice: 'off', autoData: false }));
  const G = (window.__gl = { draws: 0, inst: 0, tris: 0, tex: 0, texB: 0, buf: 0, bufB: 0, prog: 0 }), P = WebGL2RenderingContext.prototype;
  const on = (n, f) => { const o = P[n]; P[n] = function (...a) { f(a); return o.apply(this, a); }; };
  const T = (m, c) => (m === 4 ? c / 3 : m === 5 || m === 6 ? Math.max(0, c - 2) : 0);
  on('drawArrays', (a) => { G.draws++; G.tris += T(a[0], a[2]); });
  on('drawElements', (a) => { G.draws++; G.tris += T(a[0], a[1]); });
  on('drawArraysInstanced', (a) => { G.draws++; G.inst++; G.tris += T(a[0], a[2]) * a[3]; });
  on('drawElementsInstanced', (a) => { G.draws++; G.inst++; G.tris += T(a[0], a[1]) * a[4]; });
  on('texImage2D', (a) => { G.tex++; if (a.length >= 9) G.texB += a[3] * a[4] * 4; });
  on('texSubImage2D', () => { G.tex++; });
  on('bufferData', (a) => { G.buf++; G.bufB += a[1]?.byteLength ?? (+a[1] || 0); });
  on('bufferSubData', () => { G.buf++; });
  on('linkProgram', () => { G.prog++; });
  window.__boot = {}; window.__long = [];
  const poll = () => { if (window.sim && window.sim.boot === null) { window.__boot.ready = performance.now(); return; } requestAnimationFrame(poll); };
  requestAnimationFrame(poll);
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push(e.duration); }).observe({ entryTypes: ['longtask'], buffered: true }); } catch { /* nem támogatott */ }
}
async function open(file, { quality = 'low', autosave = 0, w = W, h = H } = {}) {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 800 }), page = await ctx.newPage(), errs = [];
  page.setDefaultTimeout(120000);
  page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.addInitScript(probe, [quality, autosave]);
  await page.goto(pathToFileURL(file).href); await page.waitForFunction(() => window.__boot.ready);
  // a fő szál processzorideje: a közös gép terhelése alig befolyásolja, ezért a mentés árát ezen mérjük
  const cdp = await ctx.newCDPSession(page); await cdp.send('Performance.enable', { timeDomain: 'threadTicks' });
  const cpu = async () => Math.round(1000 * (await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === 'TaskDuration').value);
  // a böngésző összes folyamatának processzorideje (a szoftveres rajzolásé is): induláshoz és teremnyitáshoz
  const all = await b.newBrowserCDPSession(), total = async () => Math.round(1000 * (await all.send('SystemInfo.getProcessInfo')).processInfo.reduce((x, q) => x + q.cpuTime, 0));
  return { b, page, errs, cpu, total, close: async () => { if (errs.length) { bad.push(`konzolhiba: ${errs[0]}`); console.log('  konzolhiba:', errs.length, errs[0].slice(0, 200)); } await b.close(); } };
}
/** számlálók különbsége adott ideig, másodpercenként */
const count = (page, secs = SECS) => page.evaluate(async (secs) => {
  const g = { ...__gl }, d = sim.w?.day ?? 0, l = __long.length, t = performance.now(); let n = 0, run = true;
  const f = () => { n++; if (run) requestAnimationFrame(f); }; requestAnimationFrame(f);
  await new Promise((r) => setTimeout(r, secs * 1000)); run = false;
  const e = (performance.now() - t) / 1000, k = (x) => +((__gl[x] - g[x]) / e).toFixed(1), long = __long.slice(l);
  return { draws: k('draws'), tris: Math.round(k('tris')), uploads: +(k('tex') + k('buf')).toFixed(1), fps: +(n / e).toFixed(1), days: +(((sim.w?.day ?? 0) - d) / e).toFixed(1), long: long.length, longMs: Math.round(long.reduce((a, b) => a + b, 0)) };
}, secs);
const start = (page, o) => page.evaluate((o) => { sim.start({ seed: 'perf', mode: 'observer', ...o }); for (const k in sim.settings.stops) sim.settings.stops[k] = false; }, o);
/** megvárja, amíg a színpad nyugalomba kerül (másfél másodpercig nincs rajzolás) */
const quiet = (page, max = 30000) => page.evaluate(async (max) => { const t = performance.now(); let d = -1, at = t; while (performance.now() - t < max) { if (__gl.draws !== d) { d = __gl.draws; at = performance.now(); } else if (performance.now() - at > 1500) return true; await new Promise((r) => setTimeout(r, 100)); } return false; }, max);
const settle = async (page) => { await page.waitForFunction(() => !sim.stage.loading); await sleep(3500); };

const res = {}, bad = [];
/** egy mérés eredménye: kulcs → { régi: [..], új: [..] } */
const put = (key, who, v) => { ((res[key] ??= {})[who] ??= []).push(v); };
const line = (who, name, r) => console.log(`  ${who.padEnd(5)}${name.padEnd(34)}${JSON.stringify(r)}  terhelés ${load()}`);

const M = {
  async start(who, file) {
    for (const q of [...QUAL, 'off']) {
      const o = await open(file, { quality: q }), c0 = await o.total();
      const r = await o.page.evaluate(() => ({ ready: Math.round(__boot.ready), prog: __gl.prog, draws: __gl.draws, texMB: +(__gl.texB / 1048576).toFixed(1), long: __long.length, longMs: Math.round(__long.reduce((a, b) => a + b, 0)) }));
      r.cpu = c0; if (q !== 'off') { await start(o.page, { country: 'HUN' }); await settle(o.page); await o.page.evaluate(() => { const g = sim.stage.gl.getContext('webgl2'); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4)); }); const c1 = await o.total(); r.room = await o.page.evaluate(async () => { const t = performance.now(), S = sim.stage, f = S.frame; let ok = 0; /* az első kép után a mérés végéig nincs több rajzolás: a második kép nem számít bele */ S.frame = function (...a) { if (ok) return; const d = S.cur && __gl.draws; f.apply(this, a); if (S.cur && __gl.draws > d) { const g = S.gl.getContext('webgl2'); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4)); ok = performance.now() - t; } }; await S.go('office', sim.w, { actors: [sim.w.nation.parties[0].leader] }); while (!ok) await new Promise((r) => setTimeout(r, 20)); window.__frame = f; return Math.round(ok); }); r.roomCpu = await o.total() - c1; await o.page.evaluate(() => { sim.stage.frame = window.__frame; }); put(`start.${q}.első terem`, who, r.room); put(`start.${q}.első terem.cpu`, who, r.roomCpu); } put(`start.${q}.cpu`, who, r.cpu);
      line(who, q, r); put(`start.${q}.ready`, who, r.ready); put(`start.${q}.prog`, who, r.prog); await o.close();
    }
  },
  async hidden(who, file) {
    const q = QUAL[0], rec = async (o, name, rest = true) => { const r = await count(o.page); line(who, name, r); put(`hidden.${name}.draws/s`, who, r.draws); if (r.days) put(`hidden.${name}.nap/s`, who, r.days); if (rest && who === 'új' && r.draws) bad.push(`${name}: ${r.draws} rajzolás/s`); };
    let o = await open(file, { quality: q }); const go = async (s, f) => { await o.page.evaluate(([s, u]) => sim.go(s, u), [s, f]); await settle(o.page); }, speed = (s) => o.page.evaluate((s) => sim.setSpeed(s), s);
    await start(o.page, { country: 'USA', us: true }); await settle(o.page);
    await rec(o, 'USA-térkép, áll'); await speed(5); await rec(o, 'USA-térkép, max'); await speed(0);
    // amerikai választási éjszaka: a választás utáni kártyáról nyitva
    await o.page.evaluate(() => { sim.settings.stops.election = true; sim.runTo(sim.w.day + 1400, true); }); await o.page.waitForFunction(() => !sim.speed, null, { timeout: 200000 }); await o.page.evaluate(() => { sim.settings.stops.election = false; });
    const nb = o.page.locator('.alert button', { hasText: /választási éjszaka/i }).first(); if (await nb.count()) { await nb.click(); await sleep(2500); await rec(o, 'amerikai választási éjszaka'); await o.page.locator('#usnight').focus(); await o.page.keyboard.press('Escape'); await sleep(500); } else bad.push(`${who}: nem nyílt meg az amerikai választási éjszaka`);
    // folytatott mentés: új lapon, a kezdőképernyő forgó földgömbjéről betöltve
    await o.page.evaluate(() => sim.save('mérés')); await o.page.reload(); await o.page.waitForFunction(() => window.sim && !window.sim.boot && window.sim.saves.length);
    await o.page.evaluate(() => sim.load(sim.saves[0].id)); await settle(o.page); await rec(o, 'USA-mentés folytatva, áll'); await o.close();
    o = await open(file, { quality: q }); await start(o.page, { country: 'HUN' });
    await go('local'); await rec(o, 'települési térkép, áll'); await speed(5); await rec(o, 'települési térkép, max'); await speed(0);
    await go('net'); await rec(o, 'kapcsolati háló, áll');
    await go('ideo', { 'tab.ideo': 'map' }); await rec(o, 'ideológiai térkép, áll');
    await o.page.evaluate(() => { sim.go('local'); sim.runTo(sim.w.day + 1300, false); }); await o.page.waitForFunction(() => !sim.speed, null, { timeout: 200000 }); // az első szimulált választásokig
    await go('elections', { 'tab.elections': 'res', elId: await o.page.evaluate(() => sim.w.nation.elections.at(-1).id) }); if (!(await o.page.locator('#stage .els').count())) bad.push(`${who}: nem nyílt meg a választási központ táblája`); await rec(o, 'választási központ');
    await go('chronicle', { 'ch.flat': true }); await rec(o, 'krónika, síktérkép'); await go('world'); await go('chronicle', { 'ch.flat': false }); await quiet(o.page); await rec(o, 'krónika, földgömb nyugalomban');
    await go('world'); await quiet(o.page); await rec(o, 'földgömb nyugalomban'); await speed(5); await rec(o, 'földgömb, max', false); await speed(0);
    await go('house'); await o.page.evaluate(() => { sim.panel = 'full'; sim.redraw(); }); await sleep(800); await rec(o, 'terem teljes panel mögött');
    await o.page.evaluate(() => { sim.panel = 'open'; sim.settings.motion = 'less'; sim.saveSettings(); }); await sleep(16000); await rec(o, 'terem, csökkentett mozgás'); await o.close();
  },
  async speed(who, file) {
    for (const [name, o, scr] of [['HUN', { country: 'HUN' }, 'world'], ['HUN+USA', { country: 'HUN', us: true }, 'world'], ['USA játszott', { country: 'USA', us: true }, 'usa']]) {
      const p = await open(file, { quality: QUAL[0] }); await start(p.page, o); await p.page.evaluate((s) => sim.go(s), scr); await settle(p.page);
      const r = await p.page.evaluate(async (secs) => {
        const T = { sim: 0, draw: 0, stage: 0 }, wrap = (ob, n, k) => { const f = ob[n]; ob[n] = function (...a) { const t = performance.now(); try { return f.apply(this, a); } finally { T[k] += performance.now() - t; } }; };
        wrap(sim, 'sim', 'sim'); wrap(sim, 'draw', 'draw'); wrap(sim.stage, 'frame', 'stage'); sim.setSpeed(5); await new Promise((r) => setTimeout(r, 1500));
        T.sim = T.draw = T.stage = 0; const g = __gl.draws, d = sim.w.day, t = performance.now(); await new Promise((r) => setTimeout(r, secs * 1000)); const e = performance.now() - t;
        return { days: +((sim.w.day - d) / e * 1000).toFixed(1), sim: +(100 * T.sim / e).toFixed(1), ui: +(100 * T.draw / e).toFixed(1), stage: +(100 * T.stage / e).toFixed(1), draws: +((__gl.draws - g) / e * 1000).toFixed(1), day: sim.w.day - d };
      }, SECS);
      line(who, name, r); put(`speed.${name}.nap/s`, who, r.days); await p.close();
    }
  },
  async save(who, file) {
    const p = await open(file, { quality: 'off' }), run = async (auto, n) => {
      await p.page.evaluate((a) => { sim.settings.autosave = a; }, auto); await start(p.page, { country: 'HUN' }); await sleep(1500);
      const c0 = await p.cpu(), r = await p.page.evaluate(async (auto) => {
        sim.settings.autosave = auto; const d = sim.w.day + 3652, put = sim.store.put.bind(sim.store), why = {}; sim.store.put = (h, ...a) => { why[h.reason] = (why[h.reason] ?? 0) + 1; return put(h, ...a); };
        const t = performance.now(); sim.runTo(d, false); while (sim.speed) await new Promise((r) => setTimeout(r, 20)); const ms = Math.round(performance.now() - t);
        await new Promise((r) => setTimeout(r, 1500)); sim.store.put = put; await sim.refreshSaves(); const s = sim.saves.filter((x) => x.branch === sim.w.id);
        return { ms, saves: why, late: sim.w.day - Math.max(0, ...s.map((x) => x.day)) };
      }, auto); r.cpu = await p.cpu() - c0;
      line(who, `tíz év, mentés ${auto ? 'negyedévente' : 'ki'}`, r); if (n) { put(`save.${auto ? 'be' : 'ki'}`, who, r.ms); put(`save.${auto ? 'be' : 'ki'}.cpu`, who, r.cpu); } return r;
    };
    await run(0, false); for (const a of [0, 3, 3, 0]) await run(a, true); await p.close();
  },
  async scenes(who, file) {
    for (const q of QUAL) {
      const p = await open(file, { quality: q }); await start(p.page, { country: 'HUN' }); await settle(p.page);
      for (const place of ['globe', 'parliament', 'office', 'meeting', 'hq', 'square', 'press', 'portrait', 'tv']) {
        const r = await p.page.evaluate(async (place) => {
          const S = sim.stage, n = sim.w.nation, g = n.government, L = n.parties[0].leader; if (place !== 'tv') sim.setSpeed(0);
          if (place === 'tv') await sim.air({ id: 'perf', kind: 'news', title: 'Mérés', day: sim.w.day, set: 'news', cast: [{ name: 'Mérő', role: '', sex: 0, age: 45, look: 7 }], lines: [{ who: 0, text: 'Ez a mondat csak a mérés idejére szól, és a stúdió képét tartja fenn.' }], ticker: [], refs: [] });
          else await S.go(place, sim.w, { actors: place === 'meeting' && g ? [g.pm, ...g.ministers.map((m) => m.actor)].slice(0, 4) : place === 'globe' || place === 'parliament' ? [] : [L], color: n.parties[0].color, crowd: 40 });
          if (place === 'globe') S.globe.spin = 2;
          const f = S.frame, F = []; let skip = 2; S.frame = function (...a) { const g = { ...__gl }; f.apply(this, a); if (__gl.draws > g.draws && skip-- <= 0) F.push([__gl.draws - g.draws, __gl.inst - g.inst, __gl.tris - g.tris]); };
          const t = performance.now(); while (F.length < 9 && performance.now() - t < 30000) await new Promise((r) => setTimeout(r, 50)); S.frame = f; if (place === 'globe') S.globe.spin = 0;
          const by = [...F].sort((a, b) => a[2] - b[2]), m = by[by.length >> 1] ?? [0, 0, 0], x = by.at(-1) ?? m;
          return { place: S.place, n: F.length, draws: m[0], inst: m[1], tris: Math.round(m[2]), peak: Math.round(x[2]), size: `${S.gl.width}x${S.gl.height}`, failed: S.failed };
        }, place);
        line(who, `${place} (${q})`, r); put(`scenes.${q}.${place}.háromszög`, who, r.tris); put(`scenes.${q}.${place}.csúcs`, who, r.peak); if (who === 'új' && (r.failed || !r.n || r.place !== place)) bad.push(`${place}: nem rajzol (${r.failed})`);
      }
      await p.close();
    }
  },
  async context(who, file) {
    const sharp = createRequire(import.meta.url)('sharp'), p = await open(file, { quality: QUAL[0] }), stage = p.page.locator('#stage'); await start(p.page, { country: 'HUN' }); await settle(p.page);
    await p.page.evaluate(() => { sim.settings.motion = 'off'; sim.saveSettings(); sim.runTo(sim.w.day + 150, false); }); await p.page.waitForFunction(() => !sim.speed);
    for (const [name, s, sub] of [['földgömb, a Föld', 'dipl', {}], ['földgömb, ország', 'country', {}], ['parlament', 'house', {}], ['arckép', 'people', 'lead'], ['krónika', 'chronicle', { 'ch.flat': false }], ['adás', 'tv', {}]]) {
      await p.page.evaluate(([s, sub]) => { sim.go(s, sub === 'lead' ? { actor: sim.w.nation.parties[0].leader } : sub); if (s === 'dipl') sim.stage.globe.goal.dist = 3; }, [s, sub]); await settle(p.page);
      if (s === 'tv') { await p.page.locator('.pb button.li').first().click(); await p.page.waitForFunction(() => sim.stage.tv?.idx >= 0, null, { timeout: 120000 }); await p.page.evaluate(() => { sim.stage.tv.setPaused(true); window.__idx = sim.stage.tv.idx; }); } else await quiet(p.page);
      const shot = async () => sharp(await stage.screenshot()).removeAlpha().raw().toBuffer(), a = s === 'tv' ? null : await shot();
      const r = await p.page.evaluate(async () => {
        const S = sim.stage, before = S.place, x = S.gl.getContext('webgl2').getExtension('WEBGL_lose_context'), nap = (ms) => new Promise((r) => setTimeout(r, ms)), ready = () => !S.failed && !S.loading && (S.place === 'globe' || (S.place === 'tv' ? S.tv?.ready && S.tv.idx >= 0 : S.cur));
        x.loseContext(); await nap(400); const lost = S.failed, d = __gl.draws; x.restoreContext(); const t = performance.now(); while (!ready() && performance.now() - t < 40000) await nap(50); const ms = Math.round(performance.now() - t); await nap(2500);
        return { before, after: S.place, lost: !!lost, failed: S.failed, ms, draws: __gl.draws - d, glError: S.gl.getContext('webgl2').getError(), ...(S.place === 'tv' ? { idx: [window.__idx, S.tv?.idx] } : {}) };
      });
      if (a && !r.failed) { await quiet(p.page); const b = await shot(); let n = 0; for (let i = 0; i < a.length; i += 3) if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 16) n++; r.diff = +((300 * n) / a.length).toFixed(3); }
      line(who, `elvesztés: ${name}`, r); if (who === 'új' && (r.failed || !r.draws || r.before !== r.after || r.glError || r.diff > 0.5 || (r.idx && Math.abs(r.idx[0] - r.idx[1]) > 1))) bad.push(`visszaállítás (${name}): ${JSON.stringify(r)}`);
      if (s === 'tv') await p.page.evaluate(() => sim.endAir()); if (r.failed) break;
    }
    await p.close();
  },
};
for (const m of what) {
  if (!M[m]) throw new Error(`ismeretlen mérés: ${m}`);
  console.log(`\n== ${m}`);
  for (let i = 0; i < RUNS; i++) for (const [who, file] of i % 2 ? [...builds].reverse() : builds) await M[m](who, file);
}
console.log('\n== középértékek');
for (const [k, v] of Object.entries(res)) {
  const q = (x) => x && +med(x).toFixed(2), a = q(v['régi']), b = q(v['új']);
  const r = a && b !== undefined ? b / a : undefined; console.log(`  ${k.padEnd(48)}${BASE ? String(a ?? '–').padStart(10) : ''}${String(b ?? '–').padStart(10)}${r === undefined ? '' : `   ${r.toFixed(3)}×`}`);
  if (r !== undefined && LIMIT[k] && r > LIMIT[k]) bad.push(`${k}: ${r.toFixed(3)}× (határ ${LIMIT[k]}×)`);
}
for (const [who] of builds) if (res['save.be']?.[who]) { const r = med(res['save.be.cpu'][who]) / med(res['save.ki.cpu'][who]), t = med(res['save.be'][who]) / med(res['save.ki'][who]); console.log(`  mentéssel / mentés nélkül, ${who}: a fő szál processzorideje ${r.toFixed(3)}×, eltelt idő ${t.toFixed(3)}×`); if (who === 'új' && r > LIMIT['save.ratio']) bad.push(`automatikus mentés: ${r.toFixed(3)}×`); }
if (opt('json', '')) fs.writeFileSync(opt('json', ''), JSON.stringify({ page: PAGE, base: BASE, runs: RUNS, res, bad }, null, 1));
if (bad.length) { console.log(`\neltérések (${bad.length}):`); for (const x of new Set(bad)) console.log('  ' + x); if (CHECK) process.exitCode = 1; } else console.log('\nnincs eltérés');
