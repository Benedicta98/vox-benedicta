/** Képkivágás: az adás egyetlen ábrája sem lóghat ki a helyéről, a feliratai nem fedhetik egymást, és a falon kijelölt helyet nem takarja semmi. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { freeRect, narrowCam, projector, stackShot, WALL, onPlane } from '../src/tv/framing.ts';
import { draw, fullRect } from '../src/tv/gfx-draw.ts';
import type { Ctx } from '../src/tv/gfx.ts';
import type { Gfx } from '../src/tv/rundown.ts';
import { newGame } from '../src/game/newgame.ts';

/** a színpad mérete CSS-képpontban: 1440×860 panellel és nélküle, 1024×768, telefon, alacsony ablak; a felső és az alsó feliratsáv mért magassága */
const STAGES: [name: string, w: number, h: number, top: number, bottom: number][] = [['1440 panel', 720, 804, 48, 104], ['1440 mozi', 1376, 804, 48, 104], ['1024 panel', 540, 712, 48, 104], ['1024 mozi', 960, 712, 48, 104], ['390 panel', 390, 392, 40, 78], ['390 mozi', 390, 650, 40, 78], ['720×430 panel', 386, 384, 40, 78], ['720×430 mozi', 660, 384, 40, 78]];

interface T { s: string; x0: number; y0: number; x1: number; y1: number; px: number }
/** Mérő vászon: a kiírt szövegek és téglalapok helyét jegyzi fel. A betűszélesség kissé a valódi fölé becsül. */
function probe(): { c: Ctx; texts: T[]; rects: number[][] } {
  const texts: T[] = [], rects: number[][] = []; let st = { px: 10, al: 'left', ox: 0, oy: 0, sx: 1, sy: 1, ga: 1 }; const stack: (typeof st)[] = [];
  const wid = (s: string): number => [...s].reduce((a, ch) => a + (/[ .,:;ilíj|'’·-]/.test(ch) ? 0.28 : /[A-ZÁÉÍÓÖŐÚÜŰ%–—mw]/.test(ch) ? 0.72 : 0.56), 0) * st.px;
  const c = new Proxy({}, {
    get: (_o, k) => { switch (k) {
      case 'measureText': return (s: string) => ({ width: wid(s) });
      case 'fillText': return (s: string, x: number, y: number) => { const w = wid(s), X = st.ox + x * st.sx - (st.al === 'right' ? w : st.al === 'center' ? w / 2 : 0), Y = st.oy + y * st.sy; if (s) texts.push({ s, x0: X, y0: Y - st.px * 0.72, x1: X + w, y1: Y + st.px * 0.2, px: st.px }); };
      case 'fillRect': case 'strokeRect': case 'roundRect': return (x: number, y: number, w: number, h: number) => { rects.push([st.ox + x * st.sx, st.oy + y * st.sy, st.ox + (x + w) * st.sx, st.oy + (y + h) * st.sy]); };
      case 'save': return () => stack.push({ ...st }); case 'restore': return () => { st = stack.pop() ?? st; };
      case 'translate': return (x: number, y: number) => { st.ox += x * st.sx; st.oy += y * st.sy; }; case 'scale': return (x: number, y: number) => { st.sx *= x; st.sy *= y; };
      case 'createLinearGradient': return () => ({ addColorStop() {} }); case 'globalAlpha': return st.ga; default: return () => {}; } },
    set: (_o, k, v) => { if (k === 'font') st.px = +/([\d.]+)px/.exec(String(v))![1]; if (k === 'textAlign') st.al = String(v); if (k === 'globalAlpha') st.ga = +v; return true; },
  }) as unknown as Ctx; return { c, texts, rects };
}
(globalThis as Record<string, unknown>).Path2D ??= class { moveTo() {} lineTo() {} closePath() {} };

const P: [string, string, number][] = [['Tisza', '#00a888', 83], ['Fidesz–KDNP', '#e76624', 47], ['Vidék Hangja', '#338ced', 27], ['Egyensúly 2101', '#d28e05', 9], ['Tisztes Megélhetés', '#9887ef', 8], ['Zöld Horizont', '#0aac23', 8], ['Nemzedék 2100', '#eb6263', 7], ['független', '#888888', 10]];
const wave = (n: number, a: number, k: number): number[] => Array.from({ length: n }, (_, i) => a + Math.sin(i / 3) * k), LONG = 'Az Európai Unió célzott szankciókat vezet be a közúti közlekedés ágazatában tevékenykedő, több tagállamban bejegyzett vállalatok ellen';
const MIN = ['Pénzügyminisztérium', 'Belügyminisztérium', 'Külügyminisztérium', 'Honvédelmi minisztérium', 'Egészségügyi minisztérium', 'Szociális és családügyi minisztérium', 'Környezet- és energiaügyi minisztérium', 'Közlekedési és beruházási minisztérium', 'Agrárminisztérium', 'Oktatási minisztérium', 'Igazságügyi minisztérium', 'Kulturális minisztérium', 'Gazdasági minisztérium'];
/** kormányok hivatali ideje, ciklusonként akár négy kormányfővel */
const CABS: Gfx = { k: 'bars', title: 'Kormányok hivatali ideje, év', rows: [['Ihász Fanni → Keresztes Bertalan → Tolnay Barnabás, 2110', '#6d8ee6', 3.98], ['Nemesi Kristóf → Bánki István, 2114', '#5ea7d1', 4.0], ['Gerencsér Richárd → Keresztes Bertalan → Szentgyörgyi-Halmos Bernadett, 2118', '#6d8ee6', 3.97], ['Nemesi Kristóf → Berényi Miklós → Kuthy Endre → Demeter János, 2122', '#5ea7d1', 4.0], ['Kuthy Endre, 2126', '#6d8ee6', 0.6]], unit: 'év', note: 'a hivatalba lépés évével; a mostani kormány a mai napig' };
export const SAMPLES: Gfx[] = [
  { k: 'title', title: 'Kormány és kinevezések', sub: '2126. december 8.' }, { k: 'title', title: 'Rendkívüli hír', sub: 'Külföld', tone: 'break' }, { k: 'title', title: 'Országgyűlés: 2126. évi központi költségvetésről szóló törvényjavaslat' },
  { k: 'head', topic: 'Önkormányzatok', title: LONG, date: '2126. szeptember 28.' }, { k: 'head', topic: 'Külföld', title: 'Trónváltás Tongán', date: '2030. május 3.' },
  { k: 'seats', title: 'A parlament összetétele a legutóbbi időközi választások után', rows: P, total: 199, maj: 100, note: 'Részvétel 67,2% · szimulált eredmény' },
  { k: 'bars', title: 'Pártpreferencia', rows: P.slice(0, 6).map(([a, b, v]) => [a, b, v / 199, 0.0123]), unit: '%', note: 'Intézet Közvélemény-kutató, 2126. 12. 01. · 1 000 fő · biztos szavazó pártválasztók' }, { k: 'bars', title: 'Gazdasági növekedés, éves', rows: [['Egyesült Királyság', '#888', -0.021], ['Németország', '#888', 0.012], ['Magyarország', '#e0b34a', 0.031]], unit: '%', note: 'Szimulált adatok' }, { k: 'bars', title: 'Kormányok hivatali ideje, év', rows: [['Kelemenfi-Telegdi Károly → Nemesi Ernő, 2026', '#2f9fb0', 3.96], ['Nemesi Ernő, 2030', '#2f9fb0', 4.0], ['Lőrincz Viktória, 2034', '#f28c28', 2.7]], unit: 'év', note: 'a hivatalba lépés évével; a mostani kormány a mai napig' }, CABS,
  { k: 'line', title: 'Államháztartási hiány, GDP-arányos', v: wave(60, 0.12, 0.02), from: 57000, unit: '%', scale: 100, note: 'havi adatok' }, { k: 'line', title: 'Népesség', v: wave(9, 9.4, 0.02), from: 57000, unit: 'M fő', scale: 1 },
  { k: 'lines', title: 'Infláció és alapkamat', series: [{ name: 'Infláció', color: '#e76624', v: wave(12, 0.031, 0.002) }, { name: 'Alapkamat', color: '#338ced', v: wave(12, 0.032, 0.002) }, { name: 'Munkanélküliség', color: '#00a888', v: wave(12, 0.033, 0.002) }], from: 57000, unit: '%', scale: 100, note: 'havi adatok' },
  { k: 'cmp', title: 'Mandátumok: a 2122-es választás és a mai állás', a: '2122. április 12.', b: 'ma', rows: P.slice(0, 7).map(([a, b, v], i) => [a, b, i === 3 ? null : v - 5, v]), unit: 'mandátum', note: 'A különbség időközi választásokból és átülésekből ered.' },
  { k: 'cabinet', title: 'Regős Zsófia kormánya', pm: { post: 'Miniszterelnök', name: 'Regős Zsófia', party: 'Tisza', color: '#00a888', since: '2122. 04. 30. óta' }, posts: MIN.map((m, i) => [m, ['Szentgyörgyi-Halmos Bernadett', 'Somlai Sándor'][i % 2], i % 3 ? 'Tisza' : 'Vidék Hangja', '#00a888', '2124', i % 4 === 0]), note: 'új: az elmúlt egy évben lépett hivatalba' },
  { k: 'year', title: '2122 eseményei', year: 2122, lanes: ['Választás', 'Kormány', 'Pártok'], rows: Array.from({ length: 9 }, (_, i) => [55517 + i * 38, i % 3, i % 2 ? 'Közlekedési és beruházási minisztérium: Ladányi Tamás az új miniszter' : 'Megszűnt: Nemzedék 2100']) },
  { k: 'map', title: 'Egyéni körzetek a választás után', fill: {}, legend: P.slice(0, 7).map(([a, b, v]) => [`${a} · ${v}`, b, v]), note: 'szimulált eredmény' },
  { k: 'quote', name: 'Szentgyörgyi-Halmos Bernadett', role: 'a Tisza szóvivője', text: `${LONG}. Ezt a munkát folytatjuk, mert a számok mellettünk szólnak.`, color: '#00a888' },
  { k: 'cards', title: 'A gazdaság állapota', rows: [['Növekedés', '2,1%', 'éves'], ['Infláció', '3,2%', 'cél: 3,0%'], ['Munkanélküliség', '4,4%', ''], ['Hiány', '3,9%', 'a GDP arányában'], ['Államadósság', '71%', 'a GDP arányában']] }, { k: 'cards', title: 'Főbb témáink', rows: [['Külföld', LONG, '2126. 12. 01.'], ['Gazdaság', LONG, '2126. 12. 02.'], ['Katasztrófa', 'Ónos eső', '2126. 12. 03.']] },
  { k: 'vote', title: '2126. évi központi költségvetés', yes: 104, no: 90, abstain: 3, need: 100, total: 199, ok: true }, { k: 'vote', title: 'Alaptörvény-módosítás', yes: 120, no: 70, abstain: 9, need: 133, total: 199, ok: false },
];
const W = newGame({ seed: 'kep', mode: 'observer', country: 'HUN', scenario: 'hu-2026-12' });

test('teljes képernyős ábra: minden fajta minden színpadméreten a helyén marad, a szövegek nem fedik egymást, és rajta van a „szimuláció” jelzés', () => {
  const bad: string[] = [];
  for (const [nm, sw, sh, top, bottom] of STAGES) for (const ts of [1, 1.3]) for (const g of SAMPLES) {
    const r = fullRect(sw, sh, { top: top * ts, bottom: bottom * ts }, 1), { c, texts, rects } = probe(); draw(c, r.x, r.y, r.w, r.h, g, 99, { n: W.nation }, 11.5 * ts); const id = `${nm} ×${ts} ${g.k} „${'title' in g ? g.title.slice(0, 18) : ''}”`;
    if (!texts.some((t) => /SZIMULÁCIÓ/.test(t.s))) bad.push(`${id}: nincs jelzés`);
    for (const t of texts) { if (t.x0 < r.x - 1 || t.x1 > r.x + r.w + 1 || t.y0 < r.y - 1 || t.y1 > r.y + r.h + 1.5) bad.push(`${id}: kilóg „${t.s}” [${[t.x0 - r.x, t.y0 - r.y, r.x + r.w - t.x1, r.y + r.h - t.y1].map((q) => q.toFixed(0))}]`); if (t.px < 8 * ts) bad.push(`${id}: apró betű (${t.px.toFixed(1)}) „${t.s}”`); }
    for (const q of rects) if (q[0] < r.x - 1 || q[2] > r.x + r.w + 1 || q[1] < r.y - 1 || q[3] > r.y + r.h + 1) bad.push(`${id}: kilógó téglalap ${q.map((z) => z.toFixed(0))}`);
    for (let i = 0; i < texts.length; i++) for (let j = 0; j < i; j++) { const a = texts[i], b = texts[j], ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), oy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0); if (ox > 1.5 && oy > Math.min(a.px, b.px) * 0.16) bad.push(`${id}: átfedés „${a.s}” × „${b.s}” (${oy.toFixed(1)})`); }
  }
  assert.equal(bad.length, 0, `${bad.length} hiba\n${bad.slice(0, 40).join('\n')}`);
});

test('kormányok hivatali ideje: a hosszú kormányfősor közbülső neve rövidül; a hivatalba lépés éve minden színpadon, az első és az utolsó kormányfő a 660 képpontnál szélesebbeken látszik', () => {
  const rows = (CABS as Extract<Gfx, { k: 'bars' }>).rows.map((r) => r[0]); let whole = 0;
  for (const [nm, sw, sh, top, bottom] of STAGES) for (const ts of [1, 1.3]) {
    const r = fullRect(sw, sh, { top: top * ts, bottom: bottom * ts }, 1), { c, texts } = probe(); draw(c, r.x, r.y, r.w, r.h, CABS, 99, { n: W.nation }, 11.5 * ts); const t = texts.map((x) => x.s).join(' '), id = `${nm} ×${ts}: ${t}`;
    for (const s of rows) { const [, all, year] = /^(.+), (\d{4})$/.exec(s)!, N = all.split(' → '); assert.ok(t.includes(year), `hiányzó évszám (${year}) ${id}`); if (sw >= 660) assert.ok(t.includes(`${N.at(-1)}, ${year}`) && t.includes(N[0]), `csonka sor (${s}) ${id}`); if (t.includes(s)) whole++; }
  }
  assert.ok(whole >= 40, `csak ${whole} teljes sor`);
});
test('videofal: az osztott beállításban az ábra helye a képen belül van, és sem fej, sem felirat nem takarja', () => {
  for (const [nm, w, h, top, bottom] of STAGES) for (const ts of [1, 1.3]) for (const head of [[0, 1.38, -0.66], [-0.93, 1.38, -0.78], [0.93, 1.38, -0.78]] as [number, number, number][]) {
    const a = w / h, ins = { top: Math.min(0.3, (top * ts + 6) / h), bottom: Math.min(0.42, ((bottom + 56) * ts) / h), side: 0.02 }, cam = stackShot(head, ins), people = head[0] ? [head, [-head[0], 1.38, -0.78] as [number, number, number]] : [head], f = freeRect(WALL, [cam], a, ins, people, [-1.75, 1.75, 0.94, -0.3]); assert.ok(f, nm);
    const p = projector(cam, a); for (const u of [0, 0.25, 0.5, 0.75, 1]) for (const v of [0, 0.5, 1]) { const [x, y] = p(onPlane(WALL, f!.x + u * f!.w, f!.y + v * f!.h)); assert.ok(Math.abs(x) <= 0.97 && y <= 1 - 2 * ins.top + 0.01 && y >= -1 + 2 * ins.bottom - 0.01, `${nm}: (${x.toFixed(2)}, ${y.toFixed(2)})`); for (const q of people) { const [hx, hy] = p(q), [, ty] = p([q[0], q[1] + 0.2, q[2]]); assert.ok(!(Math.abs(x - hx) < 0.05 && Math.abs(y - hy) < ty - hy), `${nm}: a fej takarja`); } }
    if (Math.min(w, h) > 500) assert.ok(f!.sh * h > 200 && f!.sw * h > 300, `${nm} ×${ts}: ${(f!.sw * h).toFixed(0)}×${(f!.sh * h).toFixed(0)} képpont`);
  }
  // kis falrészen is a helyén marad a cím
  for (const [w, h] of [[340, 130], [355, 141], [300, 120]]) for (const g of SAMPLES.filter((q) => q.k === 'title')) { const { c, texts } = probe(); draw(c, 0, 0, w, h, g, 99, undefined, 11.5); for (let i = 0; i < texts.length; i++) { const a = texts[i]; assert.ok(a.y1 <= h + 1.5 && a.y0 >= -1, `${w}×${h}: ${a.s}`); for (let j = 0; j < i; j++) { const b = texts[j]; assert.ok(Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) < 3, `${w}×${h}: ${a.s} × ${b.s}`); } } }
  const wide = narrowCam({ eye: [-0.3, 1.18, 2.45], to: [0.6, 1.21, -0.66], fov: 26 }, [0, 1.38, -0.66], 1376 / 804); assert.equal(wide.fov, 26, 'széles képen a beállítás változatlan');
});
