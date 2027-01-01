/** Adatoszlopok a földgömbön (asztali nézet, bolygótávolság): egy választott mutató a legnagyobb értékű országokra, kiírt értékekkel és jelmagyarázattal. A mostani világállapotból. */
import type { App } from '../app/app.ts';
import type { World } from '../world/types.ts';
import { COLUMNS_ALT } from '../globe/columns.ts';
import { sph } from '../globe/mesh.ts';
import { getLang, L } from '../i18n/ui.ts';
import { anchorOf } from '../maplayers/marks.ts';
import { nf } from '../maplayers/registry.ts';
import { ROW, SOVEREIGN } from '../world/data.ts';
import { select } from './kit.ts';
import { isNarrow } from './layout.ts';
import { type Child, h } from './vdom.ts';

const wide = (): boolean => innerWidth > 1000 && !isNarrow();
const N = 14, TOP = 0.34;
interface Def { hu: string; en: string; unit: [string, string]; dg: number; f: (w: World, c: string) => number }
const DEF: Record<string, Def> = {
  gdp: { hu: 'GDP', en: 'GDP', unit: ['ezer milliárd USD', 'trillion USD'], dg: 1, f: (w, c) => w.countries[c].eco.gdp / 1000 },
  pop: { hu: 'Népesség', en: 'Population', unit: ['millió fő', 'million people'], dg: 0, f: (w, c) => w.countries[c].demo.pop },
};
let sig = '', rows: { lon: number; lat: number; h: number; text: string }[] = [];
const cur = (a: App): Def | null => (a.w && a.screen === 'world' && wide() && !a.v('mapHome', false) ? DEF[a.v<string>('w.col', '')] ?? null : null);

export function syncColumns(a: App): void {
  const G = a.stage?.globe, d = cur(a), w = a.w, s = d && w ? `${w.id}|${a.v('w.col', '')}|${Math.floor(w.day / 30)}|${getLang()}` : ''; if (s === sig || !G?.ready) return; sig = s;
  const l = d && w ? SOVEREIGN.filter((r) => w.countries[r.id]).map((r) => [r.id, d.f(w, r.id)] as const).sort((x, y) => y[1] - x[1]).slice(0, N) : [], max = l[0]?.[1] ?? 1;
  rows = l.flatMap(([c, v]) => { const p = anchorOf({ k: 'country', c }), r = ROW.get(c); return p ? [{ lon: p[0], lat: p[1], h: (TOP * v) / max, text: `${(getLang() === 'en' ? r?.en : r?.hu) ?? c} ${nf(v, d!.dg)}` }] : []; }); G.setColumns(rows);
}
/** a kiírt értékek; ahol két felirat ütközne, a későbbi lejjebb vagy feljebb csúszik */
export function paintColumns(a: App, x: CanvasRenderingContext2D, W: number, H: number, px: number, fit: (X: number, Y: number, w: number, h: number) => boolean): void {
  const G = a.stage.globe; if (!sig || !rows.length || G.view.dist - 1 < COLUMNS_ALT) return; x.font = `660 ${12 * px}px Archivo, sans-serif`; x.textAlign = 'left'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  for (const r of rows) {
    const q = [1, 0.5, 0].map((k) => G.lift(sph(r.lon, r.lat, 1.001 + r.h * k))).find((p) => p[2] && p[0] < 0.97 && p[1] > 0.02); /* ha a teteje kilóg a képből, a felirat lejjebb kerül */ if (!q) continue; const [u, v] = q; const w = x.measureText(r.text).width + 8 * px, X = u * W + 7 * px; for (const o of [0, -14, 14, -28, 28, -42, 42]) { const Y = v * H + o * px; if (!fit(X + w / 2, Y, w, 14 * px) && o !== 42) continue; x.strokeStyle = 'rgba(8,8,9,.88)'; x.lineWidth = 3.4 * px; x.strokeText(r.text, X, Y); x.fillStyle = '#ffe9b8'; x.fillText(r.text, X, Y); break; }
  }
  x.textAlign = 'center';
}
/** választó és jelmagyarázat a térképi téma alatt */
export function columnsBox(a: App): Child {
  if (a.screen !== 'world' || !wide() || a.v('mapHome', false)) return null; const k = a.v<string>('w.col', ''), d = DEF[k];
  return h('div', { class: 'mcol' }, select(k, [['', L('Oszlopok: nincs', 'Columns: none')], ...Object.entries(DEF).map(([id, x]): [string, string] => [id, L(`Oszlopok: ${x.hu}`, `Columns: ${x.en}`)])], (v) => a.set('w.col', v), L('Adatoszlopok', 'Data columns')), d ? h('small', null, h('i', null), L(`${d.hu}, ${d.unit[0]}: a ${N} legnagyobb érték. A magasság nullától arányos; közelről nem látszik.`, `${d.en}, ${d.unit[1]}: the ${N} largest values. Height is proportional from zero; hidden up close.`)) : null);
}
